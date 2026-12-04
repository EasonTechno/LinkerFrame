// CLI 端到端测试：通过真实子进程验证分派、产物与退出码。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'bin/linkerframe.mjs');
const PAGE = join(ROOT, 'demo/backend/pages/dashboard.ts');

function run(args: string[], cwd = ROOT) {
  return spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' });
}

function tempDir(): string {
  mkdirSync(join(ROOT, '.tmp'), { recursive: true });
  return mkdtempSync(join(ROOT, '.tmp/cli-test-'));
}

test('--help 退出码 0，打印中文用法', () => {
  const result = run(['--help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /用法/);
  assert.match(result.stdout, /linkerframe build/);
});

test('--version 退出码 0，打印版本', () => {
  const result = run(['--version']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /^linkerframe \d+\.\d+\.\d+/);
});

test('build 输出可解析的 IR JSON', () => {
  const result = run(['build', PAGE]);
  assert.equal(result.status, 0);
  const ir = JSON.parse(result.stdout);
  assert.equal(ir.route, 'dashboard');
  assert.equal(ir.spec.kind, 'screen');
  assert.equal(ir.nodeCount, 10);
  assert.equal(ir.theme.name, 'brand');
});

test('build --out 写入文件', () => {
  const dir = tempDir();
  try {
    const out = join(dir, 'page.ir.json');
    const result = run(['build', PAGE, '--out', out]);
    assert.equal(result.status, 0);
    assert.ok(existsSync(out));
    assert.equal(JSON.parse(readFileSync(out, 'utf8')).nodeCount, 10);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('render --to web 输出完整 HTML 文档', () => {
  const result = run(['render', '--to', 'web', PAGE]);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /^<!doctype html>/);
  assert.match(result.stdout, /data-lf-id="dashboard\.screen\.1"/);
});

test('render --to react 生成可运行组件源码，且运行后产出 SSR HTML', () => {
  const dir = tempDir();
  try {
    const out = join(dir, 'App.ts');
    const result = run(['render', '--to=react', PAGE, `--out=${out}`]);
    assert.equal(result.status, 0);
    const source = readFileSync(out, 'utf8');
    assert.match(source, /createNodeView/);
    assert.match(source, /renderToStaticMarkup/);

    const executed = spawnSync(process.execPath, [out], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(executed.status, 0, executed.stderr);
    assert.match(executed.stdout, /data-lf-route="dashboard"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('render --to vue 生成可运行组件源码，且运行后产出 SSR HTML', () => {
  const dir = tempDir();
  try {
    const out = join(dir, 'App.ts');
    const result = run(['render', '--to', 'vue', PAGE, '--out', out]);
    assert.equal(result.status, 0);
    const source = readFileSync(out, 'utf8');
    assert.match(source, /renderToString/);

    const executed = spawnSync(process.execPath, [out], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(executed.status, 0, executed.stderr);
    assert.match(executed.stdout, /data-lf-route="dashboard"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('render --to react 写到仓库外（系统临时目录）后仍可直接执行', () => {
  const dir = mkdtempSync(join(tmpdir(), 'linkerframe-cli-'));
  try {
    const out = join(dir, 'App.ts');
    const result = run(['render', '--to', 'react', PAGE, '--out', out]);
    assert.equal(result.status, 0);
    const executed = spawnSync(process.execPath, [out], { cwd: dir, encoding: 'utf8' });
    assert.equal(executed.status, 0, executed.stderr);
    assert.match(executed.stdout, /data-lf-route="dashboard"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('render --to <非法目标> 退出码 2，并给出中文提示', () => {
  const result = run(['render', '--to', 'svelte', PAGE]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /--to 必须是 web \| react \| vue/);
});

test('render 缺少 --to 退出码 2', () => {
  const result = run(['render', PAGE]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /--to 必须是/);
});

test('缺少页面文件参数退出码 2', () => {
  const result = run(['build']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /缺少页面文件参数/);
});

test('未知命令退出码 2', () => {
  const result = run(['deploy', PAGE]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /未知命令/);
});

test('页面文件不存在退出码 1，并给出中文提示', () => {
  const result = run(['build', 'does-not-exist.ts']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /无法加载页面文件/);
});

test('build 输出 irVersion 与语言无关的 i18n 表', () => {
  const result = run(['build', PAGE]);
  assert.equal(result.status, 0);
  const ir = JSON.parse(result.stdout);
  assert.equal(ir.irVersion, 1);
  assert.equal(ir.i18n.defaultLocale, 'en');
  assert.equal(ir.i18n.locales['zh-CN']['dashboard.title'], '运营总览');
  // spec 中保留 key，而不是已解析的文案
  assert.deepEqual(ir.spec.children[0].title, { t: 'dashboard.title' });
});

test('build --locale 接受已知语言', () => {
  const result = run(['build', PAGE, '--locale', 'zh-CN']);
  assert.equal(result.status, 0);
  assert.equal(JSON.parse(result.stdout).irVersion, 1);
});

test('render --to web --locale zh-CN 输出中文文案与正确的 html lang', () => {
  const result = run(['render', '--to', 'web', PAGE, '--locale', 'zh-CN']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /<html lang="zh-CN">/);
  assert.match(result.stdout, /运营总览/);
  assert.ok(!result.stdout.includes('Operations Overview'));
});

test('render --to react --locale zh-CN 生成产物运行后输出中文', () => {
  const dir = tempDir();
  try {
    const out = join(dir, 'App.ts');
    const result = run(['render', '--to', 'react', PAGE, '--locale', 'zh-CN', '--out', out]);
    assert.equal(result.status, 0);
    const source = readFileSync(out, 'utf8');
    assert.match(source, /locale = "zh-CN"/);

    const executed = spawnSync(process.execPath, [out], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(executed.status, 0, executed.stderr);
    assert.match(executed.stdout, /运营总览/);
    assert.ok(!executed.stdout.includes('Operations Overview'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('未知 locale 退出码 2，并列出可用 locale', () => {
  const result = run(['render', '--to', 'web', PAGE, '--locale', 'fr-FR']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /未知 locale "fr-FR"；可用 locale：en \| zh-CN/);
});
