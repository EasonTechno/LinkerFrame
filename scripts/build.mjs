#!/usr/bin/env node
// Build every workspace package with tsc.
//
// Sources keep repo-relative cross-package imports (../../core/src/index.ts) so
// Node 24 can execute them natively without a build. For dist we compile a staged
// copy in which those specifiers become npm package names. Intra-package `.ts`
// imports are rewritten to `.js` by TypeScript's rewriteRelativeImportExtensions.

import {
  cpSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const STAGE_ROOT = join(ROOT, '.build');
const TSC = join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');

/** Dependency order: each package is compiled after everything it imports. */
const PACKAGES = [
  'core',
  'renderer-shared',
  'runtime',
  'renderer-web',
  'renderer-react',
  'renderer-vue',
  'renderer-flutter',
  'cli',
];

const PACKAGE_NAMES = {
  core: '@linkerframe/core',
  'renderer-shared': '@linkerframe/renderer-shared',
  runtime: '@linkerframe/runtime',
  'renderer-web': '@linkerframe/renderer-web',
  'renderer-react': '@linkerframe/renderer-react',
  'renderer-vue': '@linkerframe/renderer-vue',
  'renderer-flutter': '@linkerframe/renderer-flutter',
  cli: 'linkerframe',
};

const CROSS_PACKAGE_IMPORT =
  /(['"])(?:\.\.\/)+(core|renderer-shared|runtime|renderer-web|renderer-react|renderer-vue|renderer-flutter)\/src\/index\.ts\1/g;

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else yield path;
  }
}

function stage(name) {
  const pkgDir = join(ROOT, 'packages', name);
  const stageDir = join(STAGE_ROOT, name);
  const srcDir = join(pkgDir, 'src');
  const outDir = join(pkgDir, 'dist');

  rmSync(stageDir, { recursive: true, force: true });
  mkdirSync(stageDir, { recursive: true });
  cpSync(srcDir, join(stageDir, 'src'), { recursive: true });
  cpSync(join(ROOT, 'types', 'node-runtime.d.ts'), join(stageDir, 'node-runtime.d.ts'));

  for (const file of walk(join(stageDir, 'src'))) {
    if (!file.endsWith('.ts')) continue;
    const before = readFileSync(file, 'utf8');
    const after = before.replace(
      CROSS_PACKAGE_IMPORT,
      (_match, quote, dep) => `${quote}${PACKAGE_NAMES[dep]}${quote}`,
    );
    if (after !== before) writeFileSync(file, after, 'utf8');
  }

  rmSync(outDir, { recursive: true, force: true });

  const tsconfig = {
    extends: '../../tsconfig.base.json',
    compilerOptions: {
      composite: false,
      incremental: false,
      declaration: true,
      rootDir: 'src',
      outDir: relative(stageDir, outDir).split(sep).join('/'),
    },
    include: ['src/**/*.ts', 'node-runtime.d.ts'],
  };
  writeFileSync(join(stageDir, 'tsconfig.json'), `${JSON.stringify(tsconfig, null, 2)}\n`);

  return { stageDir, outDir };
}

function assertDistImports(name, outDir) {
  let files = 0;
  for (const file of walk(outDir)) {
    if (!file.endsWith('.js') && !file.endsWith('.d.ts')) continue;
    files++;
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/(?:from\s*|import\s*\(\s*|import\s+)(['"])([^'"]+)\1/g)) {
      const specifier = match[2];
      if (specifier.includes('/src/index.') || specifier.includes('/src/')) {
        throw new Error(`${name}: dist still imports source paths: ${specifier} in ${file}`);
      }
    }
  }
  return files;
}

for (const name of PACKAGES) {
  const { stageDir, outDir } = stage(name);
  const result = spawnSync(process.execPath, [TSC, '-p', join(stageDir, 'tsconfig.json')], {
    cwd: ROOT,
    stdio: 'inherit',
  });

  if (result.error) throw result.error;
  if (result.status !== 0) {
    process.exitCode = result.status ?? 1;
    throw new Error(`tsc failed for ${name}`);
  }
  if (!statSync(outDir).isDirectory()) {
    throw new Error(`${name}: dist was not produced at ${outDir}`);
  }

  const files = assertDistImports(name, outDir);
  console.log(`✅ ${PACKAGE_NAMES[name]} → packages/${name}/dist (${files} files)`);
}

rmSync(STAGE_ROOT, { recursive: true, force: true });
