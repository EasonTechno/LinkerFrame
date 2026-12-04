// LinkerFrame · Web Renderer —— IR + 设计令牌 → HTML
// 这是"渲染器"的一个实现：只认 IR 与语义令牌，不碰业务。
//
// IR → 渲染树的遍历与样式计算在 packages/renderer-shared 里，三个渲染器共用；
// 本文件只负责把渲染树序列化成 HTML 字符串。

import type { CompiledPage, ThemeTokens, UINode } from '../../core/src/index.ts';
import type {
  RElement,
  RenderOptions,
  StyleMap,
} from '../../renderer-shared/src/index.ts';
import {
  buildElement,
  buildPage,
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

/** 渲染整页（options.locale 决定文案语言） */
export function renderPage(page: CompiledPage, options: RenderOptions = {}): string {
  return serialize(buildPage(page, options));
}

/** 渲染一个完整可打开的 HTML 文档（用于 demo / SSR 预览） */
export function renderDocument(
  page: CompiledPage,
  title = 'LinkerFrame',
  options: RenderOptions = {},
): string {
  const locale = resolveLocale(page, options.locale);
  return `<!doctype html><html lang="${esc(locale)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;background:${page.theme.color.bg};">${renderPage(page, options)}</body></html>`;
}
