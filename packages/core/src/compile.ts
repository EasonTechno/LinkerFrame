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
  switch (node.kind) {
    case 'screen':
      collectTextRef(node.title, path, here, 'title', state);
      break;
    case 'header':
      collectTextRef(node.title, path, here, 'title', state);
      collectTextRef(node.subtitle, path, here, 'subtitle', state);
      break;
    case 'text':
      collectTextRef(node.text, path, here, 'text', state);
      break;
    case 'statGrid':
      node.items.forEach((item, i) => {
        collectTextRef(item.label, `${path}.items[${i}]`, `${here}.items[${i}]`, 'label', state);
      });
      break;
    case 'list':
      node.items.forEach((item, i) => {
        collectTextRef(item.title, `${path}.items[${i}]`, `${here}.items[${i}]`, 'title', state);
        collectTextRef(
          item.subtitle,
          `${path}.items[${i}]`,
          `${here}.items[${i}]`,
          'subtitle',
          state,
        );
        collectTextRef(item.meta, `${path}.items[${i}]`, `${here}.items[${i}]`, 'meta', state);
      });
      break;
    case 'card':
      collectTextRef(node.title, path, here, 'title', state);
      break;
    case 'button':
      collectTextRef(node.label, path, here, 'label', state);
      break;
    case 'row':
    case 'divider':
    case 'spacer':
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

  if ('children' in node && Array.isArray(node.children)) {
    node.children.forEach((child, i) => {
      collectNode(child, `${path}.children[${i}]`, `${legacyPath}.children[${i}]`, state);
    });
  }
}

/**
 * 稳定 id：由「父节点路径 + kind + 同级序号」决定，绝不复用进程级自增计数器。
 * 因此同一进程内多次编译、以及跨进程重新编译，同输入的 id 都完全一致。
 * 例：dashboard.screen.1.card.2.statGrid.1
 */
function normalize(node: UINode, prefix: string, index: number): UINode {
  const id = node.id ?? `${prefix}.${node.kind}.${index + 1}`;
  const base = { ...node, id } as UINode;

  if ('children' in base) {
    const kids = childrenOf(node);
    (base as { children: UINode[] }).children = kids.map((c, i) => normalize(c, id, i));
  }
  return base;
}

function count(node: UINode): number {
  return 1 + childrenOf(node).reduce((acc, c) => acc + count(c), 0);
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
  const spec = normalize(page.root, page.route || 'page', 0);
  return {
    irVersion: IR_VERSION,
    route: page.route,
    theme,
    spec,
    nodeCount: count(spec),
    createdAt: new Date().toISOString(),
    i18n: page.i18n,
  };
}
