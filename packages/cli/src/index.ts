// LinkerFrame CLI —— build：页面文件 → IR；render：页面文件 → 目标产物；
// validate：只跑诊断；dev：起一个最小 dev server 预览。
//
// 用法：
//   linkerframe build <page-file> [--out <file>]
//   linkerframe render --to web|react|vue <page-file> [--out <file|dir>]
//   linkerframe validate <page-file> [--format human|json]
//   linkerframe dev <page-file> [--port 5173]
//   linkerframe --help | --version

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { CompiledPage, Diagnostic } from '../../core/src/index.ts';
import {
  checkContrast,
  compile,
  DiagnosticCodes,
  DiagnosticError,
  formatDiagnostic,
  VERSION,
} from '../../core/src/index.ts';
import {
  emitPage,
  flutterNodeSupport,
  generateFlutterProject,
} from '../../renderer-flutter/src/index.ts';
import { renderDocument } from '../../renderer-web/src/index.ts';
import { startDevServer } from './dev.ts';
import { emitReactSource, emitVueSource } from './emit.ts';
import { loadPageDefinition } from './load.ts';
import { defaultPackageDir, packageAndroid, packageDesktop, writeProjectFiles } from './package.ts';

export type Target = 'web' | 'react' | 'vue' | 'flutter';
const TARGETS: readonly Target[] = ['web', 'react', 'vue', 'flutter'];

export interface CliIO {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  cwd: string;
}

function makeIO(partial: Partial<CliIO> = {}): CliIO {
  return {
    stdout: partial.stdout ?? ((text) => process.stdout.write(text)),
    stderr: partial.stderr ?? ((text) => process.stderr.write(text)),
    cwd: partial.cwd ?? process.cwd(),
  };
}

const HELP = `LinkerFrame —— 写一次后端页面逻辑，编译出多端 UI。设计令牌永不丢失。

用法：
  linkerframe build <page-file> [--out <file>] [--locale <tag>]        编译页面逻辑，输出规范化 IR（JSON）
  linkerframe render --to web <page-file> [--out <p>] [--locale <tag>] 渲染为完整 HTML 文档
  linkerframe render --to react <page-file> [--out <p>] [--locale <tag>] 生成可运行的 React 组件源码（.ts）
  linkerframe render --to vue <page-file> [--out <p>] [--locale <tag>]   生成可运行的 Vue h() 组件源码（.ts）
  linkerframe render --to flutter <page-file> --out <dir> [--locale <tag>]
                                                                      生成可直接 flutter run 的 Flutter 工程
  linkerframe package --target android <page-file> [--out <dir>] [--no-build] [--flutter <bin>]
                                                                      生成 Flutter 工程并构建 debug APK
  linkerframe package --target desktop <page-file> [--out <dir>]
                                                                      生成 Electron 桌面壳（加载 Web 产物）
  linkerframe validate <page-file> [--format human|json]               只跑编译与 schema 校验，输出诊断
  linkerframe dev <page-file> [--port 5173] [--locale <tag>]           起一个最小 dev server 供手验
  linkerframe --help                                                  显示帮助
  linkerframe --version                                               显示版本

说明：
  --out 可给文件名，也可给目录（自动写入 preview.html / App.ts）。
  --locale 选择渲染语言（如 en / zh-CN）；缺省取页面 i18n.defaultLocale，
           页面没有 i18n 时使用 en。未知 locale 会报错并列出可用语言。
  --format human|json  诊断输出格式，默认 human；json 时输出 { ok, diagnostics, … }。
           编译错误会一次聚合全部诊断（稳定错误码如 LF1001 / LF2001）。
  --port dev server 监听端口，默认 5173；dev 打印地址后保持运行，Ctrl-C 退出。
  --target package 目标：android | desktop。
  --flutter  Flutter 可执行文件路径；缺省读 FLUTTER_BIN，再回退 PATH 里的 flutter。
  --no-build  package --target android 只生成工程，不执行 flutter build apk。
  省略 --out 时产物打印到标准输出，便于管道组合；--to flutter 省略 --out 时打印 page.dart。
  page-file 需导出 PageDefinition：default / page（对象，或返回对象的零参函数）。
`;

/** 极简参数解析：支持 `--flag value` 与 `--flag=value` */
interface ParsedArgs {
  positionals: string[];
  flags: Record<string, string | true>;
}

