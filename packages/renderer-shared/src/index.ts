// LinkerFrame Renderer Shared —— 公共出口
export type { StyleMap, RChild, RElement } from './tree.ts';
export { buildElement, buildPage, collectIds, countElements } from './tree.ts';
export { escapeHtml, styleToCssText } from './html.ts';
