// LinkerFrame · Renderer Shared —— IR → 渲染树（Renderer ABI 的公共部分）
//
// 三个渲染器（web / React / Vue）共享这里的一次遍历：
//   IR 节点  →  { tag, attrs, style, children }  纯数据渲染树
// 之后各渲染器只负责把渲染树序列化成自己的目标格式（HTML 字符串 / React 元素 / Vue VNode）。
//
// 这一层只消费 IR 与语义令牌：颜色一律经 toneColor()，间距一律经 sp()，
// 绝不出现硬编码色值；节点 id 原样透传到 data-lf-id。

import type {
  ButtonIntent,
  CompiledPage,
  LocalizedText,
  TextVariant,
  ThemeTokens,
  UINode,
} from '../../core/src/index.ts';
import { sp, toneColor } from '../../core/src/index.ts';
import type { RenderOptions } from './i18n.ts';
import { resolveText } from './i18n.ts';

export type StyleMap = Record<string, string>;
export type RChild = RElement | string;

/** 与框架无关的渲染树元素 */
export interface RElement {
  tag: string;
  attrs: Record<string, string>;
  style: StyleMap;
  children: RChild[];
}

/** buildElement 的 i18n 上下文：只有拿到 CompiledPage 才能解析 { t: key } */
interface BuildContext {
  page?: CompiledPage;
  locale?: string;
}

/** 解析文本字段：普通字符串原样返回，{ t: key } 在渲染时按 locale 解析 */
function localized(value: LocalizedText | undefined, ctx: BuildContext): string {
  if (value === undefined) return '';
  if (typeof value === 'string') return value;
  if (!ctx.page) {
    throw new Error(
      `buildElement(): 文本引用 "${value.t}" 需要同时传入 CompiledPage 才能解析 locale`,
    );
  }
  return resolveText(value, ctx.page, ctx.locale);
}

function element(
  tag: string,
  style: StyleMap = {},
  children: RChild[] = [],
  attrs: Record<string, string> = {},
): RElement {
  return { tag, attrs, style, children };
}

function textStyle(t: ThemeTokens, variant: TextVariant = 'body'): StyleMap {
  const base: StyleMap = {
    'font-family': t.font.body,
    color: t.color.text,
    margin: '0',
  };
  switch (variant) {
    case 'display':
      return {
        ...base,
        'font-family': t.font.display,
        'font-size': '30px',
        'font-weight': '800',
        'letter-spacing': '-0.5px',
      };
    case 'heading':
      return {
        ...base,
        'font-family': t.font.display,
        'font-size': '19px',
        'font-weight': '800',
      };
    case 'caption':
      return {
        ...base,
        'font-size': '12px',
        'font-weight': '600',
        color: t.color.textMuted,
        'text-transform': 'uppercase',
        'letter-spacing': '0.08em',
      };
    default:
      return {
        ...base,
        'font-size': '14px',
        'font-weight': '500',
        'line-height': '1.55',
        color: t.color.textMuted,
      };
  }
}

function buttonStyle(t: ThemeTokens, intent: ButtonIntent = 'primary'): StyleMap {
  const base: StyleMap = {
    display: 'inline-flex',
    'align-items': 'center',
    'justify-content': 'center',
    gap: '8px',
    padding: '12px 20px',
    'border-radius': t.radius.pill,
    'font-family': t.font.body,
    'font-size': '14px',
    'font-weight': '700',
    cursor: 'pointer',
    border: '1px solid transparent',
  };
  if (intent === 'primary') {
    return { ...base, background: t.color.brand, color: t.color.onBrand };
  }
  if (intent === 'secondary') {
    return {
      ...base,
      background: t.color.surfaceAlt,
      color: t.color.text,
      'border-color': t.color.border,
    };
  }
  return { ...base, background: 'transparent', color: t.color.brand };
}

function trendArrow(trend?: 'up' | 'down' | 'flat'): string {
  if (trend === 'up') return '▲';
  if (trend === 'down') return '▼';
  return '•';
}

function withId(node: UINode, attrs: Record<string, string> = {}): Record<string, string> {
  return node.id ? { ...attrs, 'data-lf-id': node.id } : attrs;
}

