// Dart 代码生成的基础工具：字符串、值、颜色、阴影、尺寸。
//
// 所有字面量都从 IR / ThemeTokens 推导，生成器本身不硬编码任何视觉值。

import type { Action } from '../../core/src/index.ts';

/** Dart 双引号字符串字面量；`$` 必须转义，否则会被 Dart 当成插值 */
export function dartString(value: string): string {
  return JSON.stringify(value).replace(/\$/g, '\\$');
}

/** 把 IR 里的 JSON 值转成 Dart 字面量（payload / native props 用） */
export function dartValue(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  switch (typeof value) {
    case 'string':
      return dartString(value);
    case 'number':
      return Number.isFinite(value) ? String(value) : '0';
    case 'boolean':
      return value ? 'true' : 'false';
    case 'object': {
      if (Array.isArray(value)) {
        if (value.length === 0) return 'const <Object?>[]';
        return `<Object?>[${value.map((item) => dartValue(item)).join(', ')}]`;
      }
      const entries = Object.entries(value as Record<string, unknown>);
      if (entries.length === 0) return 'const <String, Object?>{}';
      return `<String, Object?>{${entries
        .map(([key, item]) => `${dartString(key)}: ${dartValue(item)}`)
        .join(', ')}}`;
    }
    default:
      return 'null';
  }
}

/** 语义 Action → 生成的 Dart 构造表达式 */
export function actionExpr(action: Action): string {
  const payload =
    action.payload && Object.keys(action.payload).length > 0
      ? `, ${dartValue(action.payload)}`
      : '';
  return `LinkerAction(${dartString(action.type)}, ${dartString(action.target)}${payload})`;
}

export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
  argb: number;
}

/** 解析 #RGB / #RRGGBB / #RRGGBBAA / rgb() / rgba()，失败返回 undefined */
export function parseColor(input: string): Rgba | undefined {
  const value = input.trim();
  const hex = value.match(/^#([0-9a-fA-F]{3,8})$/);
  if (hex) {
    let body = hex[1];
    if (body.length === 3) body = body.replace(/./g, (char) => `${char}${char}`);
    if (body.length === 6) body += 'FF';
    if (body.length !== 8) return undefined;
    const r = Number.parseInt(body.slice(0, 2), 16);
    const g = Number.parseInt(body.slice(2, 4), 16);
    const b = Number.parseInt(body.slice(4, 6), 16);
    const a = Number.parseInt(body.slice(6, 8), 16);
    return { r, g, b, a: a / 255, argb: ((a << 24) | (r << 16) | (g << 8) | b) >>> 0 };
  }
  const fn = value.match(/^rgba?\(([^)]+)\)$/);
  if (fn) {
    const parts = fn[1].split(',').map((part) => part.trim());
    if (parts.length < 3) return undefined;
    const [r, g, b] = parts.slice(0, 3).map((part) => Number.parseFloat(part));
    const a = parts.length >= 4 ? Number.parseFloat(parts[3]) : 1;
    if ([r, g, b, a].some((n) => !Number.isFinite(n))) return undefined;
    const alpha = Math.round(Math.max(0, Math.min(1, a)) * 255);
    return {
      r: Math.round(r),
      g: Math.round(g),
      b: Math.round(b),
      a: Math.max(0, Math.min(1, a)),
      argb: ((alpha << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)) >>> 0,
    };
  }
  return undefined;
}

/** 颜色令牌 → `const Color(0xAARRGGBB)` */
export function dartColor(input: string): string {
  const rgba = parseColor(input);
  if (!rgba) return 'const Color(0xFF000000)';
  return `const Color(0x${rgba.argb.toString(16).toUpperCase().padStart(8, '0')})`;
}

/** `rgba()` → `const Color.fromRGBO(r, g, b, a)` */
export function dartRgba(input: string, fallbackAlpha = 1): string {
  const rgba = parseColor(input);
  if (!rgba) return `const Color.fromRGBO(0, 0, 0, ${fallbackAlpha})`;
  return `const Color.fromRGBO(${rgba.r}, ${rgba.g}, ${rgba.b}, ${rgba.a})`;
}

/** 从 CSS 字体栈取第一个族名；Flutter 无法使用整段 CSS 栈 */
export function firstFontFamily(stack: string): string {
  const first = stack.split(',')[0]?.trim() ?? '';
  return first.replace(/^['"]|['"]$/g, '') || 'sans-serif';
}

export interface ParsedShadow {
  offsetX: number;
  offsetY: number;
  blurRadius: number;
  spreadRadius: number;
  color: string;
}

/** 解析 `0 18px 40px -18px rgba(...)`；解析失败时给一个中性阴影 */
export function parseShadow(css: string): ParsedShadow {
  const colorMatch = css.match(/rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}/);
  const color = colorMatch ? dartRgba(colorMatch[0], 0.2) : 'const Color.fromRGBO(0, 0, 0, 0.2)';
  // 无单位的 0 也要算作一个长度（CSS 阴影的 x/y/blur/spread 顺序）。
  const lengths =
    css
      .replace(colorMatch?.[0] ?? '', ' ')
      .trim()
      .split(/\s+/)
      .map((item) => Number.parseFloat(item))
      .filter((item) => Number.isFinite(item)) ?? [];
  return {
    offsetX: lengths[0] ?? 0,
    offsetY: lengths[1] ?? 8,
    blurRadius: Math.max(0, lengths[2] ?? 24),
    spreadRadius: lengths[3] ?? 0,
    color,
  };
}

/** `8px` / `999px` → Dart double */
export function px(value: string, fallback = 0): number {
  const match = value.match(/-?\d+(?:\.\d+)?/);
  return match ? Number.parseFloat(match[0]) : fallback;
}

/** IR 的 width / height / aspect → Dart double 表达式（不支持的值返回 undefined） */
export function dartSize(value: number | string | undefined): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value === 'number') return `${value}`;
  if (value.trim() === '100%') return 'double.infinity';
  const match = value.match(/^(-?\d+(?:\.\d+)?)(px)?$/);
  return match ? match[1] : undefined;
}

/** `16/7` / `1.78` / `16:9` → Dart double 表达式 */
export function dartAspect(value: number | string | undefined): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value === 'number') return `${value}`;
  const ratio = value.match(/^(\d+(?:\.\d+)?)\s*[/:]\s*(\d+(?:\.\d+)?)$/);
  if (ratio) {
    const numerator = Number.parseFloat(ratio[1]);
    const denominator = Number.parseFloat(ratio[2]);
    if (denominator !== 0) return `${numerator} / ${denominator}`;
  }
  const plain = Number.parseFloat(value);
  return Number.isFinite(plain) ? String(plain) : undefined;
}
