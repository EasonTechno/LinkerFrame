// 页面文件加载器：把一个模块导出解析成 PageDefinition。
// 支持的导出形式（按优先级）：
//   1. export default { route, root, ... }        —— 直接导出页面描述
//   2. export default function () { ... }         —— 导出零参函数，返回页面描述
//   3. export function page() / export const page —— 具名导出
//   4. 任意一个"调用后返回页面描述"的零参导函数
// 页面逻辑用什么写都行，只要最终产出一棵 UINode 树。

import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { PageDefinition } from '../../core/src/index.ts';

function isPageDefinition(value: unknown): value is PageDefinition {
  if (!value || typeof value !== 'object') return false;
  const v = value as { root?: unknown };
  return typeof v.root === 'object' && v.root !== null;
}

async function resolveExport(value: unknown): Promise<PageDefinition | undefined> {
  if (isPageDefinition(value)) return value;
  if (typeof value === 'function' && value.length === 0) {
    try {
      const result = await (value as () => unknown)();
      if (isPageDefinition(result)) return result;
    } catch {
      // 不是"页面工厂"，忽略即可
    }
  }
  return undefined;
}

export async function loadPageDefinition(file: string): Promise<PageDefinition> {
  const abs = resolve(file);
  let mod: Record<string, unknown>;
  try {
    mod = (await import(pathToFileURL(abs).href)) as Record<string, unknown>;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`无法加载页面文件：${abs}\n${message}`);
  }

  for (const candidate of [mod.default, mod.page]) {
    const page = await resolveExport(candidate);
    if (page) return page;
  }
  for (const candidate of Object.values(mod)) {
    const page = await resolveExport(candidate);
    if (page) return page;
  }

  throw new Error(
    `页面文件没有导出可用的 PageDefinition：${abs}\n` +
      '请导出 default / page（对象或返回对象的零参函数），例如 export function page() { return { route, root } }',
  );
}
