// Flutter 渲染器测试：生成器覆盖、主题 / i18n / 事件产物、CLI 集成，
// 以及真实 Flutter SDK 下的 analyze / test（无 SDK 时显式 skip 并说明）。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { PageDefinition, UINode } from '../packages/core/src/index.ts';
import { compile } from '../packages/core/src/index.ts';
import {
  FLUTTER_NODE_SUPPORT,
  generateFlutterProject,
  type GeneratedFile,
} from '../packages/renderer-flutter/src/index.ts';
import { home } from '../demo/backend/pages/home.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'bin/linkerframe.mjs');

/** 46 种节点各一份最小合法实例，确保生成器覆盖全部词汇表 */
const ALL_NODES: UINode[] = [
  { kind: 'header', title: 'Header', subtitle: 'sub', avatar: true },
  { kind: 'text', text: 'hello', variant: 'display' },
  {
    kind: 'statGrid',
    columns: 2,
    items: [{ label: 'Revenue', value: '42', delta: '1%', trend: 'up' }],
  },
  { kind: 'list', items: [{ title: 'Row', subtitle: 'sub', meta: '1', image: 'https://x/y.png' }] },
  { kind: 'card', title: 'Card', children: [{ kind: 'text', text: 'inside' }] },
  { kind: 'row', align: 'between', children: [{ kind: 'text', text: 'a' }] },
  {
    kind: 'button',
    label: 'Go',
    action: 'go',
    intent: 'primary',
    on: { press: { type: 'navigate', target: '/next' } },
  },
  { kind: 'divider' },
  { kind: 'spacer', size: 3 },
  { kind: 'column', align: 'center', justify: 'between', children: [{ kind: 'text', text: 'c' }] },
  {
    kind: 'grid',
    columns: 2,
    children: [
      { kind: 'text', text: 'g' },
      { kind: 'text', text: 'g', span: 2 },
    ],
  },
  { kind: 'stack', align: 'center', children: [{ kind: 'text', text: 's' }] },
  { kind: 'scroll', direction: 'vertical', children: [{ kind: 'text', text: 's' }] },
  { kind: 'safeArea', edges: ['top', 'bottom'], children: [{ kind: 'text', text: 's' }] },
  { kind: 'section', title: 'Section', subtitle: 'sub', children: [{ kind: 'text', text: 's' }] },
  { kind: 'image', src: 'https://example.com/a.png', alt: 'A', aspect: '16/9' },
  { kind: 'icon', name: 'check', size: 20 },
  { kind: 'badge', text: 'NEW' },
  { kind: 'avatar', name: 'Ada' },
  { kind: 'chip', label: 'Filter', selected: true },
  { kind: 'tag', label: 'beta' },
  { kind: 'input', name: 'email', type: 'email', label: 'Email', placeholder: 'you@x' },
  { kind: 'textarea', name: 'bio', label: 'Bio', rows: 3 },
  { kind: 'switch', name: 'notify', label: 'Notify', checked: true },
  { kind: 'checkbox', name: 'agree', label: 'Agree' },
  {
    kind: 'radioGroup',
    name: 'plan',
    value: 'pro',
    options: [
      { label: 'Basic', value: 'basic' },
      { label: 'Pro', value: 'pro' },
    ],
  },
  {
    kind: 'select',
    name: 'country',
    label: 'Country',
    value: 'cn',
    options: [{ label: 'CN', value: 'cn' }],
  },
  { kind: 'slider', name: 'volume', min: 0, max: 10, step: 1, value: 5 },
  {
    kind: 'form',
    name: 'signup',
    title: 'Sign up',
    children: [{ kind: 'input', name: 'email' }],
    on: { submit: { type: 'submit', target: 'signup.create' } },
  },
  { kind: 'alert', title: 'Heads up', message: 'Saved' },
  { kind: 'toast', message: 'Copied' },
  { kind: 'modal', title: 'Modal', open: true, children: [{ kind: 'text', text: 'm' }] },
  { kind: 'sheet', title: 'Sheet', open: true, children: [{ kind: 'text', text: 's' }] },
  { kind: 'progress', value: 40, max: 100, label: 'Uploading' },
  { kind: 'skeleton', width: 120, height: 16, rounded: true },
  { kind: 'empty', title: 'Nothing here', description: 'Try later' },
  {
    kind: 'tabs',
    items: [
      { label: 'One', value: 'one' },
      { label: 'Two', value: 'two' },
    ],
    value: 'one',
  },
  { kind: 'navBar', title: 'Detail', subtitle: 'sub', back: { type: 'navigate', target: '/' } },
  { kind: 'listItem', title: 'Row', subtitle: 'sub', meta: '›' },
  { kind: 'breadcrumb', items: [{ label: 'Home' }, { label: 'Orders' }] },
  { kind: 'pagination', page: 1, pageCount: 5 },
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
  { kind: 'native', name: 'MapView', props: { center: 'Shanghai' } },
];

