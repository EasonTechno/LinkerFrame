// LinkerFrame · Renderer Shared · i18n resolution
//
// 语言只在「渲染时」决定：IR 里始终是 key + messages 表，绝不烧死成某一种语言。
// 解析顺序：请求 locale → defaultLocale；两者都没有该 key 时显式报错。
// 这里不提供「缺 key 就输出空字符串」的静默降级——那会让线上空白难以定位。

import type { CompiledPage, LocalizedText } from '../../core/src/index.ts';

/** 渲染选项：三个渲染器共用 */
export interface RenderOptions {
  /** 目标语言标签，例如 'en' / 'zh-CN'；缺省为 ir.i18n.defaultLocale，再无 i18n 时为 'en' */
  locale?: string;
}

/** 页面默认语言：有 i18n 用其 defaultLocale，没有 i18n 时回退 en */
export function defaultLocaleOf(page: CompiledPage): string {
  return page.i18n?.defaultLocale ?? 'en';
}

/** 页面可用的 locale 列表（无 i18n 时视为只有 en） */
export function availableLocales(page: CompiledPage): string[] {
  return page.i18n ? Object.keys(page.i18n.locales) : ['en'];
}

/** 解析实际生效的 locale：显式传入优先，否则用页面默认值 */
export function resolveLocale(page: CompiledPage, locale?: string): string {
  return locale ?? defaultLocaleOf(page);
}

/**
 * 解析一段文本。
 * - 普通字符串原样返回（保持向后兼容）；
 * - { t: 'key' } 按 locale → defaultLocale 回退；
 * - 两边都找不到 key 时抛错，错误信息包含 key 与 locale，绝不返回空字符串。
 */
export function resolveText(
  value: LocalizedText | undefined,
  page: CompiledPage,
  locale?: string,
): string {
  if (value === undefined) return '';
  if (typeof value === 'string') return value;

  const key = value.t;
  if (!page.i18n) {
    throw new Error(
      `resolveText(): 文本引用了 i18n key "${key}"，但 IR 未提供 i18n 表（irVersion=${page.irVersion}）`,
    );
  }

  const i18n = page.i18n;
  const requested = locale ?? i18n.defaultLocale;
  const chain =
    requested === i18n.defaultLocale ? [requested] : [requested, i18n.defaultLocale];

  for (const loc of chain) {
    const messages = i18n.locales[loc];
    if (messages && Object.prototype.hasOwnProperty.call(messages, key)) {
      return messages[key];
    }
  }

  throw new Error(
    `resolveText(): locale "${requested}" 缺少 i18n key "${key}"（已回退到 defaultLocale "${i18n.defaultLocale}"）`,
  );
}
