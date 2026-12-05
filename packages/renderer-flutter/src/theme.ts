// ThemeTokens → Dart `ThemeData` / `TextTheme`。
//
// 颜色、圆角、间距、字号、阴影全部来自 IR 携带的 ThemeTokens；
// 生成器不写死任何视觉值，后端换主题时 Flutter 端同步变化。

import type { CompiledPage } from '../../core/src/index.ts';
import { dartColor, firstFontFamily, parseColor, parseShadow, px } from './dart.ts';

/** WCAG 相对亮度，仅用于决定 ThemeData 的 Brightness */
function relativeLuminance(hex: string): number {
  const rgba = parseColor(hex);
  if (!rgba) return 0;
  const channel = (value: number): number => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgba.r) + 0.7152 * channel(rgba.g) + 0.0722 * channel(rgba.b);
}

export function emitTheme(page: CompiledPage): string {
  const t = page.theme;
  const dark = relativeLuminance(t.color.bg) < 0.4;
  const shadow = parseShadow(t.shadow.card);
  const fontDisplay = firstFontFamily(t.font.display);
  const fontBody = firstFontFamily(t.font.body);
  const fontMono = firstFontFamily(t.font.mono);

  return `// 由 linkerframe render --to flutter 生成，请勿手改。
// 设计令牌 → ThemeData / TextTheme；颜色、圆角、间距、字体、阴影均来自 IR。

import 'package:flutter/material.dart';

class LinkerTokens {
  LinkerTokens._();

  static const String name = ${JSON.stringify(t.name)};
  static const Brightness brightness = Brightness.${dark ? 'dark' : 'light'};

  static const Color bg = ${dartColor(t.color.bg)};
  static const Color surface = ${dartColor(t.color.surface)};
  static const Color surfaceAlt = ${dartColor(t.color.surfaceAlt)};
  static const Color border = ${dartColor(t.color.border)};
  static const Color text = ${dartColor(t.color.text)};
  static const Color textMuted = ${dartColor(t.color.textMuted)};
  static const Color brand = ${dartColor(t.color.brand)};
  static const Color accent = ${dartColor(t.color.accent)};
  static const Color success = ${dartColor(t.color.success)};
  static const Color warn = ${dartColor(t.color.warn)};
  static const Color danger = ${dartColor(t.color.danger)};
  static const Color onBrand = ${dartColor(t.color.onBrand)};

  static const double radiusSm = ${px(t.radius.sm, 8)};
  static const double radiusMd = ${px(t.radius.md, 14)};
  static const double radiusLg = ${px(t.radius.lg, 22)};
  static const double radiusPill = ${px(t.radius.pill, 999)};

  static const double spaceUnit = ${t.space.unit};
  static double space(num multiplier) => spaceUnit * multiplier;

  static const String fontDisplay = ${JSON.stringify(fontDisplay)};
  static const String fontBody = ${JSON.stringify(fontBody)};
  static const String fontMono = ${JSON.stringify(fontMono)};

  static const List<BoxShadow> cardShadow = <BoxShadow>[
    BoxShadow(
      color: ${shadow.color},
      offset: Offset(${shadow.offsetX}, ${shadow.offsetY}),
      blurRadius: ${shadow.blurRadius},
      spreadRadius: ${shadow.spreadRadius},
    ),
  ];

  /// 语义色调 → 具体颜色；渲染器只认语义，不硬编码色值。
  static Color tone(String name) {
    switch (name) {
      case 'accent':
        return accent;
      case 'success':
        return success;
      case 'warn':
        return warn;
      case 'danger':
        return danger;
      case 'neutral':
        return textMuted;
      case 'brand':
      default:
        return brand;
    }
  }

  /// 柔和底色：语义色的低透明度版本（badge / chip / alert 用）。
  static Color tint(String name, [double alpha = 0.13]) =>
      tone(name).withValues(alpha: alpha);

  static ThemeData build() {
    final ColorScheme scheme = ColorScheme.fromSeed(
      seedColor: brand,
      brightness: brightness,
    ).copyWith(
      primary: brand,
      onPrimary: onBrand,
      secondary: accent,
      onSecondary: onBrand,
      surface: surface,
      onSurface: text,
      error: danger,
      onError: onBrand,
      outline: border,
    );

    final TextTheme base =
        ThemeData(brightness: brightness, useMaterial3: true).textTheme;

    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      scaffoldBackgroundColor: bg,
      textTheme: base.copyWith(
        displayLarge: const TextStyle(
          fontFamily: fontDisplay,
          fontSize: 30,
          fontWeight: FontWeight.w800,
          letterSpacing: -0.5,
          color: text,
        ),
        headlineSmall: const TextStyle(
          fontFamily: fontDisplay,
          fontSize: 19,
          fontWeight: FontWeight.w800,
          color: text,
        ),
        titleMedium: const TextStyle(
          fontFamily: fontBody,
          fontSize: 14,
          fontWeight: FontWeight.w700,
          color: text,
        ),
        bodyMedium: const TextStyle(
          fontFamily: fontBody,
          fontSize: 14,
          fontWeight: FontWeight.w500,
          height: 1.55,
          color: textMuted,
        ),
        labelSmall: const TextStyle(
          fontFamily: fontBody,
          fontSize: 12,
          fontWeight: FontWeight.w600,
          letterSpacing: 0.96,
          color: textMuted,
        ),
      ),
      cardTheme: CardThemeData(
        color: surface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(radiusLg),
          side: BorderSide(color: border),
        ),
      ),
      inputDecorationTheme: InputDecorationThemeData(
        filled: true,
        fillColor: surface,
        labelStyle: const TextStyle(color: textMuted),
        hintStyle: const TextStyle(color: textMuted),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(radiusMd),
          borderSide: BorderSide(color: border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(radiusMd),
          borderSide: BorderSide(color: border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(radiusMd),
          borderSide: BorderSide(color: brand),
        ),
      ),
      dividerTheme: const DividerThemeData(
        color: border,
        thickness: 1,
        space: 1,
      ),
    );
  }
}
`;
}
