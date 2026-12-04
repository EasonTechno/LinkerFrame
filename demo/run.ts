// LinkerFrame · 可跑 Demo 入口
// 运行： node demo/run.ts   （Node 24+ 原生执行 TS，无需构建）
// 它会：① 编译后端页面逻辑为语言无关 IR  ② 打印审计信息
//       ③ 分别以 en / zh-CN 渲染 web / React / Vue 预览，并校验三端与跨语言一致性

import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from '../packages/core/src/index.ts';
import { renderDocument, renderPage } from '../packages/renderer-web/src/index.ts';
import { renderToStaticMarkup } from '../packages/renderer-react/src/index.ts';
import { renderToString } from '../packages/renderer-vue/src/index.ts';
import { dashboard } from './backend/pages/dashboard.ts';

const outDir = join(import.meta.dirname, 'web');
const page = compile(dashboard());

const locales = page.i18n ? Object.keys(page.i18n.locales) : ['en'];
const defaultLocale = page.i18n?.defaultLocale ?? 'en';

mkdirSync(outDir, { recursive: true });

// IR 审计快照：保留语言无关的 spec 与 i18n 表（key + messages），不含 createdAt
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

function wrapDocument(title: string, body: string, locale: string): string {
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>
<body style="margin:0;background:${page.theme.color.bg};">${body}</body></html>`;
}

/** 从 HTML 里取 data-lf-id，用于跨渲染器一致性校验 */
function idsOf(html: string): string[] {
  return [...html.matchAll(/data-lf-id="([^"]+)"/g)].map((m) => m[1]);
}

interface LocaleResult {
  locale: string;
  dir: string;
  idsWeb: string[];
  idsReact: string[];
  idsVue: string[];
  parity: boolean;
}

function renderLocale(locale: string): LocaleResult {
  // 默认语言写到 demo/web/，其他语言写到 demo/web/<locale>/
  const dir = locale === defaultLocale ? outDir : join(outDir, locale);
  const reactDir = join(dir, 'react');
  const vueDir = join(dir, 'vue');
  mkdirSync(reactDir, { recursive: true });
  mkdirSync(vueDir, { recursive: true });

  const webHtml = renderPage(page, { locale });
  const reactHtml = renderToStaticMarkup(page, { locale });
  const vueHtml = renderToString(page, { locale });

  const label = locale === 'zh-CN' ? '运营总览' : 'Operations Overview';
  writeFileSync(
    join(dir, 'preview.html'),
    renderDocument(page, `LinkerFrame · ${label}`, { locale }),
    'utf8',
  );
  writeFileSync(
    join(reactDir, 'preview.html'),
    wrapDocument(`LinkerFrame · React · ${locale}`, reactHtml, locale),
    'utf8',
  );
  writeFileSync(
    join(vueDir, 'preview.html'),
    wrapDocument(`LinkerFrame · Vue · ${locale}`, vueHtml, locale),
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

  return { locale, dir, idsWeb, idsReact, idsVue, parity };
}

const results = locales.map(renderLocale);
const crossLocale =
  results.length >= 2 &&
  results.every((r) => r.idsWeb.length === results[0].idsWeb.length);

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
for (const r of results) {
  console.log(`  ${r.locale.padEnd(9)} : ${r.dir}`);
}
console.log('');
for (const r of results) {
  console.log(
    `  parity ${r.locale.padEnd(7)}: web ${r.idsWeb.length} · react ${r.idsReact.length} · vue ${r.idsVue.length} → ${
      r.parity ? 'ids identical ✅' : 'MISMATCH ❌'
    }`,
  );
}
console.log(
  `  cross-locale : ${results.map((r) => `${r.locale} ${r.idsWeb.length}`).join(' = ')} → ${
    crossLocale ? 'node counts identical ✅' : 'MISMATCH ❌'
  }`,
);
console.log('\n  ✅ 后端逻辑 → 语言无关 IR → 多语言 / 三端渲染，全链路完成，前端零手写。\n');

if (results.some((r) => !r.parity) || !crossLocale) process.exitCode = 1;
