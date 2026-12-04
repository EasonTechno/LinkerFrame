// LinkerFrame · 对比度检查
//
// 以 WCAG 2.x 相对亮度公式计算前景/背景对比度，并把不足项转成 warning 级
// Diagnostic（LF4001）。它只提示、不阻塞编译：主题仍可正常产出 IR 与渲染。

import { type Diagnostic, DiagnosticCodes, diagnostic } from './diagnostics.ts';
import type { ThemeTokens } from './tokens.ts';

export type ContrastLevel = 'AA' | 'AAA';

export interface ContrastOptions {
  /** WCAG 级别：AA 要求 4.5:1，AAA 要求 7:1 */
  level?: ContrastLevel;
}

const THRESHOLDS: Record<ContrastLevel, number> = { AA: 4.5, AAA: 7 };

type RGB = [number, number, number];

function parseHex(color: string): RGB {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(color.trim());
  if (!match) {
    throw new Error(`contrastRatio(): 无法解析颜色 "${color}"，请使用 #RGB / #RRGGBB 十六进制`);
  }
  let hex = match[1];
  if (hex.length === 3) {
    hex = hex
      .split('')
      .map((c) => c + c)
      .join('');
  }
  return [
    Number.parseInt(hex.slice(0, 2), 16),
    Number.parseInt(hex.slice(2, 4), 16),
    Number.parseInt(hex.slice(4, 6), 16),
  ];
}

/** sRGB 分量 → 线性光（WCAG 2.x 定义） */
function linear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** 相对亮度：0（黑）… 1（白） */
function luminance([r, g, b]: RGB): number {
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** 两色对比度，返回 1…21；黑白为 21 */
export function contrastRatio(foreground: string, background: string): number {
  const a = luminance(parseHex(foreground));
  const b = luminance(parseHex(background));
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

/** 需要检查的语义组合：所有正文/次要文字与它们实际落座的背景 */
const PAIRS = [
  ['text', 'bg'],
  ['text', 'surface'],
  ['textMuted', 'bg'],
  ['textMuted', 'surface'],
  ['onBrand', 'brand'],
] as const;

/**
 * 检查主题里关键的前景/背景组合。
 * 返回不足项的 Diagnostic 列表（severity = warning），空数组表示全部达标。
 */
export function checkContrast(theme: ThemeTokens, options: ContrastOptions = {}): Diagnostic[] {
  const level = options.level ?? 'AA';
  const threshold = THRESHOLDS[level];
  const diagnostics: Diagnostic[] = [];

  for (const [foreground, background] of PAIRS) {
    const fg = theme.color[foreground];
    const bg = theme.color[background];
    const ratio = contrastRatio(fg, bg);
    if (ratio + Number.EPSILON < threshold) {
      diagnostics.push(
        diagnostic(
          DiagnosticCodes.CONTRAST_INSUFFICIENT,
          'warning',
          `theme.color.${foreground}`,
          `语义令牌 ${foreground} on ${background} 的对比度为 ${ratio.toFixed(2)}:1，低于 ${level} 要求的 ${threshold}:1（${fg} on ${bg}）`,
        ),
      );
    }
  }

  return diagnostics;
}
