// i18n 测试：IR 保持语言无关、key 解析与回退、缺 key 显式报错、三渲染器同 locale 一致。
import assert from 'node:assert/strict';
import test from 'node:test';
import type { CompiledPage, PageDefinition, UINode } from '../packages/core/src/index.ts';
import { compile, IR_VERSION } from '../packages/core/src/index.ts';
import {
  availableLocales,
  defaultLocaleOf,
  resolveLocale,
  resolveText,
} from '../packages/renderer-shared/src/index.ts';
import { renderToStaticMarkup } from '../packages/renderer-react/src/index.ts';
import { renderDocument, renderPage } from '../packages/renderer-web/src/index.ts';
import { renderToString } from '../packages/renderer-vue/src/index.ts';

function bilingual(): PageDefinition {
  return {
    route: 'i18n-demo',
    theme: 'brand',
    i18n: {
      defaultLocale: 'en',
      locales: {
        en: {
          'greeting': 'Hello',
          'nav.home': 'Home',
          'only.en': 'English only',
        },
        'zh-CN': {
          'greeting': '你好',
          'nav.home': '首页',
        },
      },
    },
    root: {
      kind: 'screen',
      title: { t: 'greeting' },
      children: [
        { kind: 'header', title: { t: 'greeting' }, subtitle: 'literal text' },
        {
          kind: 'card',
          title: { t: 'nav.home' },
          children: [
            {
              kind: 'statGrid',
              columns: 1,
              items: [{ label: { t: 'nav.home' }, value: '1' }],
            },
            { kind: 'list', items: [{ title: { t: 'greeting' } }] },
          ],
        },
        { kind: 'button', label: { t: 'nav.home' }, action: 'go' },
        { kind: 'text', text: { t: 'only.en' } },
      ],
    },
  };
}

function headerOf(spec: UINode): UINode {
  return (spec as { children: UINode[] }).children[0];
}

test('编译产物带 irVersion=1，且 IR 保留 key + messages（不烧死语言）', () => {
  const page = compile(bilingual());
  assert.equal(page.irVersion, IR_VERSION);
  assert.equal(page.irVersion, 1);
  assert.equal(page.i18n?.defaultLocale, 'en');
  assert.deepEqual(page.i18n?.locales.en, {
    'greeting': 'Hello',
    'nav.home': 'Home',
    'only.en': 'English only',
  });
  // spec 里仍然是 { t: 'greeting' }，不是任何具体语言
  assert.deepEqual((headerOf(page.spec) as { title: unknown }).title, { t: 'greeting' });
});

test('resolveText：locale → defaultLocale 回退，普通字符串原样返回', () => {
  const page = compile(bilingual());
  assert.equal(resolveText({ t: 'greeting' }, page, 'zh-CN'), '你好');
  assert.equal(resolveText({ t: 'greeting' }, page, 'en'), 'Hello');
  // 未传 locale 用 defaultLocale
  assert.equal(resolveText({ t: 'greeting' }, page), 'Hello');
  // 未知 locale 回退 defaultLocale
  assert.equal(resolveText({ t: 'greeting' }, page, 'fr-FR'), 'Hello');
  // zh-CN 缺 key 时回退 defaultLocale
  assert.equal(resolveText({ t: 'only.en' }, page, 'zh-CN'), 'English only');
  // 普通字符串不受 locale 影响
  assert.equal(resolveText('literal', page, 'zh-CN'), 'literal');
});

test('resolveText：缺 key 明确报错，绝不输出空字符串', () => {
  const page = compile(bilingual());
  const broken: CompiledPage = {
    ...page,
    i18n: { defaultLocale: 'en', locales: { en: {}, 'zh-CN': {} } },
  };
  assert.throws(
    () => resolveText({ t: 'does.not.exist' }, broken, 'zh-CN'),
    /缺少 i18n key "does\.not\.exist"/,
  );
  // 无 i18n 表却出现 key 引用，同样显式报错
  assert.throws(
    () => resolveText({ t: 'greeting' }, { ...page, i18n: undefined }),
    /IR 未提供 i18n 表/,
  );
});

test('locale 辅助函数：默认 locale 与可用 locale 列表', () => {
  const page = compile(bilingual());
  assert.equal(defaultLocaleOf(page), 'en');
  assert.equal(resolveLocale(page, 'zh-CN'), 'zh-CN');
  assert.equal(resolveLocale(page), 'en');
  assert.deepEqual(availableLocales(page), ['en', 'zh-CN']);

  const noI18n = compile({
    route: 'plain',
    root: { kind: 'screen', title: 'Plain', children: [] },
  });
  assert.equal(defaultLocaleOf(noI18n), 'en');
  assert.deepEqual(availableLocales(noI18n), ['en']);
});

test('编译期 i18n 校验：defaultLocale 必须在 locales 中', () => {
  assert.throws(
    () =>
      compile({
        route: 'bad',
        i18n: { defaultLocale: 'fr', locales: { en: { x: 'X' } } },
        root: { kind: 'screen', title: 'x', children: [] },
      }),
    /i18n\.defaultLocale "fr" 不在 locales 中（可用：en）/,
  );
});

test('编译期 i18n 校验：缺失 key 报错并带节点路径', () => {
  const page = bilingual();
  const root = page.root as { children: UINode[] };
  root.children[0] = { ...(root.children[0] as object), title: { t: 'missing.key' } } as UINode;
  assert.throws(
    () => compile(page),
    /root\.children\[0\] \(header\)\.title 引用了不存在的 i18n key "missing\.key"/,
  );
});

test('编译期 i18n 校验：有 key 引用但未定义 i18n 时显式报错', () => {
  assert.throws(
    () =>
      compile({
        route: 'no-i18n',
        root: {
          kind: 'screen',
          title: { t: 'greeting' },
          children: [],
        },
      }),
    /引用了 i18n key "greeting"，但页面未定义 i18n/,
  );
});

test('三个渲染器在同一 locale 下文案与 markup 完全一致（en / zh-CN）', () => {
  const page = compile(bilingual());
  for (const [locale, expected] of [
    ['en', 'Hello'],
    ['zh-CN', '你好'],
  ] as const) {
    const web = renderPage(page, { locale });
    const react = renderToStaticMarkup(page, { locale });
    const vue = renderToString(page, { locale });
    assert.equal(react, web, `${locale}: React 应与 Web 一致`);
    assert.equal(vue, web, `${locale}: Vue 应与 Web 一致`);
    assert.ok(web.includes(expected), `${locale}: 应包含 "${expected}"`);
    const ids = (html: string) => [...html.matchAll(/data-lf-id="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(ids(react), ids(web));
    assert.deepEqual(ids(vue), ids(web));
  }
});

test('默认渲染使用 defaultLocale；renderDocument 的 html lang 跟随 locale', () => {
  const page = compile(bilingual());
  const defaultHtml = renderPage(page);
  assert.ok(defaultHtml.includes('Hello'));
  assert.ok(!defaultHtml.includes('你好'));

  const zhDoc = renderDocument(page, 'demo', { locale: 'zh-CN' });
  assert.match(zhDoc, /<html lang="zh-CN">/);
  assert.ok(zhDoc.includes('你好'));
});
