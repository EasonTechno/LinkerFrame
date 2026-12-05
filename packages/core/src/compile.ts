// LinkerFrame · Compiler —— 页面逻辑 → 规范化 IR
// 负责：补全默认值、分配稳定 id、校验结构、装载设计令牌、校验 i18n。
// 输出是渲染器的唯一输入，与"页面逻辑"用什么语言写完全无关。

import {
  type Diagnostic,
  DiagnosticCodes,
  DiagnosticError,
  diagnostic,
  formatDiagnostics,
} from './diagnostics.ts';
import type { IRArtifact } from './ir.ts';
import type { I18nConfig, LocalizedText, PageDefinition, TextRef, UINode } from './spec.ts';
import { IR_VERSION } from './spec.ts';
import { getTheme } from './tokens.ts';

export interface CompiledPage extends IRArtifact {
  /** 编译时间（IRArtifact 里可省略，编译产物总是带上） */
  createdAt: string;
}

/** 编译错误：一次携带全部 Diagnostic，message 为聚合后的可读文本 */
export class CompileError extends DiagnosticError {
  constructor(diagnostics: Diagnostic[]) {
    super(`compile(): ${formatDiagnostics(diagnostics)}`, diagnostics);
    this.name = 'CompileError';
  }
}

function childrenOf(node: UINode): UINode[] {
  return 'children' in node && Array.isArray(node.children) ? node.children : [];
}

/**
 * 一个节点里「嵌套的 UI 子节点」：普通 children，外加 virtualList 的 itemTemplate。
 * 稳定 id 分配、节点计数、递归校验都走这里，保证三者口径一致。
 */
function nestedNodes(node: UINode): { node: UINode; key: string }[] {
  const out: { node: UINode; key: string }[] = [];
  if ('children' in node && Array.isArray(node.children)) {
    node.children.forEach((child, i) => {
      out.push({ node: child, key: `children[${i}]` });
    });
  }
  if (node.kind === 'virtualList' && node.itemTemplate) {
    out.push({ node: node.itemTemplate, key: 'itemTemplate' });
  }
  return out;
}

function isTextRef(value: unknown): value is TextRef {
  return (
    typeof value === 'object' && value !== null && typeof (value as { t?: unknown }).t === 'string'
  );
}

interface ValidationState {
  i18n: I18nConfig | undefined;
  /** i18n 配置本身是否可用；不可用时跳过 key 检查，避免连锁误报 */
  i18nUsable: boolean;
  diagnostics: Diagnostic[];
}

/**
 * 校验单个文本字段：普通字符串直接通过；{ t: key } 必须在 defaultLocale 中存在。
 * diagnosticPath 用节点路径（如 dashboard.children[0].title）；
 * messagePath 保留旧的带 kind 注解路径，保证历史错误文案含义不变。
 */
function collectTextRef(
  value: LocalizedText | undefined,
  diagnosticPath: string,
  messagePath: string,
  field: string,
  state: ValidationState,
): void {
  const path = `${diagnosticPath}.${field}`;
  const shown = `${messagePath}.${field}`;

  if (value === undefined || typeof value === 'string') return;
  if (!isTextRef(value)) {
    state.diagnostics.push(
      diagnostic(
        DiagnosticCodes.TEXT_FIELD_INVALID,
        'error',
        path,
        `${shown} 的文本必须是字符串或 { t: "key" }，收到 ${JSON.stringify(value)}`,
      ),
    );
    return;
  }

  const key = value.t;
  if (!state.i18n) {
    state.diagnostics.push(
      diagnostic(
        DiagnosticCodes.I18N_MISSING,
        'error',
        path,
        `${shown} 引用了 i18n key "${key}"，但页面未定义 i18n（请提供 i18n.defaultLocale 与 locales）`,
      ),
    );
    return;
  }
  if (!state.i18nUsable) return;

  const table = state.i18n.locales[state.i18n.defaultLocale];
  if (!table || !Object.hasOwn(table, key)) {
    state.diagnostics.push(
      diagnostic(
        DiagnosticCodes.UNKNOWN_I18N_KEY,
        'error',
        path,
        `${shown} 引用了不存在的 i18n key "${key}"（defaultLocale "${state.i18n.defaultLocale}" 中没有该 key）`,
      ),
    );
  }
}

