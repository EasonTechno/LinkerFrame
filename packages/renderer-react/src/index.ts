// LinkerFrame · React Renderer —— IR + 设计令牌 → React 元素树
//
// 设计要点：
// - 只消费 IR 与语义令牌，颜色全部来自 ThemeTokens（见 renderer-shared）；
// - 节点 id 透传到 data-lf-id，供增量更新 / 远程 patch 定位；
// - 不引入构建链：不写 JSX，用可注入的 createElement 生成元素；
//   默认的 createElement 产出与 React 兼容的元素对象（$$typeof = react.element），
//   因此在真实 React 项目里可直接 `createNodeView(React.createElement)`。
// - 事件：IR 的 on.press / on.change / on.submit 变成真实 onClick / onChange / onSubmit，
//   调用宿主提供的 dispatch(action)（React 的 onClick 就是这一点）。
// - native：通过 options.components 注册 { name: Component } 即可接管逃生口。
// - 附带 renderToStaticMarkup()：纯字符串 SSR，不依赖 DOM，方便在 Node 里测试。

import type {
  Action,
  CompiledPage,
  Dispatch,
  EventName,
  LinkerHost,
} from '../../core/src/index.ts';
import type { RChild, RElement, RenderOptions, StyleMap } from '../../renderer-shared/src/index.ts';
import { buildPage, escapeHtml, styleToCssText } from '../../renderer-shared/src/index.ts';

/** 与 React.createElement 同签名的最小子集 */
export type CreateElement = (
  type: unknown,
  props: Record<string, unknown> | null,
  ...children: unknown[]
) => unknown;

/** React 专用渲染选项：事件分发与 native 组件注册 */
export interface ReactRenderOptions extends RenderOptions {
  /** 渲染器产出的 handler 最终调用的宿主 dispatch */
  dispatch?: Dispatch;
  /** native 逃生口注册表：{ componentName: ReactComponent } */
  components?: Record<string, unknown>;
}

interface TreeOptions {
  dispatch?: Dispatch;
  components?: Record<string, unknown>;
}

const REACT_ELEMENT_TYPE = Symbol.for('react.element');

/** 语义事件 → React / DOM prop 名 */
const DOM_EVENT: Record<EventName, string> = {
  press: 'onClick',
  change: 'onChange',
  submit: 'onSubmit',
  focus: 'onFocus',
  blur: 'onBlur',
};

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

/** 把 DOM 事件携带的值合并进 Action（input/checkbox 的 value，form 的字段由运行时收集） */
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
  // 没有事件参数、也没有表单/字段信息时保持原 Action 不变（避免凭空多出空 payload）
  if (Object.keys(payload).length === before) return action;
  return { ...action, payload };
}

/** 渲染树元素 → React 元素 */
export function treeToElement(
  el: RElement,
  h: CreateElement = defaultCreateElement,
  options: TreeOptions = {},
): unknown {
  // native 逃生口：注册了同名组件就交给它，否则退回共享的占位元素
  if (el.meta?.native && options.components?.[el.meta.native]) {
    const props: Record<string, unknown> = { ...(el.meta.props ?? {}) };
    if (el.attrs['data-lf-id']) props['data-lf-id'] = el.attrs['data-lf-id'];
    return h(options.components[el.meta.native], props);
  }

  const props: Record<string, unknown> = {
    ...el.attrs,
    style: styleToReact(el.style),
  };

  if (options.dispatch && el.actions) {
    for (const [event, action] of Object.entries(el.actions)) {
      if (!action) continue;
      const prop = DOM_EVENT[event as EventName];
      props[prop] = (native: unknown) => {
        options.dispatch?.(withEventPayload(action, el, native));
      };
    }
  }

  const children = el.children.map((c: RChild) =>
    typeof c === 'string' ? c : treeToElement(c, h, options),
  );
  return h(el.tag, props, ...children);
}

/**
 * 创建 NodeView 组件：一个纯函数组件，接收 `{ page, locale?, dispatch?, host?, components? }`。
 * 真实 React 中这样用：const NodeView = createNodeView(React.createElement);
 */
export function createNodeView(
  h: CreateElement = defaultCreateElement,
  options: ReactRenderOptions = {},
) {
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
    return treeToElement(buildPage(props.page, { locale: props.locale ?? options.locale }), h, {
      dispatch,
      components: props.components ?? options.components,
    });
  };
}

/** 默认 NodeView（不依赖真实 React，可用于 SSR / 测试） */
export const NodeView = createNodeView();

/** 整页 → React 元素树（options.locale 决定文案语言） */
export function renderPage(
  page: CompiledPage,
  h: CreateElement = defaultCreateElement,
  options: ReactRenderOptions = {},
): unknown {
  return treeToElement(buildPage(page, options), h, {
    dispatch: options.dispatch,
    components: options.components,
  });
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
      // SSR 时跳过事件 handler 等函数；静态 HTML 不携带函数
      if (typeof v === 'function') continue;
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
export function renderToStaticMarkup(page: CompiledPage, options: ReactRenderOptions = {}): string {
  return serializeVNode(renderPage(page, defaultCreateElement, options));
}

/** 常见别名 */
export const renderToString = renderToStaticMarkup;
