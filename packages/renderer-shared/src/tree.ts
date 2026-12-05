// LinkerFrame · Renderer Shared —— IR → 渲染树（Renderer ABI 的公共部分）
//
// 三个渲染器（web / React / Vue）共享这里的一次遍历：
//   IR 节点  →  { tag, attrs, style, children, actions, meta }  纯数据渲染树
// 之后各渲染器只负责把渲染树序列化成自己的目标格式（HTML 字符串 / React 元素 / Vue VNode）。
//
// 这一层只消费 IR 与语义令牌：颜色一律经 toneColor()，间距一律经 sp()，
// 绝不出现硬编码色值；节点 id 原样透传到 data-lf-id。
//
// 事件协议：节点上的 `on: { press: Action }` 会同时产出
//   - data-lf-on-press='<Action JSON>'（静态 HTML 的委托绑定）；
//   - actions.press（React / Vue 转成真实 onClick / onChange handler）。
// 两者内容一致，所以三端 SSR 产物仍然逐字节相同。

import type {
  Action,
  BindableBoolean,
  BindableNumber,
  BindableValue,
  ButtonIntent,
  CompiledPage,
  EventName,
  FlexAlign,
  FlexJustify,
  LocalizedText,
  StackAlign,
  TextVariant,
  ThemeTokens,
  Tone,
  UINode,
} from '../../core/src/index.ts';
import { sp, toneColor } from '../../core/src/index.ts';
import type { RenderOptions } from './i18n.ts';
import { resolveText } from './i18n.ts';

export type StyleMap = Record<string, string>;
export type RChild = RElement | string;

/** 表单归属、状态绑定、native 节点等渲染器/运行时元信息（不参与 HTML 序列化） */
export interface ElementMeta {
  /** 所属 form 的 name */
  form?: string;
  /** 输入控件的字段 name */
  field?: string;
  /** { bind } 引用的状态路径 */
  bind?: string;
  /** native 逃生口的组件名 */
  native?: string;
  /** native 逃生口的 props */
  props?: Record<string, unknown>;
}

/** 与框架无关的渲染树元素 */
export interface RElement {
  tag: string;
  attrs: Record<string, string>;
  style: StyleMap;
  children: RChild[];
  /** 语义事件 → Action；React/Vue 据此生成真实 handler */
  actions?: Partial<Record<EventName, Action>>;
  /** 渲染器与运行时专用元信息 */
  meta?: ElementMeta;
}

/** buildElement 的上下文：渲染语言、表单归属、native 覆盖 */
interface BuildContext {
  page?: CompiledPage;
  locale?: string;
  /** 当前所在的 form name；输入控件据此登记表单归属 */
  form?: string;
  /** native 逃生口的自定义实现；返回 undefined 时使用占位 */
  native?: (name: string, props: Record<string, unknown>) => RElement | undefined;
}

const EVENT_NAMES: readonly EventName[] = ['press', 'change', 'submit', 'focus', 'blur'];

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

/** 把可能为 undefined / false 的 attrs 收敛成字符串表 */
function attrsOf(
  entries: Record<string, string | number | boolean | undefined>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(entries)) {
    if (value === undefined || value === false || value === null) continue;
    out[key] = String(value);
  }
  return out;
}

/** 从 { bind } / 字面量里取出状态路径 */
function bindPath(value: unknown): string | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const bind = (value as { bind?: unknown }).bind;
  return typeof bind === 'string' ? bind : undefined;
}

function literalOf(value: BindableValue | undefined): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'object') return undefined;
  return String(value);
}

function literalBool(value: BindableBoolean | undefined): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

function literalNumber(value: BindableNumber | undefined): number | undefined {
  return typeof value === 'number' ? value : undefined;
}

