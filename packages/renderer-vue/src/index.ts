// LinkerFrame · Vue Renderer —— IR + 设计令牌 → Vue VNode（h() 渲染函数）
//
// 设计要点：
// - 与 React 渲染器共享同一套「IR → 渲染树」遍历（packages/renderer-shared）；
// - 产出 h() 渲染函数：真实 Vue 项目里 `createNodeView(h)` 传入 Vue 的 h 即可；
// - 默认 h() 产出与 Vue VNode 同形状的 `{ type, props, children }` 普通对象，
//   因此不依赖 Vue 运行时也能在 Node 里测试（renderToString 为最小 SSR 序列化器）。
// - 节点 id 透传到 data-lf-id；颜色一律来自语义令牌。

import type { CompiledPage } from '../../core/src/index.ts';
import type { RChild, RElement, RenderOptions } from '../../renderer-shared/src/index.ts';
import { buildPage, escapeHtml, styleToCssText } from '../../renderer-shared/src/index.ts';

/** 与 Vue h() 同签名的最小子集 */
export type HyperScript = (
  type: unknown,
  props: Record<string, unknown> | null,
  children?: unknown,
) => unknown;

/** 默认 h()：产出 Vue VNode 形状的普通对象 */
export function defaultH(
  type: unknown,
  props: Record<string, unknown> | null,
  children?: unknown,
): unknown {
  return { type, props: props ?? {}, children };
}

/** 渲染树元素 → Vue VNode（style 保持 kebab-case，Vue 原生支持） */
export function treeToVNode(el: RElement, h: HyperScript = defaultH): unknown {
  const children = el.children.map((c: RChild) =>
    typeof c === 'string' ? c : treeToVNode(c, h),
  );
  return h(el.tag, { ...el.attrs, style: el.style }, children);
}

/** 整页 → Vue VNode（options.locale 决定文案语言） */
export function renderPage(
  page: CompiledPage,
  h: HyperScript = defaultH,
  options: RenderOptions = {},
): unknown {
  return treeToVNode(buildPage(page, options), h);
}

/**
 * 创建 NodeView 组件：Vue 函数式组件，接收 `{ page: CompiledPage }`。
 * 真实 Vue 中这样用：const NodeView = createNodeView(h);
 */
export function createNodeView(
  h: HyperScript = defaultH,
  options: RenderOptions = {},
) {
  return function NodeView(props: { page: CompiledPage; locale?: string }): unknown {
    return treeToVNode(
      buildPage(props.page, { locale: props.locale ?? options.locale }),
      h,
    );
  };
}

/** 默认 NodeView（不依赖 Vue 运行时，可用于 SSR / 测试） */
export const NodeView = createNodeView();

function serializeVNode(node: unknown): string {
  if (node === null || node === undefined || node === false || node === true) return '';
  if (typeof node === 'string' || typeof node === 'number') return escapeHtml(node);
  if (Array.isArray(node)) return node.map(serializeVNode).join('');
  if (typeof node !== 'object') return escapeHtml(node);

  const vnode = node as {
    type?: unknown;
    props?: Record<string, unknown>;
    children?: unknown;
  };
  const props = vnode.props ?? {};
  if (typeof vnode.type === 'function') {
    return serializeVNode((vnode.type as (p: Record<string, unknown>) => unknown)(props));
  }
  if (typeof vnode.type === 'string') {
    const children = vnode.children !== undefined ? vnode.children : props.children;
    let attrs = '';
    let style = '';
    for (const [k, v] of Object.entries(props)) {
      if (k === 'children' || v === undefined || v === null || v === false) continue;
      if (k === 'style' && typeof v === 'object') {
        const css = styleToCssText(v as Record<string, string>);
        if (css) style = ` style="${escapeHtml(css)}"`;
      } else {
        attrs += ` ${k}="${escapeHtml(v)}"`;
      }
    }
    return `<${vnode.type}${attrs}${style}>${serializeVNode(children)}</${vnode.type}>`;
  }
  throw new Error('renderToString(): 无法序列化的节点，请传入 createNodeView() 生成的 VNode');
}

/**
 * 最小 SSR 序列化：Vue VNode → HTML。
 * 真实项目请用 @vue/server-renderer；这里是为了零依赖、可在 Node 测试中断言结构。
 */
export function renderToString(
  page: CompiledPage,
  options: RenderOptions = {},
): string {
  return serializeVNode(renderPage(page, defaultH, options));
}
