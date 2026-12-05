// 桌面壳测试：package --target desktop 生成 Electron 工程；
// 设置 LINKERFRAME_DESKTOP_SMOKE=1 时真实启动窗口并断言加载完成日志。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'bin/linkerframe.mjs');

function runCli(args: string[], cwd = ROOT) {
  return spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' });
}

test('CLI：package --target desktop 生成可启动的 Electron 壳', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lf-desktop-'));
  const out = join(dir, 'desktop');
  try {
    const result = runCli([
      'package',
      '--target',
      'desktop',
      'demo/backend/pages/home.ts',
      '--out',
      out,
    ]);
    assert.equal(result.status, 0, result.stderr);
    for (const relative of ['main.cjs', 'package.json', 'web/index.html', 'README.md']) {
      assert.ok(existsSync(join(out, relative)), `缺少 ${relative}`);
    }

    const main = readFileSync(join(out, 'main.cjs'), 'utf8');
    assert.match(main, /new BrowserWindow/);
    assert.match(main, /loadFile\(path\.join\(__dirname, 'web', 'index\.html'\)\)/);
    assert.match(main, /\[linkerframe\] window ready/);

    const html = readFileSync(join(out, 'web/index.html'), 'utf8');
    assert.match(html, /data-lf-id=/);

    const pkg = JSON.parse(readFileSync(join(out, 'package.json'), 'utf8')) as {
      main?: string;
      scripts?: { start?: string };
    };
    assert.equal(pkg.main, 'main.cjs');
    assert.equal(pkg.scripts?.start, 'electron .');

    if (process.env.LINKERFRAME_DESKTOP_SMOKE === '1') {
      const electron = join(ROOT, 'node_modules/.bin/electron');
      if (!existsSync(electron)) {
        console.log('LINKERFRAME_DESKTOP_SMOKE=1 但未安装 electron，跳过窗口启动');
        return;
      }
      const smoke = spawnSync(electron, ['.'], {
        cwd: out,
        encoding: 'utf8',
        timeout: 120_000,
        env: { ...process.env, LF_SMOKE: '1' },
      });
      assert.equal(smoke.status, 0, smoke.stderr || smoke.stdout);
      assert.match(smoke.stdout, /\[linkerframe\] window ready/);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
