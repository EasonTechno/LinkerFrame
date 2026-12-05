// LinkerFrame · Web Renderer —— IR + 设计令牌 → HTML
// 这是"渲染器"的一个实现：只认 IR 与语义令牌，不碰业务。
//
// IR → 渲染树的遍历与样式计算在 packages/renderer-shared 里，三个渲染器共用；
// 本文件只负责把渲染树序列化成 HTML 字符串。
//
// 事件：共享渲染树把 `on.press` 等语义事件写成 data-lf-on-press='<Action JSON>'。
// renderDocument() 会注入一小段委托脚本：点击时把 Action 交给
// window.__linkerframeHost.dispatch(action)，没有宿主时记录到
// window.__linkerframeActions，navigate 则改 location.hash。这就是真实绑定，
// 而不是只输出一个静态 data-lf-action。

import type { CompiledPage, ThemeTokens, UINode } from '../../core/src/index.ts';
import type { RElement, RenderOptions, StyleMap } from '../../renderer-shared/src/index.ts';
import {
  buildElement,
  buildPage,
  collectNativeNames,
  escapeHtml as esc,
  resolveLocale,
  styleToCssText,
} from '../../renderer-shared/src/index.ts';

function renderStyle(style: StyleMap): string {
  const body = styleToCssText(style);
  return body ? ` style="${esc(body)}"` : '';
}

function renderAttrs(attrs: Record<string, string>): string {
  return Object.entries(attrs)
    .map(([k, v]) => ` ${k}="${esc(v)}"`)
    .join('');
}

function renderChildren(children: RElement['children']): string {
  return children.map((c) => (typeof c === 'string' ? esc(c) : serialize(c))).join('');
}

/** 渲染树元素 → HTML 字符串 */
export function serialize(el: RElement): string {
  return `<${el.tag}${renderAttrs(el.attrs)}${renderStyle(el.style)}>${renderChildren(el.children)}</${el.tag}>`;
}

/** 把单个 IR 节点渲染成 HTML 字符串 */
export function renderNode(node: UINode, t: ThemeTokens): string {
  return serialize(buildElement(node, t));
}

const warnedNatives = new Set<string>();

/** Web 渲染器遇到 native 节点时只渲染占位；同一个名字只警告一次 */
function warnNative(names: readonly string[]): void {
  for (const name of names) {
    if (warnedNatives.has(name)) continue;
    warnedNatives.add(name);
    console.warn(
      `[linkerframe] native 节点 "${name}" 在 Web 渲染器中显示为占位；请通过自定义渲染注册实现。`,
    );
  }
}

/** 渲染整页（options.locale 决定文案语言） */
export function renderPage(page: CompiledPage, options: RenderOptions = {}): string {
  const tree = buildPage(page, options);
  warnNative(collectNativeNames(tree));
  return serialize(tree);
}

/**
 * 静态 HTML 的委托事件脚本。
 * 只做三件事：把 data-lf-on-* 解析成 Action、合并表单值、交给宿主 dispatch。
 * 不关心业务；宿主不存在时退化为 hash 路由 + 动作记录，方便直接打开预览。
 */
const CLIENT_RUNTIME = `<script>(function(){
  var root = window;
  function parse(el, name){
    var raw = el.getAttribute('data-lf-on-' + name);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (err) { return null; }
  }
  function dispatch(action, extra){
    if (!action) return;
    if (extra) action.payload = Object.assign({}, action.payload || {}, extra);
    var host = root.__linkerframeHost;
    if (host && typeof host.dispatch === 'function') { host.dispatch(action); return; }
    (root.__linkerframeActions = root.__linkerframeActions || []).push(action);
    if (action.type === 'navigate') {
      if (typeof root.__linkerframeNavigate === 'function') root.__linkerframeNavigate(action.target);
      else location.hash = action.target;
    }
  }
  function closest(el, name){
    while (el && el.getAttribute && !el.hasAttribute('data-lf-on-' + name)) el = el.parentElement;
    return el;
  }
  document.addEventListener('click', function(e){
    var el = closest(e.target, 'press');
    if (el) dispatch(parse(el, 'press'));
  });
  document.addEventListener('change', function(e){
    var el = closest(e.target, 'change');
    if (!el) return;
    var t = e.target;
    dispatch(parse(el, 'change'), { value: t.type === 'checkbox' ? t.checked : t.value });
  });
  document.addEventListener('submit', function(e){
    var form = e.target && e.target.closest && e.target.closest('[data-lf-on-submit]');
    if (!form) return;
    e.preventDefault();
    var fields = {};
    if (root.FormData) new FormData(form).forEach(function(v, k){ fields[k] = v; });
    dispatch(parse(form, 'submit'), { form: form.getAttribute('data-lf-form'), fields: fields });
  });
})();</script>`;

/** 渲染一个完整可打开的 HTML 文档（用于 demo / SSR 预览） */
export function renderDocument(
  page: CompiledPage,
  title = 'LinkerFrame',
  options: RenderOptions = {},
): string {
  const locale = resolveLocale(page, options.locale);
  return `<!doctype html><html lang="${esc(locale)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;background:${page.theme.color.bg};">${renderPage(page, options)}${CLIENT_RUNTIME}</body></html>`;
}
