// i18n → Dart 资源 Map。
//
// IR 只保存 key + messages 表；Flutter 端把整张表生成成 const Map，
// 运行时由 `lfText(locale, key)` 解析（请求 locale → defaultLocale 回退），
// 与 Web / React / Vue 的解析规则保持一致。

import type { CompiledPage } from '../../core/src/index.ts';
import { dartString } from './dart.ts';

function sortedEntries(record: Record<string, string>): [string, string][] {
  return Object.entries(record).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

export function emitI18n(page: CompiledPage): string {
  const defaultLocale = page.i18n?.defaultLocale ?? 'en';
  const locales = page.i18n?.locales ?? {};

  const localeBlocks = Object.keys(locales)
    .sort()
    .map((locale) => {
      const entries = sortedEntries(locales[locale] ?? {});
      const body =
        entries.length === 0
          ? '    // （空）'
          : entries
              .map(([key, value]) => `    ${dartString(key)}: ${dartString(value)},`)
              .join('\n');
      return `  ${dartString(locale)}: <String, String>{\n${body}\n  },`;
    })
    .join('\n');

  return `// 由 linkerframe render --to flutter 生成，请勿手改。
// IR 的 key + messages 表 → 运行时资源 Map；语言在渲染时选择，不烧死进代码。

const String kLinkerDefaultLocale = ${dartString(defaultLocale)};

const Map<String, Map<String, String>> kLinkerMessages =
    <String, Map<String, String>>{
${localeBlocks}
};

/// 解析顺序：请求 locale → defaultLocale；都缺失时返回 key 本身，便于定位漏翻译。
String lfText(String locale, String key) {
  final Map<String, String>? direct = kLinkerMessages[locale];
  if (direct != null && direct.containsKey(key)) {
    return direct[key]!;
  }
  final Map<String, String>? fallback = kLinkerMessages[kLinkerDefaultLocale];
  if (fallback != null && fallback.containsKey(key)) {
    return fallback[key]!;
  }
  return key;
}
`;
}
