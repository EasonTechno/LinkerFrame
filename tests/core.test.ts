// core 单元测试：稳定 id、令牌语义解析、编译器校验
import assert from 'node:assert/strict';
import test from 'node:test';
import type { PageDefinition, UINode } from '../packages/core/src/index.ts';
import { compile, getTheme, sp, toneColor } from '../packages/core/src/index.ts';

function samplePage(theme = 'brand'): PageDefinition {
  return {
    route: 'demo',
    theme,
    root: {
      kind: 'screen',
      title: '示例',
      children: [
        { kind: 'header', title: '标题' },
        { kind: 'card', title: '卡片', children: [{ kind: 'text', text: '正文' }] },
        { kind: 'row', children: [{ kind: 'button', label: '按钮', action: 'go' }] },
      ],
    },
  };
}

function collectIds(node: UINode): string[] {
  const ids = [node.id ?? '<missing>'];
  if ('children' in node) for (const c of node.children) ids.push(...collectIds(c));
  return ids;
}

test('stable id：同一输入在进程内多次编译得到完全相同的 id', () => {
  const first = collectIds(compile(samplePage()).spec);
  const second = collectIds(compile(samplePage()).spec);
  assert.deepEqual(second, first);
  assert.equal(first[0], 'demo.screen.1');
  assert.deepEqual(first, [
    'demo.screen.1',
    'demo.screen.1.header.1',
    'demo.screen.1.card.2',
    'demo.screen.1.card.2.text.1',
    'demo.screen.1.row.3',
    'demo.screen.1.row.3.button.1',
  ]);
});

test('stable id：编译其他页面后仍保持一致（不含全局计数）', () => {
  compile({ ...samplePage(), route: 'other' });
  const ids = collectIds(compile(samplePage()).spec);
  assert.equal(ids[0], 'demo.screen.1');
  assert.equal(ids.at(-1), 'demo.screen.1.row.3.button.1');
});

test('stable id：节点显式提供的 id 会被保留，子节点以它为前缀', () => {
  const page: PageDefinition = {
    route: 'custom',
    root: {
      kind: 'screen',
      id: 'root-custom',
      title: 'x',
      children: [{ kind: 'text', text: 'hi' }],
    },
  };
  const spec = compile(page).spec;
  assert.equal(spec.id, 'root-custom');
  const child = (spec as { children: UINode[] }).children[0];
  assert.equal(child.id, 'root-custom.text.1');
});

test('nodeCount 与树中节点数一致', () => {
  const compiled = compile(samplePage());
  assert.equal(compiled.nodeCount, collectIds(compiled.spec).length);
  assert.equal(compiled.nodeCount, 6);
});

test('compile 校验：缺 root / 根节点非 screen 时抛出中文错误', () => {
  assert.throws(() => compile({ route: 'x' } as unknown as PageDefinition), /缺少 page\.root/);
  assert.throws(
    () =>
      compile({
        route: 'x',
        root: { kind: 'text', text: '不是整页' },
      }),
    /根节点必须是 "screen"/,
  );
});

test('token：未知主题回落 brand，已知主题按名返回', () => {
  assert.equal(getTheme('brand').name, 'brand');
  assert.equal(getTheme('light').name, 'light');
  assert.equal(getTheme('neon').name, 'neon');
  assert.equal(getTheme('does-not-exist').name, 'brand');
  assert.equal(getTheme(undefined).name, 'brand');
});

test('token：语义色调映射到主题色，而非硬编码', () => {
  const brand = getTheme('brand');
  const light = getTheme('light');
  assert.equal(toneColor(brand, 'brand'), brand.color.brand);
  assert.equal(toneColor(brand, 'success'), brand.color.success);
  assert.equal(toneColor(brand, 'danger'), brand.color.danger);
  assert.equal(toneColor(brand, 'neutral'), brand.color.textMuted);
  assert.notEqual(toneColor(light, 'brand'), toneColor(brand, 'brand'));
  // 缺省 tone 视作 brand
  assert.equal(toneColor(brand), brand.color.brand);
});

test('token：sp() 把间距倍数换算为像素', () => {
  const t = getTheme('brand');
  assert.equal(sp(t, 1), '4px');
  assert.equal(sp(t, 4), '16px');
  assert.equal(sp(t), '4px');
});
