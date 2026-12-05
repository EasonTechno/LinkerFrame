// 节点词汇表测试：46 种节点都能编译、schema 校验、三端一致渲染；native 逃生口与能力清单。
import assert from 'node:assert/strict';
import test from 'node:test';
import type { PageDefinition, UINode } from '../packages/core/src/index.ts';
import { compile, validateIR } from '../packages/core/src/index.ts';
import { buildPage, collectIds } from '../packages/renderer-shared/src/index.ts';
import {
  createNodeView as createReactNodeView,
  renderToStaticMarkup,
} from '../packages/renderer-react/src/index.ts';
import { renderToString } from '../packages/renderer-vue/src/index.ts';
import { renderPage } from '../packages/renderer-web/src/index.ts';

/** 每个新增节点类型一份最小合法实例 */
const NODES: UINode[] = [
  // 布局
  { kind: 'column', children: [{ kind: 'text', text: 'c' }], align: 'center' },
  {
    kind: 'grid',
    columns: 2,
    children: [
      { kind: 'text', text: 'g' },
      { kind: 'text', text: 'g', span: 2 },
    ],
  },
  { kind: 'stack', children: [{ kind: 'text', text: 's' }] },
  { kind: 'scroll', direction: 'vertical', children: [{ kind: 'text', text: 's' }] },
  { kind: 'safeArea', edges: ['top', 'bottom'], children: [{ kind: 'text', text: 's' }] },
  { kind: 'section', title: 'Section', subtitle: 'sub', children: [{ kind: 'text', text: 's' }] },
  // 内容
  { kind: 'image', src: 'https://example.com/a.png', alt: 'A', aspect: '16/9' },
  { kind: 'icon', name: 'check', size: 20 },
  { kind: 'badge', text: 'NEW' },
  { kind: 'avatar', name: 'Ada' },
  { kind: 'chip', label: 'Filter', selected: true },
  { kind: 'tag', label: 'beta' },
  // 表单
  { kind: 'input', name: 'email', type: 'email', label: 'Email', placeholder: 'you@x' },
  { kind: 'textarea', name: 'bio', label: 'Bio', rows: 3 },
  { kind: 'switch', name: 'notify', label: 'Notify', checked: true },
  { kind: 'checkbox', name: 'agree', label: 'Agree' },
  {
    kind: 'radioGroup',
    name: 'plan',
    options: [
      { label: 'Basic', value: 'basic' },
      { label: 'Pro', value: 'pro' },
    ],
  },
  {
    kind: 'select',
    name: 'country',
    label: 'Country',
    options: [{ label: 'CN', value: 'cn' }],
  },
  { kind: 'slider', name: 'volume', min: 0, max: 10, step: 1, value: 5 },
  { kind: 'form', name: 'signup', title: 'Sign up', children: [{ kind: 'input', name: 'email' }] },
  // 反馈
  { kind: 'alert', title: 'Heads up', message: 'Saved' },
  { kind: 'toast', message: 'Copied' },
  { kind: 'modal', title: 'Modal', open: true, children: [{ kind: 'text', text: 'm' }] },
  { kind: 'sheet', title: 'Sheet', open: true, children: [{ kind: 'text', text: 's' }] },
  { kind: 'progress', value: 40, max: 100, label: 'Uploading' },
  { kind: 'skeleton', width: 120, height: 16, rounded: true },
  { kind: 'empty', title: 'Nothing here', description: 'Try later' },
  // 导航
  {
    kind: 'tabs',
    items: [
      { label: 'One', value: 'one' },
      { label: 'Two', value: 'two' },
    ],
    value: 'one',
  },
  { kind: 'navBar', title: 'Detail', subtitle: 'sub' },
  { kind: 'listItem', title: 'Row', subtitle: 'sub', meta: '›' },
  {
    kind: 'breadcrumb',
    items: [{ label: 'Home' }, { label: 'Orders' }],
  },
  { kind: 'pagination', page: 1, pageCount: 5 },
  // 数据
  {
    kind: 'table',
    columns: [
      { key: 'name', title: 'Name' },
      { key: 'qty', title: 'Qty', align: 'end' },
    ],
    rows: [{ name: 'Widget', qty: '3' }],
  },
  {
    kind: 'chart',
    chart: 'bar',
    title: 'Sales',
    data: [
      { label: 'Jan', value: 10 },
      { label: 'Feb', value: 20 },
    ],
  },
  {
    kind: 'virtualList',
    items: [{}, {}, {}],
    limit: 20,
    estimate: 48,
    itemTemplate: { kind: 'text', text: 'row' },
  },
  // 逃生口
  { kind: 'native', name: 'MapView', props: { center: 'Shanghai' } },
];

