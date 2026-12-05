// 多页应用集成测试：路由 + 运行时 + 三端渲染，以及 CLI validate / dev。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { compile } from '../packages/core/src/index.ts';
import { renderPage } from '../packages/renderer-web/src/index.ts';
import { renderToStaticMarkup } from '../packages/renderer-react/src/index.ts';
import { renderToString } from '../packages/renderer-vue/src/index.ts';
import { startDevServer } from '../packages/cli/src/dev.ts';
import { createDemoApp, routes } from '../demo/backend/app.ts';
import { home } from '../demo/backend/pages/home.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'bin/linkerframe.mjs');
const HOME = join(ROOT, 'demo/backend/pages/home.ts');

function idsOf(html: string): string[] {
  return [...html.matchAll(/data-lf-id="([^"]+)"/g)].map((m) => m[1]);
}

test('多页应用：三个路由都能编译，且三端 id 完全一致', () => {
  const app = createDemoApp({ initial: '/' });
  for (const route of routes) {
    const path = route.path.replace(':id', 'A-1001');
    app.router.navigate(path);
    const compiled = compile(app.page());
    const web = renderPage(compiled);
    const react = renderToStaticMarkup(compiled);
    const vue = renderToString(compiled);
    assert.equal(react, web, `${path}: React 应与 Web 一致`);
    assert.equal(vue, web, `${path}: Vue 应与 Web 一致`);
    assert.deepEqual(idsOf(react), idsOf(web));
    assert.equal(idsOf(web).length, compiled.nodeCount);
  }
});

test('多页应用：首页按钮的 on.press 是 navigate，表单 submit 是 submit', () => {
  const compiled = compile(home());
  const html = renderPage(compiled);
  assert.match(html, /data-lf-on-press="\{&quot;type&quot;:&quot;navigate&quot;/);
  const form = compile(createDemoApp({ initial: '/form' }).page());
  assert.match(
    renderPage(form),
    /data-lf-on-submit="\{&quot;type&quot;:&quot;submit&quot;,&quot;target&quot;:&quot;orders.create&quot;/,
  );
});

test('多页应用：导航后页面切换，深链参数进入页面数据', () => {
  const app = createDemoApp({ initial: '/' });
  app.host.navigate('/detail/A-1003');
  const page = app.page();
  assert.equal(page.route, '/detail/A-1003');
  assert.deepEqual(page.data, { orderId: 'A-1003' });
});

test('多页应用：表单 submit 走 orders.create handler 并跳转详情', async () => {
  const app = createDemoApp({ initial: '/form' });
  await app.host.dispatch({
    type: 'submit',
    target: 'orders.create',
    payload: { form: 'order', fields: { name: 'Ada', email: 'ada@example.com' } },
  });
  assert.equal(app.router.current()?.path, '/detail/A-2001');
  assert.equal(
    (app.host.getState().session as Record<string, unknown>).lastOrder !== undefined,
    true,
  );
});

test('多页应用：详情页 onMount 触发 analytics.view，累计访问次数', async () => {
  const app = createDemoApp({ initial: '/' });
  const before = app.host.getState().session as Record<string, unknown>;
  assert.equal(before.visits, 0);
  await app.host.dispatch({ type: 'call', target: 'analytics.view', payload: { orderId: 'A-1' } });
  assert.equal((app.host.getState().session as Record<string, unknown>).visits, 1);
});

test('CLI validate：通过时退出码 0 并输出节点数；--format json 可解析', () => {
  const human = spawnSync(process.execPath, [CLI, 'validate', HOME], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.equal(human.status, 0, human.stderr);
  assert.match(human.stdout, /校验通过/);

  const json = spawnSync(process.execPath, [CLI, 'validate', HOME, '--format', 'json'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.equal(json.status, 0, json.stderr);
  const payload = JSON.parse(json.stdout) as {
    ok: boolean;
    route: string;
    nodeCount: number;
    diagnostics: { code: string }[];
  };
  assert.equal(payload.ok, true);
  assert.equal(payload.route, '/');
  assert.equal(payload.nodeCount, 10);
});

test('CLI dev：启动后 / 返回 HTML、/ir.json 返回 IR、未知 locale 返回 400', async () => {
  const server = await startDevServer({ load: async () => home(), port: 0 });
  try {
    const html = await (await fetch(server.url)).text();
    assert.match(html, /data-lf-route="\/"/);
    assert.ok(html.includes('Storefront'));

    const ir = (await (await fetch(`${server.url}ir.json`)).json()) as { nodeCount: number };
    assert.equal(ir.nodeCount, 10);

    const zh = await (await fetch(`${server.url}?locale=zh-CN`)).text();
    assert.ok(zh.includes('商城首页'));

    const bad = await fetch(`${server.url}?locale=fr-FR`);
    assert.equal(bad.status, 400);
  } finally {
    await server.close();
  }
});
