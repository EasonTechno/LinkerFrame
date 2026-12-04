// LinkerFrame · Token Engine —— 设计令牌是一等公民
// 令牌（颜色/圆角/间距/字体）由后端掌控，与渲染器解耦；
// 换后端、换渲染器，令牌语义不变，视觉不漂移。

import type { Tone } from './spec.ts';

export interface ThemeTokens {
  name: string;
  color: {
    bg: string;
    surface: string;
    surfaceAlt: string;
    border: string;
    text: string;
    textMuted: string;
    brand: string;
    accent: string;
    success: string;
    warn: string;
    danger: string;
    onBrand: string;
  };
  radius: { sm: string; md: string; lg: string; pill: string };
  space: { unit: number };
  font: { display: string; body: string; mono: string };
  shadow: { card: string };
}

const baseFont = {
  display: "Inter, 'SF Pro Display', system-ui, sans-serif",
  body: 'Inter, system-ui, -apple-system, sans-serif',
  mono: "'JetBrains Mono', ui-monospace, Menlo, monospace",
};

export const themes: Record<string, ThemeTokens> = {
  brand: {
    name: 'brand',
    color: {
      bg: '#0B1020',
      surface: '#141A32',
      surfaceAlt: '#1B2140',
      border: '#2A3157',
      text: '#F5F7FF',
      textMuted: '#9AA4C7',
      brand: '#7C6CF6',
      accent: '#22D3EE',
      success: '#34D399',
      warn: '#FBBF24',
      danger: '#FB7185',
      onBrand: '#FFFFFF',
    },
    radius: { sm: '8px', md: '14px', lg: '22px', pill: '999px' },
    space: { unit: 4 },
    font: baseFont,
    shadow: { card: '0 18px 40px -18px rgba(124,108,246,0.45)' },
  },
  light: {
    name: 'light',
    color: {
      bg: '#F7F8FC',
      surface: '#FFFFFF',
      surfaceAlt: '#EEF1FA',
      border: '#E3E7F3',
      text: '#111634',
      textMuted: '#5B647F',
      brand: '#4F46E5',
      accent: '#0EA5E9',
      success: '#12A66B',
      warn: '#D97706',
      danger: '#E11D48',
      onBrand: '#FFFFFF',
    },
    radius: { sm: '8px', md: '14px', lg: '22px', pill: '999px' },
    space: { unit: 4 },
    font: baseFont,
    shadow: { card: '0 16px 36px -20px rgba(31,41,55,0.35)' },
  },
  dark: {
    name: 'dark',
    color: {
      bg: '#0A0E1A',
      surface: '#151A2D',
      surfaceAlt: '#1D2440',
      border: '#2C3350',
      text: '#F1F4FF',
      textMuted: '#94A0C4',
      brand: '#818CF8',
      accent: '#22D3EE',
      success: '#34D399',
      warn: '#FBBF24',
      danger: '#FB7185',
      onBrand: '#0A0E1A',
    },
    radius: { sm: '8px', md: '14px', lg: '22px', pill: '999px' },
    space: { unit: 4 },
    font: baseFont,
    shadow: { card: '0 18px 40px -18px rgba(0,0,0,0.6)' },
  },
  neon: {
    name: 'neon',
    color: {
      bg: '#05060F',
      surface: '#0B0F22',
      surfaceAlt: '#11162E',
      border: '#22D3EE',
      text: '#EAFBFF',
      textMuted: '#7DD3FC',
      brand: '#22D3EE',
      accent: '#A855F7',
      success: '#4ADE80',
      warn: '#FACC15',
      danger: '#F472B6',
      onBrand: '#04121A',
    },
    radius: { sm: '8px', md: '14px', lg: '22px', pill: '999px' },
    space: { unit: 4 },
    font: baseFont,
    shadow: { card: '0 0 0 1px rgba(34,211,238,0.25), 0 18px 50px -16px rgba(168,85,247,0.45)' },
  },
};

export function getTheme(name = 'brand'): ThemeTokens {
  return themes[name] ?? themes.brand;
}

/** 语义色调 → 具体颜色（渲染器永远只认语义，不碰硬编码色值） */
export function toneColor(t: ThemeTokens, tone: Tone = 'brand'): string {
  switch (tone) {
    case 'accent':
      return t.color.accent;
    case 'success':
      return t.color.success;
    case 'warn':
      return t.color.warn;
    case 'danger':
      return t.color.danger;
    case 'neutral':
      return t.color.textMuted;
    case 'brand':
    default:
      return t.color.brand;
  }
}

/** 把"间距倍数"换算成像素 */
export function sp(t: ThemeTokens, mult = 1): string {
  return `${t.space.unit * mult}px`;
}
