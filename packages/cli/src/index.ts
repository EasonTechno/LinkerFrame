// LinkerFrame CLI —— build：页面文件 → IR；render：页面文件 → 目标产物。
//
// 用法：
//   linkerframe build <page-file> [--out <file>]
//   linkerframe render --to web|react|vue <page-file> [--out <file|dir>]
//   linkerframe --help | --version

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { CompiledPage } from '../../core/src/index.ts';
import { compile, VERSION } from '../../core/src/index.ts';
import { renderDocument } from '../../renderer-web/src/index.ts';
import { emitReactSource, emitVueSource } from './emit.ts';
import { loadPageDefinition } from './load.ts';

export type Target = 'web' | 'react' | 'vue';
const TARGETS: readonly Target[] = ['web', 'react', 'vue'];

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
  linkerframe build <page-file> [--out <file>]        编译页面逻辑，输出规范化 IR（JSON）
  linkerframe render --to web <page-file> [--out <p>] 渲染为完整 HTML 文档
  linkerframe render --to react <page-file> [--out <p>] 生成可运行的 React 组件源码（.ts）
  linkerframe render --to vue <page-file> [--out <p>]   生成可运行的 Vue h() 组件源码（.ts）
  linkerframe --help                                  显示帮助
  linkerframe --version                               显示版本

说明：
  --out 可给文件名，也可给目录（自动写入 preview.html / App.ts）。
  省略 --out 时产物打印到标准输出，便于管道组合。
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
  return {
    coreImport: importPath(outDir, join(root, 'packages/core/src/index.ts')),
    reactImport: importPath(outDir, join(root, 'packages/renderer-react/src/index.ts')),
    vueImport: importPath(outDir, join(root, 'packages/renderer-vue/src/index.ts')),
  };
}

/** web/react/vue → { 默认文件名, 内容 } */
function renderTarget(page: CompiledPage, target: Target, outDir: string): { name: string; content: string } {
  if (target === 'web') {
    return { name: 'preview.html', content: renderDocument(page, `LinkerFrame · ${page.route}`) };
  }
  const paths = emitPaths(outDir);
  if (target === 'react') {
    return { name: 'App.ts', content: emitReactSource(page, paths) };
  }
  return { name: 'App.ts', content: emitVueSource(page, paths) };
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
      route: page.route,
      theme: page.theme,
      spec: page.spec,
      nodeCount: page.nodeCount,
      createdAt: page.createdAt,
    },
    null,
    2,
  );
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
  if (command !== 'build' && command !== 'render') {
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

  const outFlag = typeof flags.out === 'string' ? flags.out : undefined;

  try {
    const definition = await loadPageDefinition(resolve(io.cwd ?? process.cwd(), pageFile));
    const page = compile(definition);

    if (command === 'build') {
      const json = toIrJson(page);
      if (outFlag) {
        const file = writeOut(outFlag, `${page.route}.ir.json`, json);
        io.stdout(`✅ IR 已写入 ${file}（${page.nodeCount} 个节点）\n`);
      } else {
        io.stdout(json + '\n');
      }
      return 0;
    }

    // render
    const outDir = outFlag ? (extname(outFlag) ? dirname(resolve(outFlag)) : resolve(outFlag)) : io.cwd ?? process.cwd();
    const artifact = renderTarget(page, target as Target, outDir);
    if (outFlag) {
      const file = writeOut(outFlag, artifact.name, artifact.content);
      io.stdout(`✅ 已生成 ${target} 产物 ${file}（${page.nodeCount} 个节点）\n`);
    } else {
      io.stdout(artifact.content);
    }
    return 0;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    io.stderr(`❌ ${message}\n`);
    return 1;
  }
}