function pageWith(nodes: UINode[]): PageDefinition {
  return {
    route: 'vocabulary',
    root: { kind: 'screen', title: 'Vocabulary', children: nodes },
  };
}

test('新增节点都能编译，并通过 IR schema 校验', () => {
  const compiled = compile(pageWith(NODES));
  const result = validateIR(compiled);
  assert.deepEqual(result.diagnostics, []);
  assert.ok(compiled.nodeCount > NODES.length, 'virtualList 的 itemTemplate 也要计入节点数');
});

test('新增节点在 Web / React / Vue 三端渲染出相同的 id 与 markup', () => {
  const compiled = compile(pageWith(NODES));
  const web = renderPage(compiled);
  const react = renderToStaticMarkup(compiled);
  const vue = renderToString(compiled);
  assert.equal(react, web);
  assert.equal(vue, web);
  assert.deepEqual(
    collectIds(buildPage(compiled)),
    [...web.matchAll(/data-lf-id="([^"]+)"/g)].map((m) => m[1]),
  );
  assert.equal([...web.matchAll(/data-lf-id="([^"]+)"/g)].length, compiled.nodeCount);
});

test('表单控件透传 name / type / bind，并记录所属 form', () => {
  const compiled = compile(
    pageWith([
      {
        kind: 'form',
        name: 'profile',
        children: [
          { kind: 'input', name: 'email', value: { bind: 'form.email' } },
          { kind: 'switch', name: 'notify', checked: { bind: 'form.notify' } },
        ],
      },
    ]),
  );
  const html = renderPage(compiled);
  assert.match(html, /data-lf-form="profile"/);
  assert.match(html, /name="email"/);
  assert.match(html, /data-lf-bind="form\.email"/);
  assert.match(html, /data-lf-bind="form\.notify"/);
});

test('native 逃生口：Web 渲染占位 + data-lf-native，React/Vue 可注册自定义组件', () => {
  const compiled = compile(pageWith([{ kind: 'native', name: 'MapView', props: { zoom: 3 } }]));
  const web = renderPage(compiled);
  assert.match(web, /data-lf-native="MapView"/);
  assert.match(web, /native: MapView/);

  const MapView = (props: Record<string, unknown>) => ({ type: 'div', props, children: 'map' });
  const reactTree = createReactNodeView(undefined, { components: { MapView } })({ page: compiled });
  // 自定义组件被交给 createElement：元素 type 必须正是 MapView 本身
  const findType = (node: unknown): unknown => {
    if (!node || typeof node !== 'object') return undefined;
    const el = node as { type?: unknown; props?: Record<string, unknown> };
    if (el.type === MapView) return el.type;
    const kids = el.props?.children;
    if (Array.isArray(kids)) {
      for (const kid of kids) {
        const found = findType(kid);
        if (found) return found;
      }
    }
    return findType(kids);
  };
  assert.equal(findType(reactTree), MapView, 'React 渲染器应调用注册的 MapView 组件');
});

test('capabilities 与 lifecycle 随编译产物一起携带', () => {
  const compiled = compile({
    ...pageWith([{ kind: 'text', text: 'x' }]),
    capabilities: { network: { hosts: ['api.example.com'] }, storage: true },
    lifecycle: { onMount: { type: 'call', target: 'analytics.page' } },
  });
  assert.deepEqual(compiled.capabilities, {
    network: { hosts: ['api.example.com'] },
    storage: true,
  });
  assert.equal(compiled.lifecycle?.onMount?.target, 'analytics.page');
  assert.deepEqual(validateIR(compiled).diagnostics, []);
});
