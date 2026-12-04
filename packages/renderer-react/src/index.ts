// LinkerFrame · React Renderer —— IR + 设计令牌 → React 元素树
//
// 设计要点：
// - 只消费 IR 与语义令牌，颜色全部来自 ThemeTokens（见 renderer-shared）；
// - 节点 id 透传到 data-lf-id，供增量更新 / 远程 patch 定位；
// - 不引入构建链：不写 JSX，用可注入的 createElement 生成元素；
//   默认的 createElement 产出与 React 兼容的元素对象（$$typeof = react.element），
//   因此在真实 React 项目里可直接 `createNodeView(React.createElement)`。
// - 附带 renderToStaticMarkup()：纯字符串 SSR，不依赖 DOM，方便在 Node 里测试。

import type { CompiledPage } from '../../core/src/index.ts';
import type {
  RChild,
  RElement,
  RenderOptions,
  StyleMap,
} from '../../renderer-shared/src/index.ts';
import { buildPage, escapeHtml, styleToCssText } from '../../renderer-shared/src/index.ts';

/** 与 React.createElement 同签名的最小子集 */
export type CreateElement = (
  type: unknown,
  props: Record<string, unknown> | null,
  ...children: unknown[]
) => unknown;

const REACT_ELEMENT_TYPE = Symbol.for('react.element');

/** 默认 createElement：产出 React 可识别的元素对象 */
export function defaultCreateElement(
  type: unknown,
  props: Record<string, unknown> | null,
  ...children: unknown[]
): unknown {
  const baseProps: Record<string, unknown> = { ...(props ?? {}) };
  if (children.length === 1) baseProps.children = children[0];
  else if (children.length > 1) baseProps.children = children;
  return { $$typeof: REACT_ELEMENT_TYPE, type, key: null, ref: null, props: baseProps };
}

/** CSS（kebab-case）→ React style（camelCase） */
export function styleToReact(style: StyleMap): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(style)) {
    out[k.startsWith('--') ? k : k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] = v;
  }
  return out;
}

/** 渲染树元素 → React 元素 */
export function treeToElement(el: RElement, h: CreateElement = defaultCreateElement): unknown {
  const props = {
    ...el.attrs,
    style: styleToReact(el.style),
  };
  const children = el.children.map((c: RChild) =>
    typeof c === 'string' ? c : treeToElement(c, h),
  );
  return h(el.tag, props, ...children);
}

/**
 * 创建 NodeView 组件：一个纯函数组件，接收 `{ page: CompiledPage }`。
 * 真实 React 中这样用：const NodeView = createNodeView(React.createElement);
 */
export function createNodeView(
  h: CreateElement = defaultCreateElement,
  options: RenderOptions = {},
) {
  return function NodeView(props: { page: CompiledPage; locale?: string }): unknown {
    return treeToElement(
      buildPage(props.page, { locale: props.locale ?? options.locale }),
      h,
    );
  };
}

/** 默认 NodeView（不依赖真实 React，可用于 SSR / 测试） */
export const NodeView = createNodeView();

/** 整页 → React 元素树（options.locale 决定文案语言） */
export function renderPage(
  page: CompiledPage,
  h: CreateElement = defaultCreateElement,
  options: RenderOptions = {},
): unknown {
  return treeToElement(buildPage(page, options), h);
}

/** React 的 camelCase style → 内联 CSS 文本 */
function reactStyleToCss(style: Record<string, unknown>): string {
  const css: StyleMap = {};
  for (const [k, v] of Object.entries(style)) {
    const key = k.startsWith('--') ? k : k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
    css[key] = String(v);
  }
  return styleToCssText(css);
}

function serializeVNode(node: unknown): string {
  if (node === null || node === undefined || node === false || node === true) return '';
  if (typeof node === 'string' || typeof node === 'number') return escapeHtml(node);
  if (Array.isArray(node)) return node.map(serializeVNode).join('');
  if (typeof node !== 'object') return escapeHtml(node);

  const el = node as { type?: unknown; props?: Record<string, unknown> };
  const props = el.props ?? {};
  if (typeof el.type === 'function') {
    return serializeVNode((el.type as (p: Record<string, unknown>) => unknown)(props));
  }
  if (typeof el.type === 'string') {
    const { children, ...rest } = props;
    let attrs = '';
    let style = '';
    for (const [k, v] of Object.entries(rest)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'style' && typeof v === 'object') {
        const css = reactStyleToCss(v as Record<string, unknown>);
        if (css) style = ` style="${escapeHtml(css)}"`;
      } else {
        attrs += ` ${k}="${escapeHtml(v)}"`;
      }
    }
    return `<${el.type}${attrs}${style}>${serializeVNode(children)}</${el.type}>`;
  }
  throw new Error('renderToStaticMarkup(): 无法序列化的节点，请传入 createNodeView() 生成的元素');
}

/**
 * 纯字符串 SSR：React 组件树 → HTML。
 * 不依赖 react-dom / DOM 环境，可在 Node 测试里直接断言。
 */
export function renderToStaticMarkup(
  page: CompiledPage,
  options: RenderOptions = {},
): string {
  return serializeVNode(renderPage(page, defaultCreateElement, options));
}

/** 常见别名 */
export const renderToString = renderToStaticMarkup;
