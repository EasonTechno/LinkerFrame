#!/usr/bin/env node
// Post-build step for dist:
// 1. declaration emit keeps relative `.ts` specifiers; rewrite them to `.js`;
// 2. cross-package imports such as `../../core/src/index.js` are meaningless inside
//    a packed tarball (only `dist/` ships), so rewrite them to npm package names;
// 3. fail loudly if any source path or `.ts` import survives.
// Intra-package relative imports (`./emit.js`) are left untouched.

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGES_DIR = join(HERE, '..', 'packages');

const PACKAGE_NAMES = {
  core: '@linkerframe/core',
  'renderer-shared': '@linkerframe/renderer-shared',
  'renderer-web': '@linkerframe/renderer-web',
  'renderer-react': '@linkerframe/renderer-react',
  'renderer-vue': '@linkerframe/renderer-vue',
  'renderer-flutter': '@linkerframe/renderer-flutter',
  cli: 'linkerframe',
};

const CROSS_PACKAGE_IMPORT =
  /(['"])(?:\.\.\/)+(core|renderer-shared|renderer-web|renderer-react|renderer-vue|renderer-flutter|cli)\/src\/index\.js\1/g;

const RELATIVE_TS_IMPORT = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.[^'"]+)\.tsx?\2/g;

const IMPORT_SPECIFIER = /(?:from\s*|import\s*\(\s*|import\s+)(['"])([^'"]+)\1/g;

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else yield path;
  }
}

let rewritten = 0;
for (const entry of readdirSync(PACKAGES_DIR, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;

  const distDir = join(PACKAGES_DIR, entry.name, 'dist');
  try {
    if (!statSync(distDir).isDirectory()) continue;
  } catch {
    continue;
  }

  for (const file of walk(distDir)) {
    if (!file.endsWith('.js') && !file.endsWith('.d.ts')) continue;

    const before = readFileSync(file, 'utf8');
    const after = before
      .replace(
        RELATIVE_TS_IMPORT,
        (_match, prefix, quote, target) => `${prefix}${quote}${target}.js${quote}`,
      )
      .replace(
        CROSS_PACKAGE_IMPORT,
        (_match, quote, pkg) => `${quote}${PACKAGE_NAMES[pkg]}${quote}`,
      );

    for (const match of after.matchAll(IMPORT_SPECIFIER)) {
      const specifier = match[2];
      if (specifier.startsWith('.') && specifier.endsWith('.ts')) {
        throw new Error(`${file}: relative .ts import survived: ${specifier}`);
      }
      if (specifier.includes('/src/')) {
        throw new Error(`${file}: source path survived in dist: ${specifier}`);
      }
    }

    if (after === before) continue;
    writeFileSync(file, after, 'utf8');
    rewritten++;
  }
}

console.log(`✅ rewrote cross-package imports in ${rewritten} dist file(s)`);