const FULL_PAGE: PageDefinition = {
  route: 'vocabulary',
  i18n: { defaultLocale: 'en', locales: { en: { title: 'Vocabulary' } } },
  root: { kind: 'screen', title: { t: 'title' }, children: ALL_NODES },
};

function writeProject(dir: string, files: GeneratedFile[]): void {
  for (const file of files) {
    const target = join(dir, file.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, file.content, 'utf8');
  }
}

function runCli(args: string[], cwd = ROOT) {
  return spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' });
}

const FLUTTER_CANDIDATES = [
  process.env.FLUTTER_BIN,
  process.env.LINKERFRAME_FLUTTER,
  'flutter',
].filter((value): value is string => typeof value === 'string' && value.length > 0);

function findFlutter(): string | undefined {
  for (const bin of FLUTTER_CANDIDATES) {
    const result = spawnSync(bin, ['--version'], { encoding: 'utf8', timeout: 60_000 });
    if (result.status === 0) return bin;
  }
  return undefined;
}

test('节点覆盖表完整：46 种节点，native 为占位 + 注册点', () => {
  const entries = Object.entries(FLUTTER_NODE_SUPPORT);
  assert.equal(entries.length, 46);
  assert.equal(entries.filter(([, status]) => status === 'supported').length, 45);
  assert.equal(FLUTTER_NODE_SUPPORT.native, 'placeholder');
});