/** 校验 i18n 配置本身：defaultLocale 必须真实存在于 locales 中 */
function collectI18nConfig(i18n: I18nConfig | undefined, diagnostics: Diagnostic[]): boolean {
  if (!i18n) return true;
  const available = i18n.locales ? Object.keys(i18n.locales) : [];
  if (!i18n.defaultLocale || !i18n.locales || !Object.hasOwn(i18n.locales, i18n.defaultLocale)) {
    diagnostics.push(
      diagnostic(
        DiagnosticCodes.I18N_CONFIG_INVALID,
        'error',
        'page.i18n.defaultLocale',
        `i18n.defaultLocale "${i18n.defaultLocale}" 不在 locales 中（可用：${
          available.length ? available.join(' | ') : '（空）'
        }）`,
      ),
    );
    return false;
  }
  return true;
}

/** 深度遍历页面，收集所有结构 / 文本 / i18n 诊断（不提前抛错） */
function collectNode(node: UINode, path: string, legacyPath: string, state: ValidationState): void {
  const here = `${legacyPath} (${node.kind})`;
  const text = (value: LocalizedText | undefined, field: string): void =>
    collectTextRef(value, path, here, field, state);

  switch (node.kind) {
    case 'screen':
      text(node.title, 'title');
      break;
    case 'header':
      text(node.title, 'title');
      text(node.subtitle, 'subtitle');
      break;
    case 'text':
      text(node.text, 'text');
      break;
    case 'statGrid':
      node.items.forEach((item, i) => {
        collectTextRef(item.label, `${path}.items[${i}]`, `${here}.items[${i}]`, 'label', state);
      });
      break;
    case 'list':
      node.items.forEach((item, i) => {
        const p = `${path}.items[${i}]`;
        const h = `${here}.items[${i}]`;
        collectTextRef(item.title, p, h, 'title', state);
        collectTextRef(item.subtitle, p, h, 'subtitle', state);
        collectTextRef(item.meta, p, h, 'meta', state);
        collectTextRef(item.badge, p, h, 'badge', state);
      });
      break;
    case 'card':
      text(node.title, 'title');
      break;
    case 'button':
      text(node.label, 'label');
      break;
    // 纯布局 / 无文本节点：只需递归子节点
    case 'row':
    case 'divider':
    case 'spacer':
    case 'column':
    case 'grid':
    case 'stack':
    case 'scroll':
    case 'safeArea':
    case 'icon':
    case 'slider':
    case 'skeleton':
    case 'pagination':
    case 'native':
    case 'virtualList':
      break;
    case 'section':
      text(node.title, 'title');
      text(node.subtitle, 'subtitle');
      break;
    case 'image':
      text(node.alt, 'alt');
      break;
    case 'badge':
      text(node.text, 'text');
      break;
    case 'avatar':
      text(node.name, 'name');
      break;
    case 'chip':
    case 'tag':
      text(node.label, 'label');
      break;
    case 'input':
    case 'textarea':
      text(node.label, 'label');
      text(node.placeholder, 'placeholder');
      break;
    case 'switch':
    case 'checkbox':
      text(node.label, 'label');
      break;
    case 'radioGroup':
      node.options.forEach((option, i) => {
        collectTextRef(
          option.label,
          `${path}.options[${i}]`,
          `${here}.options[${i}]`,
          'label',
          state,
        );
      });
      break;
    case 'select':
      text(node.label, 'label');
      node.options.forEach((option, i) => {
        collectTextRef(
          option.label,
          `${path}.options[${i}]`,
          `${here}.options[${i}]`,
          'label',
          state,
        );
      });
      break;
    case 'form':
      text(node.title, 'title');
      text(node.submitLabel, 'submitLabel');
      break;
    case 'alert':
      text(node.title, 'title');
      text(node.message, 'message');
      break;
    case 'toast':
      text(node.message, 'message');
      break;
    case 'modal':
    case 'sheet':
      text(node.title, 'title');
      break;
    case 'progress':
      text(node.label, 'label');
      break;
    case 'empty':
      text(node.title, 'title');
      text(node.description, 'description');
      break;
    case 'tabs':
      node.items.forEach((tab, i) => {
        collectTextRef(tab.label, `${path}.items[${i}]`, `${here}.items[${i}]`, 'label', state);
      });
      break;
    case 'navBar':
      text(node.title, 'title');
      text(node.subtitle, 'subtitle');
      break;
    case 'listItem':
      text(node.title, 'title');
      text(node.subtitle, 'subtitle');
      text(node.meta, 'meta');
      break;
    case 'breadcrumb':
      node.items.forEach((item, i) => {
        collectTextRef(item.label, `${path}.items[${i}]`, `${here}.items[${i}]`, 'label', state);
      });
      break;
    case 'table':
      node.columns.forEach((column, i) => {
        collectTextRef(
          column.title,
          `${path}.columns[${i}]`,
          `${here}.columns[${i}]`,
          'title',
          state,
        );
      });
      node.rows.forEach((row, i) => {
        for (const key of Object.keys(row)) {
          collectTextRef(row[key], `${path}.rows[${i}]`, `${here}.rows[${i}]`, key, state);
        }
      });
      break;
    case 'chart':
      text(node.title, 'title');
      break;
    default: {
      const unknown = (node as { kind?: string }).kind;
      state.diagnostics.push(
        diagnostic(
          DiagnosticCodes.UNKNOWN_NODE_KIND,
          'error',
          `${path}.kind`,
          `${here} 是未知节点类型 ${JSON.stringify(unknown)}`,
        ),
      );
      return;
    }
  }

  for (const { node: child, key } of nestedNodes(node)) {
    collectNode(child, `${path}.${key}`, `${legacyPath}.${key}`, state);
  }
}

