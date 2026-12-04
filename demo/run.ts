// LinkerFrame · 可跑 Demo 入口
// 运行： node demo/run.ts   （Node 24+ 原生执行 TS，无需构建）
// 它会：① 编译后端页面逻辑为 IR  ② 打印审计信息
//       ③ 用 web / React / Vue 三个渲染器分别产出预览，并校验三者节点结构一致

import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from '../packages/core/src/index.ts';
import { renderDocument, renderPage } from '../packages/renderer-web/src/index.ts';
import { renderToStaticMarkup } from '../packages/renderer-react/src/index.ts';
import { renderToString } from '../packages/renderer-vue/src/index.ts';
import { dashboard } from './backend/pages/dashboard.ts';

const outDir = join(import.meta.dirname, 'web');
const reactDir = join(outDir, 'react');
const vueDir = join(outDir, 'vue');
mkdirSync(outDir, { recursive: true });
mkdirSync(reactDir, { recursive: true });
mkdirSync(vueDir, { recursive: true });

const page = compile(dashboard());

const irPath = join(outDir, 'page.ir.json');
const htmlPath = join(outDir, 'preview.html');

function wrapDocument(title: string, body: string): string {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>
<body style="margin:0;background:${page.theme.color.bg};">${body}</body></html>`;
}

const webHtml = renderPage(page);
const reactHtml = renderToStaticMarkup(page);
const vueHtml = renderToString(page);

const reactPath = join(reactDir, 'preview.html');
const vuePath = join(vueDir, 'preview.html');

writeFileSync(irPath, JSON.stringify(page.spec, null, 2), 'utf8');
writeFileSync(htmlPath, renderDocument(page, 'LinkerFrame · 运营总览'), 'utf8');
writeFileSync(reactPath, wrapDocument('LinkerFrame · React 预览', reactHtml), 'utf8');
writeFileSync(vuePath, wrapDocument('LinkerFrame · Vue 预览', vueHtml), 'utf8');

/** 从 HTML 里取 data-lf-id，用于跨渲染器一致性校验 */
function idsOf(html: string): string[] {
  return [...html.matchAll(/data-lf-id="([^"]+)"/g)].map((m) => m[1]);
}

const idsWeb = idsOf(webHtml);
const idsReact = idsOf(reactHtml);
const idsVue = idsOf(vueHtml);
const parity =
  idsWeb.length === page.nodeCount &&
  idsReact.length === page.nodeCount &&
  idsVue.length === page.nodeCount &&
  idsWeb.join('|') === idsReact.join('|') &&
  idsWeb.join('|') === idsVue.join('|');

console.log('\n  ╭──────────────────────────────────────────────╮');
console.log('  │  LinkerFrame · build                          │');
console.log('  ╰──────────────────────────────────────────────╯');
console.log(`  route     : ${page.route}`);
console.log(`  theme     : ${page.theme.name}  (backend-controlled)`);
console.log(`  nodes     : ${page.nodeCount}`);
console.log(`  compiled  : ${page.createdAt}`);
console.log(`  IR        : ${irPath}`);
console.log(`  preview   : ${htmlPath}`);
console.log(`  react     : ${reactPath}`);
console.log(`  vue       : ${vuePath}`);
console.log(
  `  parity    : web ${idsWeb.length} · react ${idsReact.length} · vue ${idsVue.length} → ${
    parity ? 'ids identical ✅' : 'MISMATCH ❌'
  }`,
);
console.log('\n  ✅ 后端逻辑 → IR → 三端渲染，全链路完成，前端零手写。\n');

if (!parity) process.exitCode = 1;