function parseArgs(argv: string[]): ParsedArgs {
  const positionals: string[] = [];
  const flags: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const eq = token.indexOf('=');
      if (eq !== -1) {
        flags[token.slice(2, eq)] = token.slice(eq + 1);
      } else {
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          flags[token.slice(2)] = next;
          i++;
        } else {
          flags[token.slice(2)] = true;
        }
      }
    } else if (token === '-h') {
      flags.help = true;
    } else if (token === '-v') {
      flags.version = true;
    } else {
      positionals.push(token);
    }
  }
  return { positionals, flags };
}

function repoRoot(): string {
  // 本文件位于 <repo>/packages/cli/src/index.ts
  return fileURLToPath(new URL('../../../', import.meta.url));
}

function importPath(fromDir: string, target: string): string {
  const rel = relative(fromDir, target).split(sep).join('/');
  // 产物在仓库外（如 --out /tmp/…）时，相对路径会跨过 macOS 的 /tmp → /private/tmp
  // 软链并解析到错误位置；改用绝对 file URL，保证生成文件仍可直接 `node` 运行。
  if (rel.startsWith('..')) return pathToFileURL(target).href;
  return rel.startsWith('.') ? rel : `./${rel}`;
}

function emitPaths(outDir: string): { coreImport: string; reactImport: string; vueImport: string } {
  const root = repoRoot();

  // 安装后的 CLI 只有 dist，没有仓库源码；生成的组件应引用 npm 包名。
  // 仓库内仍保留相对路径，让 demo / tests 生成的 App.ts 可直接 `node` 运行。
  if (!existsSync(join(root, 'packages/core/src/index.ts'))) {
    return {
      coreImport: '@linkerframe/core',
      reactImport: '@linkerframe/renderer-react',
      vueImport: '@linkerframe/renderer-vue',
    };
  }

  return {
    coreImport: importPath(outDir, join(root, 'packages/core/src/index.ts')),
    reactImport: importPath(outDir, join(root, 'packages/renderer-react/src/index.ts')),
    vueImport: importPath(outDir, join(root, 'packages/renderer-vue/src/index.ts')),
  };
}

/** web/react/vue → { 默认文件名, 内容 } */
function renderTarget(
  page: CompiledPage,
  target: Target,
  outDir: string,
  locale?: string,
): { name: string; content: string } {
  if (target === 'web') {
    return {
      name: 'preview.html',
      content: renderDocument(page, `LinkerFrame · ${page.route}`, { locale }),
    };
  }
  const paths = emitPaths(outDir);
  if (target === 'react') {
    return { name: 'App.ts', content: emitReactSource(page, paths, locale) };
  }
  return { name: 'App.ts', content: emitVueSource(page, paths, locale) };
}

function writeOut(out: string, defaultName: string, content: string): string {
  const looksLikeFile = extname(out) !== '';
  const file = looksLikeFile ? resolve(out) : resolve(out, defaultName);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content, 'utf8');
  return file;
}

function toIrJson(page: CompiledPage): string {
  return JSON.stringify(
    {
      irVersion: page.irVersion,
      route: page.route,
      theme: page.theme,
      spec: page.spec,
      nodeCount: page.nodeCount,
      createdAt: page.createdAt,
      i18n: page.i18n,
    },
    null,
    2,
  );
}

type OutputFormat = 'human' | 'json';

/** 统一错误出口：human 打印聚合文案，json 输出 { ok:false, diagnostics } */
function emitError(err: unknown, format: OutputFormat, io: CliIO): number {
  const diagnostics: Diagnostic[] =
    err instanceof DiagnosticError
      ? [...err.diagnostics]
      : [
          {
            code: DiagnosticCodes.PAGE_LOAD_FAILED,
            severity: 'error',
            path: 'pageFile',
            message: err instanceof Error ? err.message : String(err),
          },
        ];

  if (format === 'json') {
    io.stderr(`${JSON.stringify({ ok: false, diagnostics }, null, 2)}\n`);
  } else {
    const message = err instanceof Error ? err.message : String(err);
    io.stderr(`❌ ${message}\n`);
  }
  return 1;
}

/** 对比度不足只在 human 模式提示；json 模式随 diagnostics 一起返回 */
function writeContrastWarnings(
  diagnostics: readonly Diagnostic[],
  format: OutputFormat,
  io: CliIO,
): void {
  if (format === 'json') return;
  for (const item of diagnostics) io.stderr(`⚠️  ${formatDiagnostic(item)}\n`);
}