test('生成完整工程：pubspec / main / theme / i18n / host / widgets / page / test', () => {
  const files = generateFlutterProject(compile(FULL_PAGE));
  const paths = files.map((file) => file.path);
  for (const expected of [
    'pubspec.yaml',
    'analysis_options.yaml',
    'lib/main.dart',
    'lib/linkerframe/theme.dart',
    'lib/linkerframe/i18n.dart',
    'lib/linkerframe/host.dart',
    'lib/linkerframe/widgets.dart',
    'lib/linkerframe/page.dart',
    'test/widget_test.dart',
  ]) {
    assert.ok(paths.includes(expected), `缺少 ${expected}`);
  }
  const page = files.find((file) => file.path === 'lib/linkerframe/page.dart');
  assert.ok(page);
  // 每个关键节点都映射到真实 widget / 占位 widget
  for (const marker of [
    'class LinkerPage',
    'LinkerTextField',
    'LinkerSwitchTile',
    'LinkerCheckboxTile',
    'LinkerRadioGroup',
    'LinkerSelect',
    'LinkerSliderTile',
    'LinkerTabs',
    'LinkerNative',
    'Table(',
    'Image.network',
    'FilledButton',
    'ListView.builder',
    'LinearProgressIndicator',
  ]) {
    assert.match(page.content, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('主题来自 ThemeTokens：颜色 / 圆角 / 间距 / 阴影 → ThemeData', () => {
  const files = generateFlutterProject(compile(home()));
  const theme = files.find((file) => file.path === 'lib/linkerframe/theme.dart');
  assert.ok(theme);
  assert.match(theme.content, /ThemeData/);
  assert.match(theme.content, /0xFF7C6CF6/); // brand
  assert.match(theme.content, /static const double spaceUnit = 4/);
  assert.match(theme.content, /BoxShadow/);
  assert.match(theme.content, /blurRadius: 40/); // 来自 shadow.card
});

test('i18n：按 locale 生成资源 Map，运行时 lfText 回退 defaultLocale', () => {
  const files = generateFlutterProject(compile(home()));
  const i18n = files.find((file) => file.path === 'lib/linkerframe/i18n.dart');
  assert.ok(i18n);
  assert.match(i18n.content, /kLinkerDefaultLocale = "en"/);
  assert.match(i18n.content, /"zh-CN": <String, String>\{/);
  assert.match(i18n.content, /"home\.title": "Storefront"/);
  assert.match(i18n.content, /String lfText\(String locale, String key\)/);
});

test('事件绑定：on.press → LinkerHostScope.dispatch(LinkerAction)', () => {
  const files = generateFlutterProject(compile(home()));
  const page = files.find((file) => file.path === 'lib/linkerframe/page.dart');
  assert.ok(page);
  assert.match(
    page.content,
    /LinkerHostScope\.of\(context\)\.dispatch\(LinkerAction\("navigate", "\/form"\)\)/,
  );
  assert.match(page.content, /onPressed:/);
});

test('CLI：render --to flutter --out 写出完整工程', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lf-flutter-cli-'));
  try {
    const out = join(dir, 'app');
    const result = runCli([
      'render',
      '--to',
      'flutter',
      'demo/backend/pages/home.ts',
      '--out',
      out,
    ]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /45 supported · 1 placeholder/);
    for (const relative of [
      'pubspec.yaml',
      'lib/main.dart',
      'lib/linkerframe/page.dart',
      'test/widget_test.dart',
    ]) {
      assert.ok(existsSync(join(out, relative)), `缺少 ${relative}`);
    }
    assert.match(readFileSync(join(out, 'lib/linkerframe/page.dart'), 'utf8'), /class LinkerPage/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI：render --to flutter 省略 --out 时打印 page.dart', () => {
  const result = runCli(['render', '--to', 'flutter', 'demo/backend/pages/home.ts']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /class LinkerPage/);
  assert.match(result.stdout, /LinkerTokens/);
});

test('真实 Flutter SDK：analyze 无 error、test 通过', (t) => {
  const flutter = findFlutter();
  if (!flutter) {
    t.skip(
      '未找到 Flutter SDK（设置 FLUTTER_BIN 或把 flutter 加入 PATH）；CI 无 Flutter 环境时跳过',
    );
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), 'lf-flutter-sdk-'));
  try {
    writeProject(dir, generateFlutterProject(compile(FULL_PAGE)));
    const pub = spawnSync(flutter, ['pub', 'get'], {
      cwd: dir,
      encoding: 'utf8',
      timeout: 300_000,
    });
    assert.equal(pub.status, 0, pub.stderr || pub.stdout);

    const analyze = spawnSync(flutter, ['analyze'], {
      cwd: dir,
      encoding: 'utf8',
      timeout: 300_000,
    });
    assert.equal(analyze.status, 0, analyze.stdout + analyze.stderr);
    assert.match(analyze.stdout, /No issues found/);

    const tested = spawnSync(flutter, ['test'], {
      cwd: dir,
      encoding: 'utf8',
      timeout: 300_000,
    });
    assert.equal(tested.status, 0, tested.stdout + tested.stderr);
    assert.match(tested.stdout, /All tests passed/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('真实 Flutter SDK：package --target android --no-build 生成 android/ 平台目录', (t) => {
  const flutter = findFlutter();
  if (!flutter) {
    t.skip('未找到 Flutter SDK；跳过 Android 工程生成');
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), 'lf-android-gen-'));
  try {
    const out = join(dir, 'android');
    const result = runCli([
      'package',
      '--target',
      'android',
      'demo/backend/pages/home.ts',
      '--out',
      out,
      '--no-build',
      '--flutter',
      flutter,
    ]);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(existsSync(join(out, 'android/app/src/main/AndroidManifest.xml')));
    assert.ok(existsSync(join(out, 'pubspec.yaml')));
    assert.ok(existsSync(join(out, 'lib/linkerframe/page.dart')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
