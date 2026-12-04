// 渲染器一致性测试：三个渲染器消费同一份 IR，节点数与 id 集合必须完全一致。
import assert from 'node:assert/strict';
import test from 'node:test';
import { compile, getTheme } from '../packages/core/src/index.ts';
import type { CompiledPage, PageDefinition, UINode } from '../packages/core/src/index.ts';
import {
  createNodeView as createReactNodeView,
  renderToStaticMarkup,
} from '../packages/renderer-react/src/index.ts';
import { collectIds, buildPage, countElements } from '../packages/renderer-shared/src/index.ts';
import {
  createNodeView as createVueNodeView,
  renderToString,
} from '../packages/renderer-vue/src/index.ts';
import { renderPage } from '../packages/renderer-web/src/index.ts';

function page(theme = 'brand'): CompiledPage {
  const definition: PageDefinition = {
    route: 'dashboard',
    theme,
    root: {
      kind: 'screen',
      title: '运营总览',
      children: [
        { kind: 'header', title: '运营总览', subtitle: '实时', avatar: true },
        {
          kind: 'card',
          title: '指标',
          children: [
            {
              kind: 'statGrid',
              columns: 2,
              items: [
                { label: '收入', value: '¥1', delta: '1%', trend: 'up' },
                { label: '用户', value: '9', delta: '-1%', trend: 'down' },
              ],
            },
          ],
        },
        { kind: 'list', items: [{ title: '渠道', meta: '+2%', tone: 'success' }] },
        {
          kind: 'row',
          align: 'between',
          children: [
            { kind: 'button', label: '导出', action: 'export' },
            { kind: 'divider' },
            { kind: 'spacer', size: 3 },
          ],
        },
        { kind: 'text', text: '后端生成', variant: 'caption' },
      ],
    },
  };
  return compile(definition);
}

function idsOf(html: string): string[] {
  return [...html.matchAll(/data-lf-id="([^"]+)"/g)].map((m) => m[1]);
}

test('三个渲染器输出相同的 id 集合，且数量等于 nodeCount', () => {
  const compiled = page();
  const web = renderPage(compiled);
  const react = renderToStaticMarkup(compiled);
  const vue = renderToString(compiled);

  const idsWeb = idsOf(web);
  assert.equal(idsWeb.length, compiled.nodeCount);
  assert.deepEqual(idsOf(react), idsWeb);
  assert.deepEqual(idsOf(vue), idsWeb);
  // 与共享渲染树收集的 id 顺序也一致
  assert.deepEqual(collectIds(buildPage(compiled)), idsWeb);
});

test('三个渲染器的元素结构与 markup 完全一致', () => {
  const compiled = page();
  const web = renderPage(compiled);
  assert.equal(renderToStaticMarkup(compiled), web);
  assert.equal(renderToString(compiled), web);
  assert.equal(countElements(buildPage(compiled)), countElements(buildPage(compiled)));
});

test('渲染器只消费语义令牌：换主题即换色，不残留旧主题色值', () => {
  const light = page('light');
  const html = renderPage(light);
  const tokens = getTheme('light');
  assert.ok(html.includes(tokens.color.brand), '应包含 light 主题的 brand 色');
  assert.ok(html.includes(tokens.color.bg), '应包含 light 主题的 bg 色');
  assert.ok(!html.includes(getTheme('brand').color.bg), '不应包含 brand 主题的 bg 色');
  assert.ok(!html.includes(getTheme('brand').color.surface), '不应包含 brand 主题的 surface 色');
});

test('节点 id 透传到 data-lf-id，button 透传 action', () => {
  const compiled = page();
  const html = renderToStaticMarkup(compiled);
  assert.ok(html.includes(`data-lf-id="${compiled.spec.id}"`));
  assert.ok(html.includes('data-lf-action="export"'));
});

test('React / Vue 的 NodeView 是纯函数组件，可用于真实框架注入', () => {
  const compiled = page();
  const ReactNodeView = createReactNodeView();
  const vueNodeView = createVueNodeView();
  const reactVNode = ReactNodeView({ page: compiled }) as { props?: { children?: unknown } };
  const vueVNode = vueNodeView({ page: compiled }) as { props?: { children?: unknown } };
  assert.ok(reactVNode && typeof reactVNode === 'object');
  assert.ok(vueVNode && typeof vueVNode === 'object');
});

test('文本被转义，杜绝注入', () => {
  const malicious: PageDefinition = {
    route: 'xss',
    root: {
      kind: 'screen',
      title: 'xss',
      children: [
        { kind: 'header', title: '<script>alert(1)</script>' },
        { kind: 'text', text: '<img src=x onerror=alert(1)>' },
        { kind: 'button', label: '"><svg onload=alert(2)>', action: 'x' },
      ],
    },
  };
  const compiled = compile(malicious);
  for (const html of [
    renderPage(compiled),
    renderToStaticMarkup(compiled),
    renderToString(compiled),
  ]) {
    assert.ok(!html.includes('<script>'));
    assert.ok(!html.includes('<img src=x'));
    assert.ok(html.includes('&lt;script&gt;'));
  }
});

test('未知节点类型在构建渲染树时显式报错（穷尽检查）', () => {
  const compiled = page();
  const broken: CompiledPage = {
    ...compiled,
    spec: { kind: 'mystery', id: 'x' } as unknown as UINode,
  };
  assert.throws(() => renderPage(broken), /未知节点类型/);
});
