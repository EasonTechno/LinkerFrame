// LinkerFrame · Vue Renderer —— IR + 设计令牌 → Vue VNode（h() 渲染函数）
//
// 设计要点：
// - 与 React 渲染器共享同一套「IR → 渲染树」遍历（packages/renderer-shared）；
// - 产出 h() 渲染函数：真实 Vue 项目里 `createNodeView(h)` 传入 Vue 的 h 即可；
// - 默认 h() 产出与 Vue VNode 同形状的 `{ type, props, children }` 普通对象，
//   因此不依赖 Vue 运行时也能在 Node 里测试（renderToString 为最小 SSR 序列化器）。
// - 事件：IR 的 on.press / on.submit 变成 h() 的 onClick / onSubmit props
//   （Vue 对应模板里的 @click / @submit），调用宿主提供的 dispatch(action)。
// - native：通过 options.components 注册 { name: Component } 接管逃生口。
// - 节点 id 透传到 data-lf-id；颜色一律来自语义令牌。

import type {
  Action,
  CompiledPage,
  Dispatch,
  EventName,
  LinkerHost,
} from '../../core/src/index.ts';
import type { RChild, RElement, RenderOptions } from '../../renderer-shared/src/index.ts';
import { buildPage, escapeHtml, styleToCssText } from '../../renderer-shared/src/index.ts';

/** 与 Vue h() 同签名的最小子集 */
export type HyperScript = (
  type: unknown,
  props: Record<string, unknown> | null,
  children?: unknown,
) => unknown;

/** Vue 专用渲染选项：事件分发与 native 组件注册 */
export interface VueRenderOptions extends RenderOptions {
  dispatch?: Dispatch;
  components?: Record<string, unknown>;
}

interface TreeOptions {
  dispatch?: Dispatch;
  components?: Record<string, unknown>;
}

/** 语义事件 → Vue h() 的 props 名（等价模板 @click / @change / @submit） */
const DOM_EVENT: Record<EventName, string> = {
  press: 'onClick',
  change: 'onChange',
  submit: 'onSubmit',
  focus: 'onFocus',
  blur: 'onBlur',
};

/** 默认 h()：产出 Vue VNode 形状的普通对象 */
export function defaultH(
  type: unknown,
  props: Record<string, unknown> | null,
  children?: unknown,
): unknown {
  return { type, props: props ?? {}, children };
}

function withEventPayload(action: Action, el: RElement, event: unknown): Action {
  const payload: Record<string, unknown> = { ...(action.payload ?? {}) };
  const before = Object.keys(payload).length;
  if (el.meta?.form) payload.form = el.meta.form;
  if (el.meta?.field) payload.field = el.meta.field;
  const target = (
    event as { target?: { value?: unknown; checked?: unknown; type?: string } | null }
  )?.target;
  if (target) {
    if (target.type === 'checkbox') payload.value = target.checked;
    else if (target.value !== undefined) payload.value = target.value;
  }
  if (Object.keys(payload).length === before) return action;
  return { ...action, payload };
}

/** 渲染树元素 → Vue VNode（style 保持 kebab-case，Vue 原生支持） */
export function treeToVNode(
  el: RElement,
  h: HyperScript = defaultH,
  options: TreeOptions = {},
): unknown {
  if (el.meta?.native && options.components?.[el.meta.native]) {
    const props: Record<string, unknown> = { ...(el.meta.props ?? {}) };
    if (el.attrs['data-lf-id']) props['data-lf-id'] = el.attrs['data-lf-id'];
    return h(options.components[el.meta.native], props);
  }

  const props: Record<string, unknown> = { ...el.attrs, style: el.style };

  if (options.dispatch && el.actions) {
    for (const [event, action] of Object.entries(el.actions)) {
      if (!action) continue;
      props[DOM_EVENT[event as EventName]] = (native: unknown) => {
        options.dispatch?.(withEventPayload(action, el, native));
      };
    }
  }

  const children = el.children.map((c: RChild) =>
    typeof c === 'string' ? c : treeToVNode(c, h, options),
  );
  return h(el.tag, props, children);
}

/** 整页 → Vue VNode（options.locale 决定文案语言） */
export function renderPage(
  page: CompiledPage,
  h: HyperScript = defaultH,
  options: VueRenderOptions = {},
): unknown {
  return treeToVNode(buildPage(page, options), h, {
    dispatch: options.dispatch,
    components: options.components,
  });
}

/**
 * 创建 NodeView 组件：Vue 函数式组件，接收 `{ page, locale?, dispatch?, host?, components? }`。
 * 真实 Vue 中这样用：const NodeView = createNodeView(h);
 */
export function createNodeView(h: HyperScript = defaultH, options: VueRenderOptions = {}) {
  return function NodeView(props: {
    page: CompiledPage;
    locale?: string;
    dispatch?: Dispatch;
    host?: LinkerHost;
    components?: Record<string, unknown>;
  }): unknown {
    const dispatch =
      props.dispatch ??
      (props.host ? (action: Action) => props.host?.dispatch(action) : options.dispatch);
    return treeToVNode(buildPage(props.page, { locale: props.locale ?? options.locale }), h, {
      dispatch,
      components: props.components ?? options.components,
    });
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
      if (k === 'children') continue;
      // SSR 时跳过事件 handler 等函数；静态 HTML 不携带函数
      if (typeof v === 'function') continue;
      if (v === undefined || v === null || v === false) continue;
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
export function renderToString(page: CompiledPage, options: VueRenderOptions = {}): string {
  return serializeVNode(renderPage(page, defaultH, options));
}
