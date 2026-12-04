// 源码生成器：把编译后的页面快照发射成一个可独立运行的框架组件文件。
//
// 生成的 .ts 文件内联 IR + 令牌快照（不含 createdAt，保证产物可复现），
// 通过相对路径引用本仓库的渲染器；直接 `node <文件>` 即可打印 SSR HTML。

import type { CompiledPage } from '../../core/src/index.ts';

export interface EmitPaths {
  /** 从产物文件所在目录到 packages/core/src/index.ts 的相对路径（含 .ts） */
  coreImport: string;
  /** 从产物文件所在目录到 packages/renderer-react/src/index.ts 的相对路径 */
  reactImport: string;
  /** 从产物文件所在目录到 packages/renderer-vue/src/index.ts 的相对路径 */
  vueImport: string;
}

function snapshot(page: CompiledPage): string {
  const { irVersion, route, theme, spec, nodeCount, i18n } = page;
  return JSON.stringify({ irVersion, route, theme, spec, nodeCount, i18n }, null, 2);
}

export function emitReactSource(
  page: CompiledPage,
  paths: EmitPaths,
  locale?: string,
): string {
  const localeDecl = locale
    ? `\n/** 渲染语言（由 --locale 固化到产物） */\nconst locale = ${JSON.stringify(locale)};\n`
    : '';
  const localeArg = locale ? ', { locale }' : '';
  const localeProp = locale ? ', locale' : '';
  return `// 由 linkerframe render --to react 生成，请勿手改。
// 运行：node <本文件>   打印 SSR HTML。
// 真实 React 项目：把 NodeView 挂到根节点，或 \`createNodeView(React.createElement)\`。
import type { CompiledPage } from '${paths.coreImport}';
import { createNodeView, renderToStaticMarkup } from '${paths.reactImport}';

const snapshot = ${snapshot(page)} as Omit<CompiledPage, 'createdAt'>;
${localeDecl}
export const page: CompiledPage = { ...snapshot, createdAt: new Date().toISOString() };

/** 真实 React 项目里传入 React.createElement 即可得到可挂载的组件 */
const NodeView = createNodeView();

export function App() {
  return NodeView({ page${localeProp} });
}

if (import.meta.main) {
  console.log(renderToStaticMarkup(page${localeArg}));
}
`;
}

export function emitVueSource(
  page: CompiledPage,
  paths: EmitPaths,
  locale?: string,
): string {
  const localeDecl = locale
    ? `\n/** 渲染语言（由 --locale 固化到产物） */\nconst locale = ${JSON.stringify(locale)};\n`
    : '';
  const localeArg = locale ? ', { locale }' : '';
  const localeProp = locale ? ', locale' : '';
  return `// 由 linkerframe render --to vue 生成，请勿手改。
// 运行：node <本文件>   打印 SSR HTML。
// 真实 Vue 项目：\`createNodeView(h)\`（h 来自 vue），作为函数式组件渲染。
import type { CompiledPage } from '${paths.coreImport}';
import { createNodeView, renderToString } from '${paths.vueImport}';

const snapshot = ${snapshot(page)} as Omit<CompiledPage, 'createdAt'>;
${localeDecl}
export const page: CompiledPage = { ...snapshot, createdAt: new Date().toISOString() };

/** 真实 Vue 项目里传入 Vue 的 h 即可得到可挂载的组件 */
const NodeView = createNodeView();

export function App() {
  return NodeView({ page${localeProp} });
}

if (import.meta.main) {
  console.log(renderToString(page${localeArg}));
}
`;
}
