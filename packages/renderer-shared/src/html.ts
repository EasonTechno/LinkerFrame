// 三个渲染器共用的字符串工具：HTML 转义与内联样式序列化。
// 放在这里是为了让 web / React / Vue 的 HTML 输出在文本层面完全一致。

import type { StyleMap } from './tree.ts';

/** 转义文本与属性值，杜绝注入 */
export function escapeHtml(s: unknown): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** CSS 样式对象 → `a:b;c:d;` 形式的内联样式文本 */
export function styleToCssText(style: StyleMap): string {
  return Object.entries(style)
    .map(([k, v]) => `${k}:${v};`)
    .join('');
}
