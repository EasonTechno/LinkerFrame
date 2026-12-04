// Diagnostics 测试：编译错误一次聚合、稳定错误码与节点路径、CLI --format json。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { CompileError, compile, type PageDefinition } from '../packages/core/src/index.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'bin/linkerframe.mjs');
const PAGE = join(ROOT, 'demo/backend/pages/dashboard.ts');

function run(args: string[]): ReturnType<typeof spawnSync> {
  return spawnSync(process.execPath, [CLI, ...args], { cwd: ROOT, encoding: 'utf8' });
}

function brokenPage(): PageDefinition {
  return {
    route: 'dashboard',
    theme: 'brand',
    i18n: { defaultLocale: 'en', locales: { en: { ok: 'OK' } } },
    root: {
      kind: 'screen',
      title: { t: 'missing.title' },
      children: [
        { kind: 'header', title: 'literal', subtitle: { t: 'missing.subtitle' } },
        { kind: 'button', label: { t: 'missing.label' }, action: 'go' },
      ],
    },
  };
}

function compileError(page: PageDefinition): CompileError {
  try {
    compile(page);
  } catch (err) {
    if (err instanceof CompileError) return err;
    throw new Error(`应抛出 CompileError，实际 ${String(err)}`);
  }
  throw new Error('compile() 应抛出 CompileError');
}

test('compile：一次聚合所有 i18n 问题（LF2001），路径使用节点路径', () => {
  const error = compileError(brokenPage());
  assert.equal(error.diagnostics.length, 3);
  assert.deepEqual(
    error.diagnostics.map((d) => d.code),
    ['LF2001', 'LF2001', 'LF2001'],
  );
  assert.deepEqual(
    error.diagnostics.map((d) => d.path),
    ['dashboard.title', 'dashboard.children[0].subtitle', 'dashboard.children[1].label'],
  );
  // 旧版带 kind 注解的文案含义保留
  assert.match(error.message, /root\.children\[0\] \(header\)\.subtitle 引用了不存在的 i18n key/);
});

test('compile：缺 root → LF1001；根非 screen → LF1002', () => {
  const missing = compileError({ route: 'x' } as unknown as PageDefinition);
  assert.equal(missing.diagnostics[0].code, 'LF1001');
  assert.equal(missing.diagnostics[0].path, 'page.root');

  const notScreen = compileError({
    route: 'x',
    root: { kind: 'text', text: '不是整页' },
  });
  assert.equal(notScreen.diagnostics[0].code, 'LF1002');
  assert.match(notScreen.message, /根节点必须是 "screen"/);
});

test('compile：未知节点 kind → LF1004', () => {
  const error = compileError({
    route: 'x',
    root: {
      kind: 'screen',
      title: 'ok',
      children: [{ kind: 'mystery' }],
    },
  } as unknown as PageDefinition);
  const issue = error.diagnostics.find((d) => d.code === 'LF1004');
  assert.ok(issue);
  assert.equal(issue.path, 'x.children[0].kind');
  assert.match(issue.message, /未知节点类型 "mystery"/);
});

test('CLI --format json：失败时 stderr 输出 { ok:false, diagnostics }', () => {
  mkdirSync(join(ROOT, '.tmp'), { recursive: true });
  const dir = mkdtempSync(join(ROOT, '.tmp/diagnostics-test-'));
  try {
    const file = join(dir, 'bad.ts');
    writeFileSync(
      file,
      `export const page = {
  route: 'bad',
  theme: 'brand',
  i18n: { defaultLocale: 'en', locales: { en: { ok: 'OK' } } },
  root: { kind: 'screen', title: { t: 'missing.title' }, children: [] },
};
`,
      'utf8',
    );

    const json = run(['build', file, '--format', 'json']);
    assert.equal(json.status, 1);
    const payload = JSON.parse(json.stderr) as {
      ok: boolean;
      diagnostics: { code: string; path: string }[];
    };
    assert.equal(payload.ok, false);
    assert.equal(payload.diagnostics[0].code, 'LF2001');
    assert.equal(payload.diagnostics[0].path, 'bad.title');

    const human = run(['build', file]);
    assert.equal(human.status, 1);
    assert.match(human.stderr, /❌ compile\(\): 发现 1 个问题/);
    assert.match(human.stderr, /\[LF2001\] bad\.title/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI --format json：成功时输出 ir + 非阻塞的对比度 warning', () => {
  const result = run(['build', PAGE, '--format', 'json']);
  assert.equal(result.status, 0, result.stderr);
  const payload = JSON.parse(result.stdout) as {
    ok: boolean;
    ir: { route: string; irVersion: number };
    diagnostics: { code: string; severity: string }[];
  };
  assert.equal(payload.ok, true);
  assert.equal(payload.ir.route, 'dashboard');
  assert.equal(payload.ir.irVersion, 1);
  assert.ok(Array.isArray(payload.diagnostics));
  assert.ok(
    payload.diagnostics.some((d) => d.code === 'LF4001' && d.severity === 'warning'),
    '默认 brand 主题的 onBrand/brand 对比度不足，应作为 warning 暴露',
  );
});

test('CLI --format 非法值退出码 2', () => {
  const result = run(['build', PAGE, '--format', 'yaml']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /--format 必须是 human \| json/);
});