export async function runCli(argv: string[], partialIO: Partial<CliIO> = {}): Promise<number> {
  const io = makeIO(partialIO);

  if (argv.length === 0 || argv.includes('--help') || argv.includes('-h')) {
    io.stdout(HELP);
    return 0;
  }
  if (argv.includes('--version') || argv.includes('-v')) {
    io.stdout(`linkerframe ${VERSION}\n`);
    return 0;
  }

  const [command, ...rest] = argv;
  const COMMANDS = ['build', 'render', 'validate', 'dev', 'package'] as const;
  if (!COMMANDS.includes(command as (typeof COMMANDS)[number])) {
    io.stderr(`❌ 未知命令：${command}\n\n${HELP}`);
    return 2;
  }

  const { positionals, flags } = parseArgs(rest);
  const pageFile = positionals[0];
  if (!pageFile) {
    io.stderr(`❌ 缺少页面文件参数。用法：linkerframe ${command} <page-file>\n`);
    return 2;
  }

  let target: Target | undefined;
  if (command === 'render') {
    const raw = flags.to;
    if (typeof raw !== 'string' || !TARGETS.includes(raw as Target)) {
      io.stderr(
        `❌ --to 必须是 ${TARGETS.join(' | ')} 之一，收到：${typeof raw === 'string' ? raw : '（缺失）'}\n`,
      );
      return 2;
    }
    target = raw as Target;
  }

  let packageTarget: 'android' | 'desktop' | undefined;
  if (command === 'package') {
    const raw = flags.target;
    if (raw !== 'android' && raw !== 'desktop') {
      io.stderr(
        `❌ --target 必须是 android | desktop 之一，收到：${typeof raw === 'string' ? raw : '（缺失）'}\n`,
      );
      return 2;
    }
    packageTarget = raw;
  }

  const outFlag = typeof flags.out === 'string' ? flags.out : undefined;
  const flutterFlag = typeof flags.flutter === 'string' ? flags.flutter : undefined;
  const noBuild = flags['no-build'] === true;

  const localeFlag = flags.locale;
  if (localeFlag !== undefined && (typeof localeFlag !== 'string' || localeFlag.length === 0)) {
    io.stderr('❌ --locale 需要一个语言标签，例如 --locale zh-CN\n');
    return 2;
  }

  const formatFlag = flags.format;
  let format: OutputFormat = 'human';
  if (formatFlag !== undefined) {
    if (formatFlag !== 'human' && formatFlag !== 'json') {
      io.stderr(
        `❌ --format 必须是 human | json 之一，收到：${typeof formatFlag === 'string' ? formatFlag : '（缺失）'}\n`,
      );
      return 2;
    }
    format = formatFlag;
  }

  const pagePath = resolve(io.cwd ?? process.cwd(), pageFile);

  // dev：起一个最小 dev server；不编译一次就退出，而是持续服务
  if (command === 'dev') {
    const rawPort = flags.port;
    const port = rawPort === undefined ? 5173 : Number(rawPort);
    if (!Number.isInteger(port) || port < 0) {
      io.stderr(
        `❌ --port 必须是整数端口，收到：${typeof rawPort === 'string' ? rawPort : '（缺失）'}\n`,
      );
      return 2;
    }
    try {
      const server = await startDevServer({
        load: () => loadPageDefinition(pagePath),
        port,
        host: '127.0.0.1',
      });
      io.stdout(`LinkerFrame dev server 已启动：${server.url}\n`);
      io.stdout('  刷新浏览器即可看到最新编译结果；Ctrl-C 退出。\n');
      // 持续运行，直到进程被中断
      await new Promise<void>(() => undefined);
      return 0;
    } catch (err) {
      return emitError(err, format, io);
    }
  }

  try {
    const definition = await loadPageDefinition(pagePath);
    const page = compile(definition);

    // 校验 locale 必须真实存在于页面的 i18n 表中；无 i18n 时只有默认 en。
    let locale: string | undefined;
    if (typeof localeFlag === 'string') {
      const available = page.i18n ? Object.keys(page.i18n.locales) : ['en'];
      if (!available.includes(localeFlag)) {
        io.stderr(`❌ 未知 locale "${localeFlag}"；可用 locale：${available.join(' | ')}\n`);
        return 2;
      }
      locale = localeFlag;
    }

    // 对比度只作为 warning 诊断暴露，绝不阻塞编译/渲染。
    const contrast = checkContrast(page.theme, { level: 'AA' });

    // package：生成平台工程并（可选）构建产物
    if (command === 'package') {
      const targetName = packageTarget as 'android' | 'desktop';
      const outDir = outFlag
        ? resolve(outFlag)
        : defaultPackageDir(io.cwd ?? process.cwd(), targetName);
      const result =
        targetName === 'android'
          ? packageAndroid(page, outDir, io, {
              flutterBin: flutterFlag,
              build: !noBuild,
              locale,
            })
          : packageDesktop(page, outDir, io, { locale });
      if (format === 'json') {
        io.stdout(
          `${JSON.stringify(
            {
              ok: result.ok,
              target: targetName,
              out: result.outDir,
              artifact: result.artifact,
              message: result.message,
              diagnostics: contrast,
            },
            null,
            2,
          )}\n`,
        );
      } else {
        io.stdout(`${result.ok ? '✅' : '❌'} ${result.message}\n`);
        writeContrastWarnings(contrast, format, io);
      }
      return result.ok ? 0 : 1;
    }

    // validate：只跑编译与 schema 校验，不写任何文件
    if (command === 'validate') {
      const diagnostics: Diagnostic[] = [...contrast];
      if (format === 'json') {
        io.stdout(
          `${JSON.stringify(
            {
              ok: true,
              route: page.route,
              irVersion: page.irVersion,
              nodeCount: page.nodeCount,
              diagnostics,
            },
            null,
            2,
          )}\n`,
        );
        return 0;
      }
      io.stdout(
        `✅ ${page.route} 校验通过：irVersion ${page.irVersion}，${page.nodeCount} 个节点，${diagnostics.length} 条提示\n`,
      );
      writeContrastWarnings(diagnostics, format, io);
      return 0;
    }

    if (command === 'build') {
      const json = toIrJson(page);
      if (format === 'json') {
        const payload: Record<string, unknown> = {
          ok: true,
          ir: JSON.parse(json) as unknown,
          diagnostics: contrast,
        };
        if (outFlag) payload.out = writeOut(outFlag, `${page.route}.ir.json`, json);
        io.stdout(`${JSON.stringify(payload, null, 2)}\n`);
        return 0;
      }
      if (outFlag) {
        const file = writeOut(outFlag, `${page.route}.ir.json`, json);
        io.stdout(`✅ IR 已写入 ${file}（${page.nodeCount} 个节点）\n`);
      } else {
        io.stdout(json + '\n');
      }
      writeContrastWarnings(contrast, format, io);
      return 0;
    }

    // flutter：生成完整工程；省略 --out 时打印 page.dart，便于管道查看
    if (target === 'flutter') {
      const files = generateFlutterProject(page, { locale });
      if (outFlag) {
        const outDir = resolve(outFlag);
        writeProjectFiles(outDir, files);
        if (format === 'json') {
          io.stdout(
            `${JSON.stringify(
              {
                ok: true,
                target: 'flutter',
                out: outDir,
                files: files.map((file) => file.path),
                diagnostics: contrast,
              },
              null,
              2,
            )}\n`,
          );
          return 0;
        }
        const support = flutterNodeSupport();
        io.stdout(
          `✅ 已生成 Flutter 工程 ${outDir}（${page.nodeCount} 个节点${
            locale ? `，locale ${locale}` : ''
          }）\n`,
        );
        io.stdout(
          `   节点覆盖：${support.supported} supported · ${support.placeholder} placeholder（native 注册点）\n`,
        );
        io.stdout(
          `   下一步：cd ${outDir} && flutter pub get && flutter analyze && flutter test\n`,
        );
      } else if (format === 'json') {
        io.stdout(
          `${JSON.stringify(
            {
              ok: true,
              target: 'flutter',
              content: emitPage(page, { locale }),
              diagnostics: contrast,
            },
            null,
            2,
          )}\n`,
        );
      } else {
        io.stdout(emitPage(page, { locale }));
      }
      writeContrastWarnings(contrast, format, io);
      return 0;
    }

    // render
    const outDir = outFlag
      ? extname(outFlag)
        ? dirname(resolve(outFlag))
        : resolve(outFlag)
      : (io.cwd ?? process.cwd());
    const artifact = renderTarget(page, target as Target, outDir, locale);
    if (format === 'json') {
      const payload: Record<string, unknown> = {
        ok: true,
        target,
        diagnostics: contrast,
      };
      if (outFlag) {
        payload.out = writeOut(outFlag, artifact.name, artifact.content);
      } else {
        payload.content = artifact.content;
      }
      io.stdout(`${JSON.stringify(payload, null, 2)}\n`);
      return 0;
    }
    if (outFlag) {
      const file = writeOut(outFlag, artifact.name, artifact.content);
      io.stdout(
        `✅ 已生成 ${target} 产物 ${file}（${page.nodeCount} 个节点${
          locale ? `，locale ${locale}` : ''
        }）\n`,
      );
    } else {
      io.stdout(artifact.content);
    }
    writeContrastWarnings(contrast, format, io);
    return 0;
  } catch (err) {
    return emitError(err, format, io);
  }
}