/**
 * 稳定 id：由「父节点路径 + kind + 同级序号」决定，绝不复用进程级自增计数器。
 * 因此同一进程内多次编译、以及跨进程重新编译，同输入的 id 都完全一致。
 * 例：dashboard.screen.1.card.2.statGrid.1
 */
function normalize(node: UINode, parentId: string, key: string): UINode {
  const id = node.id ?? `${parentId}.${key}`;
  const base = { ...node, id } as UINode;

  if ('children' in base) {
    (base as { children: UINode[] }).children = childrenOf(node).map((child, i) =>
      normalize(child, id, `${child.kind}.${i + 1}`),
    );
  }
  if (node.kind === 'virtualList') {
    (base as { itemTemplate: UINode }).itemTemplate = normalize(
      node.itemTemplate,
      id,
      'itemTemplate',
    );
  }
  return base;
}

function count(node: UINode): number {
  let total = 1;
  for (const child of childrenOf(node)) total += count(child);
  if (node.kind === 'virtualList') total += count(node.itemTemplate);
  return total;
}

export function compile(page: PageDefinition): CompiledPage {
  const diagnostics: Diagnostic[] = [];

  if (!page?.root) {
    diagnostics.push(
      diagnostic(
        DiagnosticCodes.MISSING_ROOT,
        'error',
        'page.root',
        '缺少 page.root —— 后端没有提供页面描述',
      ),
    );
    throw new CompileError(diagnostics);
  }
  if (page.root.kind !== 'screen') {
    diagnostics.push(
      diagnostic(
        DiagnosticCodes.ROOT_NOT_SCREEN,
        'error',
        'page.root',
        `根节点必须是 "screen"，收到 "${page.root.kind}"`,
      ),
    );
  }

  const i18nUsable = collectI18nConfig(page.i18n, diagnostics);
  collectNode(page.root, page.route || 'page', 'root', {
    i18n: page.i18n,
    i18nUsable,
    diagnostics,
  });

  // 聚合抛出：一次给全所有问题，而不是遇到第一个就中断。
  if (diagnostics.length > 0) throw new CompileError(diagnostics);

  const theme = getTheme(page.theme);
  const route = page.route || 'page';
  const spec = normalize(page.root, route, `${page.root.kind}.1`);
  return {
    irVersion: IR_VERSION,
    route: page.route,
    theme,
    spec,
    nodeCount: count(spec),
    createdAt: new Date().toISOString(),
    // 省略而不是写成 undefined：undefined 仍是自有属性，会让 schema 校验误判类型
    ...(page.i18n ? { i18n: page.i18n } : {}),
    ...(page.capabilities ? { capabilities: page.capabilities } : {}),
    ...(page.lifecycle ? { lifecycle: page.lifecycle } : {}),
  };
}
