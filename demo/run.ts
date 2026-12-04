// LinkerFrame · 可跑 Demo 入口
// 运行： node demo/run.ts   （Node 24+ 原生执行 TS，无需构建）
// 它会：① 编译后端页面逻辑为 IR  ② 打印审计信息  ③ 产出预览 HTML 与 IR JSON

import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from '../packages/core/src/index.ts';
import { renderDocument } from '../packages/renderer-web/src/index.ts';
import { dashboard } from './backend/pages/dashboard.ts';

const outDir = join(import.meta.dirname, 'web');
mkdirSync(outDir, { recursive: true });

const page = compile(dashboard());

const irPath = join(outDir, 'page.ir.json');
const htmlPath = join(outDir, 'preview.html');

writeFileSync(irPath, JSON.stringify(page.spec, null, 2), 'utf8');
writeFileSync(htmlPath, renderDocument(page, 'LinkerFrame · 运营总览'), 'utf8');

console.log('\n  ╭──────────────────────────────────────────────╮');
console.log('  │  LinkerFrame · build                          │');
console.log('  ╰──────────────────────────────────────────────╯');
console.log(`  route     : ${page.route}`);
console.log(`  theme     : ${page.theme.name}  (backend-controlled)`);
console.log(`  nodes     : ${page.nodeCount}`);
console.log(`  compiled  : ${page.createdAt}`);
console.log(`  IR        : ${irPath}`);
console.log(`  preview   : ${htmlPath}`);
console.log('\n  ✅ 后端逻辑 → IR → HTML，全链路完成，前端零手写。\n');
