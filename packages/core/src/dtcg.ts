// LinkerFrame · DTCG 令牌互操作
//
// 遵循 W3C Design Tokens Community Group 结构：token 是 { $value, $type? }，
// 组可以嵌套，$description / $extensions 为保留元数据。LinkerFrame 额外约定：
//   $extensions["com.linkerframe.theme"] = { name?, extends? }
// 用来在纯 DTCG 文档里携带主题名与 extends 链。
//
// alias 采用整值引用 "{color.brand.500}"，解析时递归并检测循环；
// 最终映射到固定的 ThemeTokens 字段，额外 token（如色阶）只参与 alias 解析。

import { type Diagnostic, DiagnosticCodes, DiagnosticError, diagnostic } from './diagnostics.ts';
import { type ThemeTokens, themes } from './tokens.ts';

/** DTCG token 的最小形状（组与元数据不在此类型内） */
export interface DTCGToken {
  $value: unknown;
  $type?: string;
  $description?: string;
}

/** DTCG 文档：组可任意嵌套，保留键以 $ 开头 */
export type DTCGDocument = Record<string, unknown>;

export interface ImportDTCGOptions {
  /** 覆盖文档内的主题名 */
  name?: string;
  /** 继承 base：可传内置主题名或完整 ThemeTokens；缺省读 $extensions 的 extends */
  base?: ThemeTokens | string;
}

const THEME_META_KEY = 'com.linkerframe.theme';
const ALIAS = /^\{\s*([^{}]+?)\s*\}$/;

const COLOR_KEYS = [
  'bg',
  'surface',
  'surfaceAlt',
  'border',
  'text',
  'textMuted',
  'brand',
  'accent',
  'success',
  'warn',
  'danger',
  'onBrand',
] as const;
const RADIUS_KEYS = ['sm', 'md', 'lg', 'pill'] as const;
const FONT_KEYS = ['display', 'body', 'mono'] as const;

