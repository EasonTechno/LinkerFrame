// LinkerFrame · Compiler —— 页面逻辑 → 规范化 IR
// 负责：补全默认值、分配稳定 id、校验结构、装载设计令牌、校验 i18n。
// 输出是渲染器的唯一输入，与"页面逻辑"用什么语言写完全无关。

import type { I18nConfig, LocalizedText, PageDefinition, TextRef, UINode } from './spec.ts';
import { IR_VERSION, type IRVersion } from './spec.ts';
import { getTheme, type ThemeTokens } from './tokens.ts';

export interface CompiledPage {
  /** IR 契约版本：编译产物必须携带，供未来迁移 */
  irVersion: IRVersion;
  route: string;
  theme: ThemeTokens;
  spec: UINode;
  nodeCount: number;
  createdAt: string;
  /** 语言无关的文案表：IR 保留 key + messages，渲染时才按 locale 解析 */
  i18n?: I18nConfig;
}

function childrenOf(node: UINode): UINode[] {
  return 'children' in node && Array.isArray(node.children) ? node.children : [];
}

function isTextRef(value: unknown): value is TextRef {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { t?: unknown }).t === 'string'
  );
}

/**
 * 校验单个文本字段：普通字符串直接通过；{ t: key } 必须在 defaultLocale 中存在。
 * 错误信息带节点路径，避免"页面能编译但线上空白"的静默降级。
 */
function assertTextRef(
  value: LocalizedText | undefined,
  path: string,
  i18n: I18nConfig | undefined,
): void {
  if (value === undefined || typeof value === 'string') return;
  if (!isTextRef(value)) {
    throw new Error(
      `compile(): ${path} 的文本必须是字符串或 { t: "key" }，收到 ${JSON.stringify(value)}`,
    );
  }
  const key = value.t;
  if (!i18n) {
    throw new Error(
      `compile(): ${path} 引用了 i18n key "${key}"，但页面未定义 i18n（请提供 i18n.defaultLocale 与 locales）`,
    );
  }
  const table = i18n.locales[i18n.defaultLocale];
  if (!table || !Object.prototype.hasOwnProperty.call(table, key)) {
    throw new Error(
      `compile(): ${path} 引用了不存在的 i18n key "${key}"（defaultLocale "${i18n.defaultLocale}" 中没有该 key）`,
    );
  }
}

/** 校验 i18n 配置本身：defaultLocale 必须真实存在于 locales 中 */
function assertI18nConfig(i18n: I18nConfig | undefined): void {
  if (!i18n) return;
  const available = i18n.locales ? Object.keys(i18n.locales) : [];
  if (
    !i18n.defaultLocale ||
    !i18n.locales ||
    !Object.prototype.hasOwnProperty.call(i18n.locales, i18n.defaultLocale)
  ) {
    throw new Error(
      `compile(): i18n.defaultLocale "${i18n.defaultLocale}" 不在 locales 中（可用：${
        available.length ? available.join(' | ') : '（空）'
      }）`,
    );
  }
}

/** 深度遍历页面，逐个校验文本引用（含 statGrid / list 的条目） */
function walkTextFields(node: UINode, path: string, i18n: I18nConfig | undefined): void {
  const here = `${path} (${node.kind})`;
  switch (node.kind) {
    case 'screen':
      assertTextRef(node.title, `${here}.title`, i18n);
      break;
    case 'header':
      assertTextRef(node.title, `${here}.title`, i18n);
      assertTextRef(node.subtitle, `${here}.subtitle`, i18n);
      break;
    case 'text':
      assertTextRef(node.text, `${here}.text`, i18n);
      break;
    case 'statGrid':
      node.items.forEach((item, i) =>
        assertTextRef(item.label, `${here}.items[${i}].label`, i18n),
      );
      break;
    case 'list':
      node.items.forEach((item, i) => {
        assertTextRef(item.title, `${here}.items[${i}].title`, i18n);
        assertTextRef(item.subtitle, `${here}.items[${i}].subtitle`, i18n);
        assertTextRef(item.meta, `${here}.items[${i}].meta`, i18n);
      });
      break;
    case 'card':
      assertTextRef(node.title, `${here}.title`, i18n);
      break;
    case 'button':
      assertTextRef(node.label, `${here}.label`, i18n);
      break;
    case 'row':
    case 'divider':
    case 'spacer':
      break;
    default: {
      const _exhaustive: never = node;
      throw new Error(
        `compile(): ${here} 是未知节点类型 ${(_exhaustive as { kind?: string }).kind}`,
      );
    }
  }
  if ('children' in node) {
    node.children.forEach((child, i) => walkTextFields(child, `${path}.children[${i}]`, i18n));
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
  if (!page || !page.root) {
    throw new Error('compile(): 缺少 page.root —— 后端没有提供页面描述');
  }
  if (page.root.kind !== 'screen') {
    throw new Error(`compile(): 根节点必须是 "screen"，收到 "${page.root.kind}"`);
  }
  assertI18nConfig(page.i18n);
  walkTextFields(page.root, 'root', page.i18n);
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
