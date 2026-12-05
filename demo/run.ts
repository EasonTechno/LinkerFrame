// LinkerFrame · 可跑 Demo 入口
// 运行： node demo/run.ts   （Node 24+ 原生执行 TS，无需构建）
//
// ① 单页示例（dashboard）：编译 → 审计 IR → en / zh-CN 三端预览 + parity
// ② 多页应用（首页 / 表单 / 详情）：路由表 + 运行时宿主，逐页渲染三端产物
//    并校验同一路由在三端渲染出的 id 完全一致。

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PageDefinition } from '../packages/core/src/index.ts';
import { compile } from '../packages/core/src/index.ts';
import { renderDocument, renderPage } from '../packages/renderer-web/src/index.ts';
import { renderToStaticMarkup } from '../packages/renderer-react/src/index.ts';
import { renderToString } from '../packages/renderer-vue/src/index.ts';
import { createDemoApp, routes } from './backend/app.ts';
import { dashboard } from './backend/pages/dashboard.ts';

const outDir = join(import.meta.dirname, 'web');
mkdirSync(outDir, { recursive: true });

function idsOf(html: string): string[] {
  return [...html.matchAll(/data-lf-id="([^"]+)"/g)].map((m) => m[1]);
}

function wrapDocument(title: string, body: string, locale: string, bg: string): string {
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>
<body style="margin:0;background:${bg};">${body}</body></html>`;
}

interface ParityResult {
  label: string;
  dir: string;
  nodes: number;
  idsWeb: string[];
  idsReact: string[];
  idsVue: string[];
  parity: boolean;
}

/** 三端渲染同一个 CompiledPage，写出产物并做 id 一致性校验 */
function renderTriple(
  page: ReturnType<typeof compile>,
  dir: string,
  label: string,
  locale?: string,
): ParityResult {
  mkdirSync(dir, { recursive: true });
  mkdirSync(join(dir, 'react'), { recursive: true });
  mkdirSync(join(dir, 'vue'), { recursive: true });

  const webHtml = renderPage(page, { locale });
  const reactHtml = renderToStaticMarkup(page, { locale });
  const vueHtml = renderToString(page, { locale });

  writeFileSync(
    join(dir, 'preview.html'),
    renderDocument(page, `LinkerFrame · ${label}`, { locale }),
    'utf8',
  );
  writeFileSync(
    join(dir, 'react', 'preview.html'),
    wrapDocument(`LinkerFrame · React · ${label}`, reactHtml, locale ?? 'en', page.theme.color.bg),
    'utf8',
  );
  writeFileSync(
    join(dir, 'vue', 'preview.html'),
    wrapDocument(`LinkerFrame · Vue · ${label}`, vueHtml, locale ?? 'en', page.theme.color.bg),
    'utf8',
  );

  const idsWeb = idsOf(webHtml);
  const idsReact = idsOf(reactHtml);
  const idsVue = idsOf(vueHtml);
  const parity =
    idsWeb.length === page.nodeCount &&
    idsReact.length === page.nodeCount &&
    idsVue.length === page.nodeCount &&
    idsWeb.join('|') === idsReact.join('|') &&
    idsWeb.join('|') === idsVue.join('|');

  return { label, dir, nodes: page.nodeCount, idsWeb, idsReact, idsVue, parity };
}

// ── ① 单页示例：dashboard（保持原有产物与 schema 测试依赖） ─────────────
const page = compile(dashboard());
const locales = page.i18n ? Object.keys(page.i18n.locales) : ['en'];
const defaultLocale = page.i18n?.defaultLocale ?? 'en';

const irPath = join(outDir, 'page.ir.json');
writeFileSync(
  irPath,
  JSON.stringify(
    {
      irVersion: page.irVersion,
      route: page.route,
      theme: page.theme,
      spec: page.spec,
      nodeCount: page.nodeCount,
      i18n: page.i18n,
    },
    null,
    2,
  ),
  'utf8',
);

const singleResults = locales.map((locale) => {
  const dir = locale === defaultLocale ? outDir : join(outDir, locale);
  return renderTriple(page, dir, locale === 'zh-CN' ? '运营总览' : 'Operations Overview', locale);
});

// ── ② 多页应用：首页 / 表单 / 详情 ─────────────────────────────────────
const app = createDemoApp({ initial: '/' });
const appDir = join(outDir, 'app');
const appPages: { route: string; file: string; result: ParityResult }[] = [];

for (const route of routes) {
  const path = route.path.replace(':id', 'A-1001');
  app.router.navigate(path);
  const definition: PageDefinition = app.page();
  const compiled = compile(definition);
  const slug = path === '/' ? 'home' : path.replace(/^\//, '').replace(/\//g, '-');
  const dir = join(appDir, slug);
  const result = renderTriple(compiled, dir, definition.route, defaultLocale);
  appPages.push({ route: path, file: dir, result });
}

const crossLocale =
  singleResults.length >= 2 &&
  singleResults.every((r) => r.idsWeb.length === singleResults[0].idsWeb.length);
const allAppParity = appPages.every((entry) => entry.result.parity);

console.log('\n  ╭──────────────────────────────────────────────╮');
console.log('  │  LinkerFrame · build                          │');
console.log('  ╰──────────────────────────────────────────────╯');
console.log(`  route     : ${page.route}`);
console.log(`  theme     : ${page.theme.name}  (backend-controlled)`);
console.log(`  irVersion : ${page.irVersion}`);
console.log(`  nodes     : ${page.nodeCount}`);
console.log(`  compiled  : ${page.createdAt}`);
console.log(`  locales   : ${locales.join(' · ')}  (default: ${defaultLocale})`);
console.log(`  IR        : ${irPath}`);
for (const r of singleResults) console.log(`  ${r.label.padEnd(20)} : ${r.dir}`);
console.log('');
for (const r of singleResults) {
  console.log(
    `  parity ${r.label.padEnd(14)}: web ${r.idsWeb.length} · react ${r.idsReact.length} · vue ${r.idsVue.length} → ${
      r.parity ? 'ids identical ✅' : 'MISMATCH ❌'
    }`,
  );
}
console.log(
  `  cross-locale : ${singleResults.map((r) => `${r.label} ${r.idsWeb.length}`).join(' = ')} → ${
    crossLocale ? 'node counts identical ✅' : 'MISMATCH ❌'
  }`,
);

console.log('\n  ── 多页应用（路由 + 运行时） ──────────────────────');
for (const entry of appPages) {
  console.log(
    `  ${entry.route.padEnd(18)} → ${entry.file}\n  ${''.padEnd(18)}   nodes ${entry.result.nodes} · web ${entry.result.idsWeb.length} · react ${entry.result.idsReact.length} · vue ${entry.result.idsVue.length} → ${
      entry.result.parity ? 'ids identical ✅' : 'MISMATCH ❌'
    }`,
  );
}
console.log(
  `  app parity : ${allAppParity ? 'all routes identical across web / react / vue ✅' : 'MISMATCH ❌'}`,
);

console.log(
  '\n  ✅ 后端逻辑 → 语言无关 IR → 多语言 / 三端渲染 / 多页应用，全链路完成，前端零手写。\n',
);

if (singleResults.some((r) => !r.parity) || !crossLocale || !allAppParity) process.exitCode = 1;