/** DTCG 相关错误：保留 code / path，便于调用方按码处理 */
export class DTCGError extends DiagnosticError {
  constructor(issue: Diagnostic) {
    super(`[${issue.code}] ${issue.path}: ${issue.message}`, [issue]);
    this.name = 'DTCGError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseDocument(input: DTCGDocument | string): DTCGDocument {
  let value: unknown = input;
  if (typeof input === 'string') {
    try {
      value = JSON.parse(input);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new DTCGError(
        diagnostic(
          DiagnosticCodes.DTCG_DOCUMENT_INVALID,
          'error',
          '$',
          `DTCG 文档不是合法 JSON：${message}`,
        ),
      );
    }
  }
  if (!isRecord(value)) {
    throw new DTCGError(
      diagnostic(DiagnosticCodes.DTCG_DOCUMENT_INVALID, 'error', '$', 'DTCG 文档必须是 JSON 对象'),
    );
  }
  return value;
}

function themeMeta(document: DTCGDocument): { name?: string; extends?: string } {
  const extensions = document.$extensions;
  if (!isRecord(extensions)) return {};
  const meta = extensions[THEME_META_KEY];
  if (!isRecord(meta)) return {};
  return {
    name: typeof meta.name === 'string' ? meta.name : undefined,
    extends: typeof meta.extends === 'string' ? meta.extends : undefined,
  };
}

/** 把嵌套组拍平成 path → token；path 用 "." 连接，例如 color.brand.500 */
function flattenTokens(
  node: Record<string, unknown>,
  path: string[],
  out: Map<string, DTCGToken>,
): void {
  if (Object.hasOwn(node, '$value')) {
    out.set(path.join('.'), node as unknown as DTCGToken);
    return;
  }
  for (const [key, value] of Object.entries(node)) {
    if (key.startsWith('$') || !isRecord(value)) continue;
    flattenTokens(value, [...path, key], out);
  }
}

function resolveAlias(
  path: string,
  tokens: Map<string, DTCGToken>,
  stack: string[],
  cache: Map<string, unknown>,
): unknown {
  if (cache.has(path)) return cache.get(path);

  const token = tokens.get(path);
  if (!token) {
    throw new DTCGError(
      diagnostic(
        DiagnosticCodes.DTCG_ALIAS_UNKNOWN,
        'error',
        path,
        `alias 指向不存在的 token "{${path}}"`,
      ),
    );
  }

  const cycleAt = stack.indexOf(path);
  if (cycleAt !== -1) {
    const chain = [...stack.slice(cycleAt), path].join(' -> ');
    throw new DTCGError(
      diagnostic(DiagnosticCodes.DTCG_ALIAS_CYCLE, 'error', path, `alias 循环：${chain}`),
    );
  }

  const raw = token.$value;
  if (typeof raw === 'string') {
    const match = ALIAS.exec(raw);
    if (match) {
      const resolved = resolveAlias(match[1], tokens, [...stack, path], cache);
      cache.set(path, resolved);
      return resolved;
    }
  }

  cache.set(path, raw);
  return raw;
}

function resolveBase(base: ThemeTokens | string | undefined): ThemeTokens | undefined {
  if (!base) return undefined;
  if (typeof base !== 'string') return base;
  const theme = themes[base];
  if (!theme) {
    throw new DTCGError(
      diagnostic(
        DiagnosticCodes.DTCG_BASE_UNKNOWN,
        'error',
        'extends',
        `extends 指向未知主题 "${base}"（内置主题：${Object.keys(themes).join(' | ')}）`,
      ),
    );
  }
  return theme;
}

function dimensionString(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  // DTCG dimension 也允许 { value: 8, unit: "px" }
  if (isRecord(value) && typeof value.value === 'number' && typeof value.unit === 'string') {
    return `${value.value}${value.unit}`;
  }
  return undefined;
}

function readString(
  tokens: Map<string, DTCGToken>,
  cache: Map<string, unknown>,
  path: string,
  fallback: string | undefined,
): string {
  const value = tokens.has(path) ? resolveAlias(path, tokens, [], cache) : fallback;
  if (value === undefined) {
    throw new DTCGError(
      diagnostic(DiagnosticCodes.DTCG_TOKEN_MISSING, 'error', path, `缺少必需令牌 "${path}"`),
    );
  }
  const text = dimensionString(value);
  if (text === undefined) {
    throw new DTCGError(
      diagnostic(
        DiagnosticCodes.DTCG_TOKEN_INVALID,
        'error',
        path,
        `令牌必须是字符串（或 { value, unit }），收到 ${JSON.stringify(value)}`,
      ),
    );
  }
  return text;
}

function readNumber(
  tokens: Map<string, DTCGToken>,
  cache: Map<string, unknown>,
  path: string,
  fallback: number | undefined,
): number {
  const value = tokens.has(path) ? resolveAlias(path, tokens, [], cache) : fallback;
  if (value === undefined) {
    throw new DTCGError(
      diagnostic(DiagnosticCodes.DTCG_TOKEN_MISSING, 'error', path, `缺少必需令牌 "${path}"`),
    );
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new DTCGError(
      diagnostic(
        DiagnosticCodes.DTCG_TOKEN_INVALID,
        'error',
        path,
        `令牌必须是有限数字，收到 ${JSON.stringify(value)}`,
      ),
    );
  }
  return value;
}

/**
 * 把一份 DTCG 文档导入为 ThemeTokens。
 * - 文档可只包含增量覆盖；缺失字段从 base（显式参数或 $extensions.extends）继承。
 * - 没有任何 base 时，所有 ThemeTokens 必需令牌都必须存在，否则报 LF5004。
 * - alias 支持任意深链，循环报 LF5001，未知目标报 LF5002。
 */
export function importDTCG(
  input: DTCGDocument | string,
  options: ImportDTCGOptions = {},
): ThemeTokens {
  const document = parseDocument(input);
  const meta = themeMeta(document);
  const tokens = new Map<string, DTCGToken>();
  flattenTokens(document, [], tokens);

  const base = resolveBase(options.base ?? meta.extends);
  const cache = new Map<string, unknown>();

  const color = {} as ThemeTokens['color'];
  for (const key of COLOR_KEYS) {
    color[key] = readString(tokens, cache, `color.${key}`, base?.color[key]);
  }

  const radius = {} as ThemeTokens['radius'];
  for (const key of RADIUS_KEYS) {
    radius[key] = readString(tokens, cache, `radius.${key}`, base?.radius[key]);
  }

  const font = {} as ThemeTokens['font'];
  for (const key of FONT_KEYS) {
    font[key] = readString(tokens, cache, `font.${key}`, base?.font[key]);
  }

  return {
    name: options.name ?? meta.name ?? base?.name ?? 'imported',
    color,
    radius,
    space: { unit: readNumber(tokens, cache, 'space.unit', base?.space.unit) },
    font,
    shadow: { card: readString(tokens, cache, 'shadow.card', base?.shadow.card) },
  };
}

/**
 * 导出为 DTCG 文档。主题名写入 $extensions，保证 importDTCG(exportDTCG(t))
 * 往返等价（包含 name）；字段值原样输出，不做格式归一化。
 */
export function exportDTCG(theme: ThemeTokens): DTCGDocument {
  const color: DTCGDocument = { $type: 'color' };
  for (const key of COLOR_KEYS) color[key] = { $value: theme.color[key] };

  const radius: DTCGDocument = { $type: 'dimension' };
  for (const key of RADIUS_KEYS) radius[key] = { $value: theme.radius[key] };

  const font: DTCGDocument = { $type: 'fontFamily' };
  for (const key of FONT_KEYS) font[key] = { $value: theme.font[key] };

  return {
    $description: `LinkerFrame theme "${theme.name}"`,
    $extensions: { [THEME_META_KEY]: { name: theme.name } },
    color,
    radius,
    space: { unit: { $value: theme.space.unit, $type: 'number' } },
    font,
    shadow: { card: { $value: theme.shadow.card, $type: 'shadow' } },
  };
}

/** 便捷封装：以 base 为底，应用一份 DTCG 覆盖文档 */
export function extendTheme(
  base: ThemeTokens | string,
  overrides: DTCGDocument | string,
): ThemeTokens {
  return importDTCG(overrides, { base });
}
