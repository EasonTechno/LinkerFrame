// 打包目标：Android（Flutter APK）与桌面壳（Electron）。
//
// Android：生成 Flutter 工程 → `flutter create` 补全 android/ 平台目录 →
//          `flutter pub get` → `flutter build apk --debug`，打印 APK 路径。
// Desktop：把 Web 渲染产物写进 web/，生成最小 Electron 壳（main.cjs + package.json），
//          `npm run start` 打开窗口。本机无 Rust，所以桌面壳选 Electron。

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import type { CompiledPage } from '../../core/src/index.ts';
import {
  flutterProjectName,
  generateFlutterProject,
  type GeneratedFile,
} from '../../renderer-flutter/src/index.ts';
import { renderDocument } from '../../renderer-web/src/index.ts';

export interface PackageIO {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  cwd: string;
}

export interface PackageOptions {
  /** Flutter 可执行文件；缺省读 FLUTTER_BIN / LINKERFRAME_FLUTTER，最后回退 PATH 里的 flutter */
  flutterBin?: string;
  /** android：是否真正执行 flutter build apk；false 时只生成工程 */
  build?: boolean;
  locale?: string;
}

export interface PackageResult {
  ok: boolean;
  outDir: string;
  artifact?: string;
  message: string;
}

export function writeProjectFiles(root: string, files: GeneratedFile[]): void {
  for (const file of files) {
    const target = join(root, file.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, file.content, 'utf8');
  }
}

export function resolveFlutterBin(explicit?: string): string {
  return explicit ?? process.env.FLUTTER_BIN ?? process.env.LINKERFRAME_FLUTTER ?? 'flutter';
}

function run(
  command: string,
  args: string[],
  cwd: string,
  io: PackageIO,
): { status: number; stdout: string; stderr: string } {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    timeout: 30 * 60 * 1000,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.stdout) io.stdout(result.stdout);
  if (result.stderr) io.stderr(result.stderr);
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

function tail(text: string, lines = 12): string {
  return text.trim().split('\n').slice(-lines).join('\n');
}

/** Android：生成 Flutter 工程并（可选）构建 debug APK */
export function packageAndroid(
  page: CompiledPage,
  outDir: string,
  io: PackageIO,
  options: PackageOptions = {},
): PackageResult {
  const projectName = flutterProjectName(page.route);
  mkdirSync(outDir, { recursive: true });

  // 1) 用 Flutter 官方模板补全 android/ 平台目录（Gradle、Manifest、MainActivity）。
  const flutterBin = resolveFlutterBin(options.flutterBin);
  const created = run(
    flutterBin,
    [
      'create',
      '--platforms=android',
      '--project-name',
      projectName,
      '--org',
      'com.linkerframe',
      '.',
    ],
    outDir,
    io,
  );
  if (created.status !== 0) {
    // 没有 Flutter SDK 时仍把 Dart 源码落盘，方便用户装好 SDK 后直接 build。
    writeProjectFiles(
      outDir,
      generateFlutterProject(page, { projectName, locale: options.locale }),
    );
    return {
      ok: false,
      outDir,
      message:
        `无法执行 ${flutterBin} create。已生成 Dart 源码；安装 Flutter 后运行：\n` +
        `  cd ${outDir} && ${flutterBin} create --platforms=android . && ${flutterBin} build apk --debug\n` +
        `错误：${tail(created.stderr || created.stdout)}`,
    };
  }

  // 2) 覆盖模板生成的 lib/ 与 pubspec（模板只是平台脚手架）。
  writeProjectFiles(outDir, generateFlutterProject(page, { projectName, locale: options.locale }));
  io.stdout(`✅ Flutter 工程已生成：${outDir}\n`);

  if (options.build === false) {
    return {
      ok: true,
      outDir,
      message: `已跳过构建。运行：cd ${outDir} && ${flutterBin} build apk --debug`,
    };
  }

  // 3) 解析依赖 + 构建 debug APK。
  const pub = run(flutterBin, ['pub', 'get'], outDir, io);
  if (pub.status !== 0) {
    return {
      ok: false,
      outDir,
      message: `flutter pub get 失败：${tail(pub.stderr || pub.stdout)}`,
    };
  }
  const built = run(flutterBin, ['build', 'apk', '--debug'], outDir, io);
  const apk = join(outDir, 'build', 'app', 'outputs', 'flutter-apk', 'app-debug.apk');
  if (built.status !== 0 || !existsSync(apk)) {
    return {
      ok: false,
      outDir,
      message: `flutter build apk --debug 失败：${tail(built.stderr || built.stdout)}`,
    };
  }
  return { ok: true, outDir, artifact: apk, message: `APK：${apk}` };
}