function toCssSize(value: number | string | undefined, fallback: string): string {
  if (value === undefined) return fallback;
  return typeof value === 'number' ? `${value}px` : value;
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

/** 语义色 → 12% 透明填充（用于 badge/chip/alert 的柔和底色） */
function toneTint(t: ThemeTokens, tone: Tone = 'brand'): string {
  const hex = toneColor(t, tone);
  return /^#[0-9a-fA-F]{6}$/.test(hex) ? `${hex}22` : t.color.surfaceAlt;
}

function flexAlign(align?: FlexAlign): string {
  switch (align) {
    case 'center':
      return 'center';
    case 'end':
      return 'flex-end';
    case 'stretch':
      return 'stretch';
    default:
      return 'flex-start';
  }
}

function flexJustify(justify?: FlexJustify): string {
  switch (justify) {
    case 'center':
      return 'center';
    case 'end':
      return 'flex-end';
    case 'between':
      return 'space-between';
    default:
      return 'flex-start';
  }
}

function stackAlign(align?: StackAlign): string {
  switch (align) {
    case 'center':
      return 'center';
    case 'end':
      return 'end';
    default:
      return 'start';
  }
}

/** 字形表：icon 是语义名，渲染器可整体替换成图标包 */
const ICON_GLYPHS: Record<string, string> = {
  check: '✓',
  close: '✕',
  'arrow-left': '‹',
  'arrow-right': '›',
  plus: '＋',
  search: '⌕',
  home: '⌂',
  user: '☺',
  settings: '⚙',
  bell: '🔔',
  star: '★',
  heart: '♥',
  download: '↓',
  upload: '↑',
  menu: '☰',
  more: '⋯',
  empty: '◌',
};

function glyph(name: string): string {
  return ICON_GLYPHS[name] ?? '◆';
}

/** 给元素挂一个语义事件：data 属性（静态绑定）+ actions（框架绑定） */
function attachAction(el: RElement, event: EventName, action: Action | undefined): RElement {
  if (!action) return el;
  el.attrs[`data-lf-on-${event}`] = JSON.stringify(action);
  el.actions = { ...(el.actions ?? {}), [event]: action };
  return el;
}

/** 统一收尾：稳定 id、节点事件、表单归属 */
function decorate(el: RElement, node: UINode, ctx: BuildContext): RElement {
  if (node.id) el.attrs = { 'data-lf-id': node.id, ...el.attrs };

  if (node.on) {
    for (const event of EVENT_NAMES) {
      const action = node.on[event];
      if (action) attachAction(el, event, action);
    }
  }

  if (ctx.form) {
    el.meta = { ...(el.meta ?? {}), form: ctx.form };
    const name = (node as { name?: unknown }).name;
    if (typeof name === 'string') el.meta.field = name;
  }
  return el;
}

function inputLabel(
  label: LocalizedText | undefined,
  t: ThemeTokens,
  ctx: BuildContext,
  forId?: string,
): RElement | null {
  if (label === undefined) return null;
  return element(
    'label',
    {
      'font-family': t.font.body,
      'font-size': '12px',
      'font-weight': '700',
      color: t.color.textMuted,
    },
    [localized(label, ctx)],
    forId ? { for: forId } : {},
  );
}

function formField(t: ThemeTokens, children: RChild[]): RElement {
  return element('div', { display: 'flex', 'flex-direction': 'column', gap: sp(t, 2) }, children);
}

/** 把单个 IR 节点转成渲染树元素（内部不做 id/事件收尾） */
function renderKind(node: UINode, t: ThemeTokens, ctx: BuildContext): RElement {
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
      );
    }
    case 'text':
      return element('div', textStyle(t, node.variant), [localized(node.text, ctx)]);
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
      );
    }
    case 'list': {
      const rows = node.items.map((it) => {
        const row = element(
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
            it.image
              ? element(
                  'img',
                  {
                    width: '36px',
                    height: '36px',
                    'border-radius': t.radius.sm,
                    'object-fit': 'cover',
                    flex: '0 0 auto',
                  },
                  [],
                  { src: it.image, alt: '' },
                )
              : element('div', {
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
            ...(it.badge
              ? [
                  element(
                    'span',
                    {
                      'font-size': '11px',
                      'font-weight': '700',
                      padding: '2px 8px',
                      'border-radius': t.radius.pill,
                      background: toneTint(t, it.tone ?? 'brand'),
                      color: toneColor(t, it.tone ?? 'brand'),
                    },
                    [localized(it.badge, ctx)],
                  ),
                ]
              : []),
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
        );
        return attachAction(row, 'press', it.action);
      });
      return element('div', { display: 'flex', 'flex-direction': 'column', gap: sp(t, 2) }, rows);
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
      );
    }
    case 'button':
      return element(
        'button',
        buttonStyle(t, node.intent),
        [localized(node.label, ctx)],
        attrsOf({ 'data-lf-action': node.action }),
      );
    case 'divider':
      return element('div', {
        height: '1px',
        background: t.color.border,
        margin: `${sp(t, 2)} 0`,
      });
    case 'spacer':
      return element('div', { height: sp(t, node.size ?? 2) });

    // ── 布局 ───────────────────────────────────────────────
    case 'column':
      return element(
        'div',
        {
          display: 'flex',
          'flex-direction': 'column',
          gap: sp(t, node.gap ?? 3),
          'align-items': flexAlign(node.align),
          'justify-content': flexJustify(node.justify),
        },
        node.children.map((c) => buildElement(c, t, ctx)),
      );
    case 'grid': {
      const cols = node.columns ?? 2;
      const kids = node.children.map((c) => {
        const el = buildElement(c, t, ctx);
        if (c.span && c.span > 1) el.style['grid-column'] = `span ${c.span}`;
        return el;
      });
      return element(
        'div',
        {
          display: 'grid',
          'grid-template-columns': `repeat(${cols},1fr)`,
          gap: sp(t, node.gap ?? 3),
        },
        kids,
      );
    }
    case 'stack': {
      const kids = node.children.map((c) => {
        const el = buildElement(c, t, ctx);
        el.style['grid-area'] = 'stack';
        el.style['align-self'] = stackAlign(node.align);
        return el;
      });
      return element(
        'div',
        {
          display: 'grid',
          'grid-template-areas': "'stack'",
          'grid-template-columns': '1fr',
          'grid-template-rows': '1fr',
        },
        kids,
      );
    }
    case 'scroll':
      return element(
        'div',
        {
          display: 'flex',
          'flex-direction': node.direction === 'horizontal' ? 'row' : 'column',
          gap: sp(t, node.gap ?? 3),
          overflow: node.direction === 'horizontal' ? 'x auto' : 'y auto',
          'max-height': '100%',
          'overscroll-behavior': 'contain',
        },
        node.children.map((c) => buildElement(c, t, ctx)),
      );
    case 'safeArea': {
      const edges = node.edges ?? ['top', 'bottom'];
      const pad = sp(t, 4);
      const has = (edge: string) => edges.includes(edge as (typeof edges)[number]);
      return element(
        'div',
        {
          display: 'flex',
          'flex-direction': 'column',
          gap: sp(t, node.gap ?? 3),
          'padding-top': has('top') ? pad : '0',
          'padding-right': has('right') ? pad : '0',
          'padding-bottom': has('bottom') ? pad : '0',
          'padding-left': has('left') ? pad : '0',
        },
        node.children.map((c) => buildElement(c, t, ctx)),
      );
    }
    case 'section': {
      const head: RChild[] = [];
      if (node.title !== undefined)
        head.push(element('div', textStyle(t, 'heading'), [localized(node.title, ctx)]));
      if (node.subtitle !== undefined)
        head.push(
          element('div', { ...textStyle(t, 'caption'), 'margin-top': '2px' }, [
            localized(node.subtitle, ctx),
          ]),
        );
      return element(
        'section',
        { display: 'flex', 'flex-direction': 'column', gap: sp(t, node.gap ?? 3) },
        [...head, ...node.children.map((c) => buildElement(c, t, ctx))],
      );
    }

    // ── 内容 ───────────────────────────────────────────────
    case 'image':
      return element(
        'img',
        {
          width: '100%',
          display: 'block',
          'border-radius': t.radius.md,
          'object-fit': node.fit ?? 'cover',
          ...(node.aspect !== undefined ? { 'aspect-ratio': String(node.aspect) } : {}),
        },
        [],
        attrsOf({ src: node.src, alt: localized(node.alt, ctx) || node.src }),
      );
    case 'icon': {
      const size = node.size ?? 18;
      return element(
        'span',
        {
          display: 'inline-flex',
          'align-items': 'center',
          'justify-content': 'center',
          width: `${size}px`,
          height: `${size}px`,
          'font-size': `${Math.round(size * 0.85)}px`,
          'line-height': '1',
          color: toneColor(t, node.tone),
        },
        [glyph(node.name)],
        attrsOf({ 'data-lf-icon': node.name, role: 'img', 'aria-label': node.name }),
      );
    }
    case 'badge':
      return element(
        'span',
        {
          display: 'inline-flex',
          'align-items': 'center',
          padding: '2px 8px',
          'border-radius': t.radius.pill,
          'font-family': t.font.body,
          'font-size': '11px',
          'font-weight': '700',
          background: toneTint(t, node.tone ?? 'brand'),
          color: toneColor(t, node.tone ?? 'brand'),
        },
        [localized(node.text, ctx)],
      );
    case 'avatar': {
      const size = node.size ?? 40;
      if (node.src) {
        return element(
          'img',
          {
            width: `${size}px`,
            height: `${size}px`,
            'border-radius': t.radius.pill,
            'object-fit': 'cover',
            flex: '0 0 auto',
          },
          [],
          attrsOf({ src: node.src, alt: localized(node.name, ctx) }),
        );
      }
      const name = localized(node.name, ctx);
      return element(
        'span',
        {
          display: 'inline-flex',
          'align-items': 'center',
          'justify-content': 'center',
          width: `${size}px`,
          height: `${size}px`,
          'border-radius': t.radius.pill,
          background: `linear-gradient(135deg,${t.color.brand},${t.color.accent})`,
          color: t.color.onBrand,
          'font-family': t.font.display,
          'font-size': `${Math.round(size * 0.4)}px`,
          'font-weight': '800',
          flex: '0 0 auto',
        },
        [name ? name.slice(0, 1).toUpperCase() : '?'],
      );
    }
    case 'chip':
      return element(
        'span',
        {
          display: 'inline-flex',
          'align-items': 'center',
          padding: '6px 12px',
          'border-radius': t.radius.pill,
          'font-family': t.font.body,
          'font-size': '12px',
          'font-weight': '700',
          background: node.selected ? toneColor(t, node.tone ?? 'brand') : t.color.surfaceAlt,
          color: node.selected ? t.color.onBrand : t.color.text,
          border: `1px solid ${node.selected ? 'transparent' : t.color.border}`,
        },
        [localized(node.label, ctx)],
        attrsOf({ 'data-lf-selected': node.selected === true }),
      );
    case 'tag':
      return element(
        'span',
        {
          display: 'inline-flex',
          'align-items': 'center',
          padding: '2px 8px',
          'border-radius': t.radius.sm,
          'font-family': t.font.body,
          'font-size': '11px',
          'font-weight': '600',
          color: toneColor(t, node.tone ?? 'neutral'),
          border: `1px solid ${toneColor(t, node.tone ?? 'neutral')}`,
        },
        [localized(node.label, ctx)],
      );

    // ── 表单 ───────────────────────────────────────────────
    case 'input': {
      const bind = bindPath(node.value);
      const value = literalOf(node.value);
      const id = node.id ? `lf-${node.id}` : undefined;
      const control = element(
        'input',
        {
          width: '100%',
          'box-sizing': 'border-box',
          padding: '10px 12px',
          'border-radius': t.radius.md,
          border: `1px solid ${t.color.border}`,
          background: t.color.surface,
          color: t.color.text,
          'font-family': t.font.body,
          'font-size': '14px',
        },
        [],
        attrsOf({
          id,
          type: node.type ?? 'text',
          name: node.name,
          placeholder: localized(node.placeholder, ctx),
          value,
          'data-lf-bind': bind,
        }),
      );
      const label = inputLabel(node.label, t, ctx, id);
      return formField(t, [...(label ? [label] : []), control]);
    }
    case 'textarea': {
      const bind = bindPath(node.value);
      const value = literalOf(node.value);
      const id = node.id ? `lf-${node.id}` : undefined;
      const control = element(
        'textarea',
        {
          width: '100%',
          'box-sizing': 'border-box',
          padding: '10px 12px',
          'border-radius': t.radius.md,
          border: `1px solid ${t.color.border}`,
          background: t.color.surface,
          color: t.color.text,
          'font-family': t.font.body,
          'font-size': '14px',
          resize: 'vertical',
        },
        value ? [value] : [],
        attrsOf({
          id,
          name: node.name,
          rows: node.rows,
          placeholder: localized(node.placeholder, ctx),
          'data-lf-bind': bind,
        }),
      );
      const label = inputLabel(node.label, t, ctx, id);
      return formField(t, [...(label ? [label] : []), control]);
    }
    case 'switch':
    case 'checkbox': {
      const bind = bindPath(node.checked);
      const checked = literalBool(node.checked);
      const box = element(
        'input',
        {
          width: '18px',
          height: '18px',
          flex: '0 0 auto',
          'accent-color': t.color.brand,
        },
        [],
        attrsOf({
          type: 'checkbox',
          name: node.name,
          checked: checked === true ? 'true' : undefined,
          'data-lf-bind': bind,
          ...(node.kind === 'switch' ? { role: 'switch' } : {}),
        }),
      );
      const label = node.label
        ? element(
            'span',
            { 'font-family': t.font.body, 'font-size': '14px', color: t.color.text },
            [localized(node.label, ctx)],
          )
        : null;
      return element(
        'label',
        { display: 'flex', 'align-items': 'center', gap: sp(t, 2), cursor: 'pointer' },
        [...(label ? [box, label] : [box])],
        attrsOf({ 'data-lf-kind': node.kind }),
      );
    }
    case 'radioGroup': {
      const bind = bindPath(node.value);
      const value = literalOf(node.value);
      const options = node.options.map((option) => {
        const input = element(
          'input',
          { width: '16px', height: '16px', 'accent-color': t.color.brand },
          [],
          attrsOf({
            type: 'radio',
            name: node.name,
            value: option.value,
            checked: value === option.value ? 'true' : undefined,
          }),
        );
        return element(
          'label',
          {
            display: 'flex',
            'align-items': 'center',
            gap: sp(t, 2),
            'font-family': t.font.body,
            'font-size': '14px',
            color: t.color.text,
            cursor: 'pointer',
          },
          [input, element('span', {}, [localized(option.label, ctx)])],
        );
      });
      return element(
        'div',
        { display: 'flex', 'flex-direction': 'column', gap: sp(t, 2) },
        options,
        attrsOf({ role: 'radiogroup', 'data-lf-bind': bind }),
      );
    }
    case 'select': {
      const bind = bindPath(node.value);
      const value = literalOf(node.value);
      const id = node.id ? `lf-${node.id}` : undefined;
      const options = node.options.map((option) =>
        element(
          'option',
          {},
          [localized(option.label, ctx)],
          attrsOf({ value: option.value, selected: value === option.value ? 'true' : undefined }),
        ),
      );
      const control = element(
        'select',
        {
          width: '100%',
          'box-sizing': 'border-box',
          padding: '10px 12px',
          'border-radius': t.radius.md,
          border: `1px solid ${t.color.border}`,
          background: t.color.surface,
          color: t.color.text,
          'font-family': t.font.body,
          'font-size': '14px',
        },
        options,
        attrsOf({ id, name: node.name, 'data-lf-bind': bind }),
      );
      const label = inputLabel(node.label, t, ctx, id);
      return formField(t, [...(label ? [label] : []), control]);
    }
    case 'slider': {
      const bind = bindPath(node.value);
      const value = literalNumber(node.value);
      return formField(t, [
        element(
          'input',
          { width: '100%', 'accent-color': t.color.brand },
          [],
          attrsOf({
            type: 'range',
            name: node.name,
            min: node.min ?? 0,
            max: node.max ?? 100,
            step: node.step,
            value,
            'data-lf-bind': bind,
          }),
        ),
      ]);
    }
    case 'form': {
      const inner: BuildContext = { ...ctx, form: node.name };
      const head = node.title
        ? element('div', textStyle(t, 'heading'), [localized(node.title, ctx)])
        : null;
      const submit = element(
        'button',
        buttonStyle(t, 'primary'),
        [localized(node.submitLabel ?? 'Submit', ctx)],
        { type: 'submit' },
      );
      const el = element(
        'form',
        { display: 'flex', 'flex-direction': 'column', gap: sp(t, 3) },
        [
          ...(head ? [head] : []),
          ...node.children.map((child) => buildElement(child, t, inner)),
          submit,
        ],
        attrsOf({ 'data-lf-form': node.name }),
      );
      el.meta = { ...(el.meta ?? {}), form: node.name };
      return el;
    }

    // ── 反馈 ───────────────────────────────────────────────
    case 'alert':
      return element(
        'div',
        {
          display: 'flex',
          'flex-direction': 'column',
          gap: sp(t, 1),
          padding: sp(t, 3),
          'border-left': `3px solid ${toneColor(t, node.tone ?? 'warn')}`,
          background: toneTint(t, node.tone ?? 'warn'),
          'border-radius': t.radius.sm,
        },
        [
          ...(node.title
            ? [
                element(
                  'div',
                  { ...textStyle(t, 'body'), color: t.color.text, 'font-weight': '700' },
                  [localized(node.title, ctx)],
                ),
              ]
            : []),
          element('div', { ...textStyle(t, 'body') }, [localized(node.message, ctx)]),
        ],
        attrsOf({ role: 'alert' }),
      );
    case 'toast':
      return element(
        'div',
        {
          position: 'fixed',
          left: '50%',
          bottom: '24px',
          transform: 'translateX(-50%)',
          padding: '10px 16px',
          'border-radius': t.radius.pill,
          background: t.color.surfaceAlt,
          color: t.color.text,
          border: `1px solid ${toneColor(t, node.tone ?? 'brand')}`,
          'font-family': t.font.body,
          'font-size': '13px',
          'font-weight': '600',
          'box-shadow': t.shadow.card,
          'z-index': '60',
        },
        [localized(node.message, ctx)],
        attrsOf({ role: 'status' }),
      );
    case 'modal':
    case 'sheet': {
      const open = node.open === true;
      return element(
        'div',
        {
          position: 'fixed',
          inset: '0',
          display: open ? 'flex' : 'none',
          'align-items': node.kind === 'sheet' ? 'flex-end' : 'center',
          'justify-content': 'center',
          background: 'rgba(0,0,0,0.45)',
          'z-index': '50',
        },
        [
          element(
            'div',
            {
              background: t.color.surface,
              color: t.color.text,
              'border-radius':
                node.kind === 'sheet' ? `${t.radius.lg} ${t.radius.lg} 0 0` : t.radius.lg,
              padding: sp(t, 5),
              width: node.kind === 'sheet' ? '100%' : '86%',
              'max-width': '480px',
              'box-sizing': 'border-box',
              display: 'flex',
              'flex-direction': 'column',
              gap: sp(t, 3),
              'box-shadow': t.shadow.card,
            },
            [
              ...(node.title
                ? [element('div', textStyle(t, 'heading'), [localized(node.title, ctx)])]
                : []),
              ...node.children.map((child) => buildElement(child, t, ctx)),
            ],
          ),
        ],
        attrsOf({ 'data-lf-overlay': node.kind, 'data-lf-open': open ? 'true' : 'false' }),
      );
    }
    case 'progress': {
      const max = node.max ?? 100;
      const value = node.value ?? 0;
      const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
      return element('div', { display: 'flex', 'flex-direction': 'column', gap: sp(t, 1) }, [
        ...(node.label
          ? [element('div', textStyle(t, 'caption'), [localized(node.label, ctx)])]
          : []),
        element(
          'div',
          {
            height: '8px',
            'border-radius': t.radius.pill,
            background: t.color.surfaceAlt,
            overflow: 'hidden',
          },
          [
            element('div', {
              width: `${pct}%`,
              height: '100%',
              background: toneColor(t, node.tone ?? 'brand'),
              'border-radius': t.radius.pill,
            }),
          ],
          attrsOf({ role: 'progressbar', 'aria-valuenow': value, 'aria-valuemax': max }),
        ),
      ]);
    }
    case 'skeleton':
      return element(
        'div',
        {
          width: toCssSize(node.width, '100%'),
          height: toCssSize(node.height, '16px'),
          'border-radius': node.rounded ? t.radius.pill : t.radius.sm,
          background: `linear-gradient(90deg,${t.color.surfaceAlt},${t.color.border},${t.color.surfaceAlt})`,
        },
        [],
        attrsOf({ 'data-lf-skeleton': 'true', 'aria-hidden': 'true' }),
      );
    case 'empty':
      return element(
        'div',
        {
          display: 'flex',
          'flex-direction': 'column',
          'align-items': 'center',
          gap: sp(t, 2),
          padding: sp(t, 6),
          'text-align': 'center',
        },
        [
          element('span', { 'font-size': '34px', 'line-height': '1', color: t.color.textMuted }, [
            glyph('empty'),
          ]),
          ...(node.title
            ? [element('div', textStyle(t, 'heading'), [localized(node.title, ctx)])]
            : []),
          ...(node.description
            ? [element('div', textStyle(t, 'body'), [localized(node.description, ctx)])]
            : []),
        ],
        attrsOf({ 'data-lf-empty': 'true' }),
      );

    // ── 导航 ───────────────────────────────────────────────
    case 'tabs': {
      const active = literalOf(node.value);
      const items = node.items.map((tab) => {
        const selected = active !== undefined && tab.value === active;
        const button = element(
          'button',
          {
            display: 'inline-flex',
            'align-items': 'center',
            gap: '6px',
            padding: '8px 14px',
            'border-radius': t.radius.pill,
            border: `1px solid ${selected ? 'transparent' : t.color.border}`,
            background: selected ? t.color.brand : t.color.surface,
            color: selected ? t.color.onBrand : t.color.textMuted,
            'font-family': t.font.body,
            'font-size': '13px',
            'font-weight': '700',
            cursor: 'pointer',
          },
          [tab.icon ? element('span', {}, [glyph(tab.icon)]) : '', localized(tab.label, ctx)],
          attrsOf({ type: 'button', 'data-lf-tab': tab.value }),
        );
        return attachAction(button, 'press', tab.action);
      });
      return element(
        'div',
        { display: 'flex', gap: sp(t, 2), 'flex-wrap': 'wrap' },
        items,
        attrsOf({ role: 'tablist', 'data-lf-bind': bindPath(node.active) }),
      );
    }
    case 'navBar': {
      const back = element(
        'button',
        {
          display: 'inline-flex',
          'align-items': 'center',
          'justify-content': 'center',
          width: '32px',
          height: '32px',
          'border-radius': t.radius.pill,
          background: t.color.surfaceAlt,
          color: t.color.text,
          border: 'none',
          cursor: 'pointer',
          'font-size': '20px',
        },
        [glyph('arrow-left')],
        { type: 'button', 'aria-label': 'Back' },
      );
      attachAction(back, 'press', node.back);
      return element(
        'div',
        { display: 'flex', 'align-items': 'center', gap: sp(t, 3), padding: `${sp(t, 2)} 0` },
        [
          back,
          element('div', { flex: '1', 'min-width': '0' }, [
            element('div', textStyle(t, 'heading'), [localized(node.title, ctx)]),
            ...(node.subtitle
              ? [
                  element('div', { ...textStyle(t, 'caption'), 'margin-top': '2px' }, [
                    localized(node.subtitle, ctx),
                  ]),
                ]
              : []),
          ]),
        ],
      );
    }
    case 'listItem':
      return element(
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
            width: '8px',
            height: '8px',
            'border-radius': t.radius.pill,
            background: toneColor(t, node.tone),
            flex: '0 0 auto',
          }),
          element('div', { flex: '1', 'min-width': '0' }, [
            element('div', { ...textStyle(t, 'body'), color: t.color.text, 'font-weight': '700' }, [
              localized(node.title, ctx),
            ]),
            ...(node.subtitle
              ? [
                  element('div', { ...textStyle(t, 'caption'), 'margin-top': '2px' }, [
                    localized(node.subtitle, ctx),
                  ]),
                ]
              : []),
          ]),
          ...(node.meta
            ? [
                element(
                  'div',
                  { 'font-size': '13px', 'font-weight': '700', color: toneColor(t, node.tone) },
                  [localized(node.meta, ctx)],
                ),
              ]
            : []),
        ],
        attrsOf({ 'data-lf-list-item': 'true' }),
      );
    case 'breadcrumb': {
      const items: RChild[] = [];
      node.items.forEach((item, i) => {
        if (i > 0)
          items.push(element('span', { color: t.color.textMuted, margin: '0 6px' }, ['/']));
        const link = element(
          'span',
          {
            'font-family': t.font.body,
            'font-size': '13px',
            'font-weight': '600',
            color: i === node.items.length - 1 ? t.color.text : t.color.brand,
            cursor: item.action ? 'pointer' : 'default',
          },
          [localized(item.label, ctx)],
        );
        attachAction(link, 'press', item.action);
        items.push(link);
      });
      return element(
        'nav',
        { display: 'flex', 'align-items': 'center', 'flex-wrap': 'wrap' },
        items,
      );
    }
    case 'pagination': {
      const prev = element(
        'button',
        { ...buttonStyle(t, 'secondary'), padding: '6px 12px' },
        [glyph('arrow-left')],
        { type: 'button', 'aria-label': 'Previous page' },
      );
      attachAction(prev, 'press', node.prev);
      const next = element(
        'button',
        { ...buttonStyle(t, 'secondary'), padding: '6px 12px' },
        [glyph('arrow-right')],
        { type: 'button', 'aria-label': 'Next page' },
      );
      attachAction(next, 'press', node.next);
      return element(
        'div',
        { display: 'flex', 'align-items': 'center', 'justify-content': 'center', gap: sp(t, 3) },
        [
          prev,
          element(
            'span',
            { 'font-family': t.font.body, 'font-size': '13px', color: t.color.textMuted },
            [`${node.page} / ${node.pageCount}`],
          ),
          next,
        ],
        attrsOf({ 'data-lf-pagination': 'true' }),
      );
    }

    // ── 数据 ───────────────────────────────────────────────
    case 'table': {
      const align = (value?: 'start' | 'center' | 'end') => value ?? 'start';
      const head = element(
        'tr',
        {},
        node.columns.map((column) =>
          element(
            'th',
            {
              'text-align': align(column.align),
              padding: '8px 10px',
              'font-family': t.font.body,
              'font-size': '12px',
              'font-weight': '700',
              color: t.color.textMuted,
              'border-bottom': `1px solid ${t.color.border}`,
            },
            [localized(column.title, ctx)],
          ),
        ),
      );
      const body = node.rows.map((row) =>
        element(
          'tr',
          {},
          node.columns.map((column) =>
            element(
              'td',
              {
                'text-align': align(column.align),
                padding: '8px 10px',
                'font-family': t.font.body,
                'font-size': '13px',
                color: t.color.text,
                'border-bottom': `1px solid ${t.color.border}`,
              },
              [localized(row[column.key], ctx)],
            ),
          ),
        ),
      );
      return element(
        'table',
        { width: '100%', 'border-collapse': 'collapse' },
        [element('thead', {}, [head]), element('tbody', {}, body)],
        attrsOf({ 'data-lf-table': 'true' }),
      );
    }
    case 'chart': {
      const caption = node.title
        ? element('figcaption', textStyle(t, 'caption'), [localized(node.title, ctx)])
        : null;
      const points = node.data.map((point) =>
        element(
          'li',
          {
            display: 'flex',
            'justify-content': 'space-between',
            gap: sp(t, 3),
            padding: `${sp(t, 1)} 0`,
            'border-bottom': `1px solid ${t.color.border}`,
          },
          [
            element(
              'span',
              { 'font-family': t.font.body, 'font-size': '13px', color: t.color.textMuted },
              [point.label],
            ),
            element(
              'span',
              {
                'font-family': t.font.body,
                'font-size': '13px',
                'font-weight': '700',
                color: t.color.text,
              },
              [String(point.value)],
            ),
          ],
        ),
      );
      return element(
        'figure',
        { margin: '0', display: 'flex', 'flex-direction': 'column', gap: sp(t, 2) },
        [
          ...(caption ? [caption] : []),
          element('ul', { 'list-style': 'none', margin: '0', padding: '0' }, points),
        ],
        attrsOf({ 'data-lf-chart': node.chart }),
      );
    }
    case 'virtualList': {
      const template = buildElement(node.itemTemplate, t, ctx);
      return element(
        'div',
        { display: 'flex', 'flex-direction': 'column', gap: sp(t, 2) },
        [template],
        attrsOf({
          'data-lf-virtual-list': 'true',
          'data-lf-count': node.items.length,
          'data-lf-limit': node.limit,
          'data-lf-estimate': node.estimate,
        }),
      );
    }

    // ── 逃生口 ─────────────────────────────────────────────
    case 'native': {
      const props = node.props ?? {};
      if (ctx.native) {
        const custom = ctx.native(node.name, props);
        if (custom) return custom;
      }
      return {
        ...element(
          'div',
          {
            padding: sp(t, 4),
            border: `1px dashed ${t.color.warn}`,
            'border-radius': t.radius.md,
            color: t.color.textMuted,
            'font-family': t.font.mono,
            'font-size': '12px',
            'text-align': 'center',
          },
          [`native: ${node.name}`],
          attrsOf({ 'data-lf-native': node.name, 'data-lf-props': JSON.stringify(props) }),
        ),
        meta: { native: node.name, props },
      };
    }

    default: {
      const _exhaustive: never = node;
      throw new Error(`buildElement(): 未知节点类型 ${(_exhaustive as { kind?: string }).kind}`);
    }
  }
}

/** 把单个 IR 节点转成渲染树元素（附带 id、事件、表单归属） */
export function buildElement(node: UINode, t: ThemeTokens, ctx: BuildContext = {}): RElement {
  return decorate(renderKind(node, t, ctx), node, ctx);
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

/** 深度优先收集 native 节点名（Web 渲染器用于警告占位） */
export function collectNativeNames(root: RElement): string[] {
  const names: string[] = [];
  const walk = (el: RElement) => {
    if (el.meta?.native) names.push(el.meta.native);
    for (const child of el.children) {
      if (typeof child !== 'string') walk(child);
    }
  };
  walk(root);
  return names;
}