/** 把单个 IR 节点转成渲染树元素 */
export function buildElement(
  node: UINode,
  t: ThemeTokens,
  ctx: BuildContext = {},
): RElement {
  switch (node.kind) {
    case 'screen': {
      return element(
        'div',
        {
          display: 'flex',
          'flex-direction': 'column',
          gap: sp(t, 4),
          background: t.color.bg,
          color: t.color.text,
          padding: sp(t, 5),
          'min-height': '100%',
          'box-sizing': 'border-box',
        },
        node.children.map((c) => buildElement(c, t, ctx)),
        withId(node),
      );
    }
    case 'header': {
      const title = element('div', textStyle(t, 'heading'), [localized(node.title, ctx)]);
      const left = element('div', {}, [
        title,
        ...(node.subtitle
          ? [
              element('div', { ...textStyle(t, 'caption'), 'margin-top': '4px' }, [
                localized(node.subtitle, ctx),
              ]),
            ]
          : []),
      ]);
      const children: RChild[] = [left];
      if (node.avatar) {
        children.push(
          element('div', {
            width: '44px',
            height: '44px',
            'border-radius': t.radius.pill,
            background: `linear-gradient(135deg,${t.color.brand},${t.color.accent})`,
            flex: '0 0 auto',
          }),
        );
      }
      return element(
        'div',
        {
          display: 'flex',
          'align-items': 'center',
          'justify-content': 'space-between',
          gap: '12px',
        },
        children,
        withId(node),
      );
    }
    case 'text':
      return element('div', textStyle(t, node.variant), [localized(node.text, ctx)], withId(node));
    case 'statGrid': {
      const cols = node.columns ?? node.items.length;
      const cards = node.items.map((it) => {
        const arrow = it.delta
          ? element(
              'span',
              {
                color: it.trend === 'down' ? t.color.danger : t.color.success,
                'font-weight': '700',
              },
              [`${trendArrow(it.trend)} ${it.delta}`],
            )
          : '';
        return element(
          'div',
          {
            background: t.color.surface,
            border: `1px solid ${t.color.border}`,
            'border-radius': t.radius.md,
            padding: sp(t, 4),
            'box-shadow': t.shadow.card,
          },
          [
            element('div', textStyle(t, 'caption'), [localized(it.label, ctx)]),
            element(
              'div',
              {
                'font-family': t.font.display,
                'font-size': '26px',
                'font-weight': '800',
                'margin-top': '6px',
                color: t.color.text,
              },
              [it.value],
            ),
            element('div', { 'font-size': '12px', 'margin-top': '4px' }, [arrow]),
          ],
        );
      });
      return element(
        'div',
        { display: 'grid', 'grid-template-columns': `repeat(${cols},1fr)`, gap: sp(t, 3) },
        cards,
        withId(node),
      );
    }
    case 'list': {
      const rows = node.items.map((it) =>
        element(
          'div',
          {
            display: 'flex',
            'align-items': 'center',
            gap: sp(t, 3),
            padding: sp(t, 3),
            'border-radius': t.radius.md,
            background: t.color.surface,
            border: `1px solid ${t.color.border}`,
          },
          [
            element('div', {
              width: '10px',
              height: '10px',
              'border-radius': t.radius.pill,
              background: toneColor(t, it.tone),
              flex: '0 0 auto',
            }),
            element('div', { flex: '1', 'min-width': '0' }, [
              element(
                'div',
                {
                  'font-family': t.font.body,
                  'font-size': '14px',
                  'font-weight': '700',
                  color: t.color.text,
                },
                [localized(it.title, ctx)],
              ),
              ...(it.subtitle
                ? [
                    element(
                      'div',
                      { 'font-size': '12px', color: t.color.textMuted, 'margin-top': '2px' },
                      [localized(it.subtitle, ctx)],
                    ),
                  ]
                : []),
            ]),
            ...(it.meta
              ? [
                  element(
                    'div',
                    { 'font-size': '13px', 'font-weight': '700', color: toneColor(t, it.tone) },
                    [localized(it.meta, ctx)],
                  ),
                ]
              : []),
          ],
        ),
      );
      return element(
        'div',
        { display: 'flex', 'flex-direction': 'column', gap: sp(t, 2) },
        rows,
        withId(node),
      );
    }
    case 'card': {
      const head = node.title
        ? element('div', { ...textStyle(t, 'caption'), 'margin-bottom': sp(t, 3) }, [
            localized(node.title, ctx),
          ])
        : null;
      return element(
        'div',
        {
          background: t.color.surface,
          border: `1px solid ${t.color.border}`,
          'border-radius': t.radius.lg,
          padding: sp(t, 4),
          'box-shadow': t.shadow.card,
          display: 'flex',
          'flex-direction': 'column',
          gap: sp(t, 2),
        },
        [...(head ? [head] : []), ...node.children.map((c) => buildElement(c, t, ctx))],
        withId(node),
      );
    }
    case 'row': {
      const justify =
        node.align === 'between'
          ? 'space-between'
          : node.align === 'center'
            ? 'center'
            : 'flex-start';
      return element(
        'div',
        {
          display: 'flex',
          'align-items': 'center',
          'justify-content': justify,
          gap: sp(t, 3),
          'flex-wrap': 'wrap',
        },
        node.children.map((c) => buildElement(c, t, ctx)),
        withId(node),
      );
    }
    case 'button':
      return element(
        'button',
        buttonStyle(t, node.intent),
        [localized(node.label, ctx)],
        withId(node, { 'data-lf-action': node.action }),
      );
    case 'divider':
      return element(
        'div',
        { height: '1px', background: t.color.border, margin: `${sp(t, 2)} 0` },
        [],
        withId(node),
      );
    case 'spacer':
      return element('div', { height: sp(t, node.size ?? 2) }, [], withId(node));
    default: {
      // 穷尽检查：新增节点类型而漏写渲染时，这里会编译失败
      const _exhaustive: never = node;
      throw new Error(`buildElement(): 未知节点类型 ${(_exhaustive as { kind?: string }).kind}`);
    }
  }
}

/** 整页 → 渲染树根元素（包含 route / theme 元信息；options.locale 决定文案语言） */
export function buildPage(page: CompiledPage, options: RenderOptions = {}): RElement {
  return element(
    'div',
    { 'font-family': page.theme.font.body },
    [buildElement(page.spec, page.theme, { page, locale: options.locale })],
    {
      'data-lf-route': page.route,
      'data-lf-theme': page.theme.name,
    },
  );
}

/** 深度优先收集渲染树里的 data-lf-id（测试与调试用） */
export function collectIds(root: RElement): string[] {
  const ids: string[] = [];
  const walk = (el: RElement) => {
    const id = el.attrs['data-lf-id'];
    if (id) ids.push(id);
    for (const child of el.children) {
      if (typeof child !== 'string') walk(child);
    }
  };
  walk(root);
  return ids;
}

/** 深度优先统计元素节点数（测试与调试用） */
export function countElements(root: RElement): number {
  let n = 1;
  for (const child of root.children) {
    if (typeof child !== 'string') n += countElements(child);
  }
  return n;
}