function desktopMain(page: CompiledPage): string {
  return `// 由 linkerframe package --target desktop 生成，请勿手改。
const { app, BrowserWindow } = require('electron');
const path = require('node:path');

const PAGE_TITLE = ${JSON.stringify(`LinkerFrame · ${page.route}`)};

function createWindow() {
  const win = new BrowserWindow({
    width: 1180,
    height: 820,
    backgroundColor: '#0B1020',
    title: PAGE_TITLE,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.loadFile(path.join(__dirname, 'web', 'index.html'));

  win.webContents.on('did-finish-load', () => {
    console.log('[linkerframe] window ready: ' + win.webContents.getURL());
    if (process.env.LF_SMOKE === '1') {
      setTimeout(() => app.quit(), 250);
    }
  });

  win.webContents.on('did-fail-load', (_event, code, description) => {
    console.error('[linkerframe] load failed: ' + code + ' ' + description);
    if (process.env.LF_SMOKE === '1') {
      app.exit(1);
    }
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
`;
}

function desktopPackageJson(page: CompiledPage): string {
  const name = `linkerframe-desktop-${flutterProjectName(page.route).replace(/^linkerframe_/, '')}`;
  return `${JSON.stringify(
    {
      name,
      version: '0.1.0',
      private: true,
      description: `LinkerFrame desktop shell for ${page.route}`,
      main: 'main.cjs',
      scripts: { start: 'electron .' },
      devDependencies: { electron: '^45.6.1' },
    },
    null,
    2,
  )}\n`;
}

function desktopReadme(page: CompiledPage, outDir: string): string {
  return `# LinkerFrame Desktop Shell

Generated by \`linkerframe package --target desktop\` for \`${page.route}\`.

\`web/index.html\` is the web renderer output; \`main.cjs\` is a minimal Electron shell.

\`\`\`bash
cd ${outDir}
npm run start
\`\`\`

The shell resolves \`electron\` from an ancestor \`node_modules\` when the project is
generated inside the LinkerFrame repository. For a standalone directory run
\`npm install\` once.

Set \`LF_SMOKE=1\` to open the window, log \`[linkerframe] window ready\`, and quit
automatically (used by the acceptance smoke test).
`;
}

/** Desktop：Web 产物 + 最小 Electron 壳（无签名 / 无安装包） */
export function packageDesktop(
  page: CompiledPage,
  outDir: string,
  io: PackageIO,
  options: PackageOptions = {},
): PackageResult {
  mkdirSync(outDir, { recursive: true });
  const html = renderDocument(page, `LinkerFrame · ${page.route}`, { locale: options.locale });
  writeProjectFiles(outDir, [
    { path: 'web/index.html', content: html },
    { path: 'main.cjs', content: desktopMain(page) },
    { path: 'package.json', content: desktopPackageJson(page) },
    { path: 'README.md', content: desktopReadme(page, outDir) },
  ]);
  io.stdout(`✅ 桌面壳已生成：${outDir}\n`);
  return {
    ok: true,
    outDir,
    message: `运行：cd ${outDir} && npm run start`,
  };
}

/** 解析相对路径；package 命令默认目录 */
export function defaultPackageDir(cwd: string, target: 'android' | 'desktop'): string {
  return resolve(cwd, target === 'android' ? 'linkerframe-android' : 'linkerframe-desktop');
}
