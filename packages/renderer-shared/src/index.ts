// LinkerFrame Renderer Shared —— 公共出口
export type { StyleMap, RChild, RElement, ElementMeta } from './tree.ts';
export {
  buildElement,
  buildPage,
  collectIds,
  collectNativeNames,
  countElements,
} from './tree.ts';
export { escapeHtml, styleToCssText } from './html.ts';
export type { RenderOptions } from './i18n.ts';
export {
  availableLocales,
  defaultLocaleOf,
  resolveLocale,
  resolveText,
} from './i18n.ts';
