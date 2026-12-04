// LinkerFrame · Web Renderer —— IR + 设计令牌 → HTML
// 这是"渲染器"的一个实现：只认 IR 与语义令牌，不碰业务。
// React / Vue 适配层可直接包裹此输出，或复用同一套节点映射逻辑。

import type { CompiledPage, UINode, ThemeTokens } from '../../core/src/index.ts';
import { toneColor, sp } from '../../core/src/index.ts';

function esc(s: unknown): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function textStyle(t: ThemeTokens, variant = 'body'): string {
  const base = `font-family:${t.font.body};color:${t.color.text};margin:0;`;
  switch (variant) {
    case 'display':
      return `${base}font-family:${t.font.display};font-size:30px;font-weight:800;letter-spacing:-0.5px;`;
    case 'heading':
      return `${base}font-family:${t.font.display};font-size:19px;font-weight:800;`;
    case 'caption':
      return `${base}font-size:12px;font-weight:600;color:${t.color.textMuted};text-transform:uppercase;letter-spacing:0.08em;`;
    default:
      return `${base}font-size:14px;font-weight:500;line-height:1.55;color:${t.color.textMuted};`;
  }
}

function buttonStyle(t: ThemeTokens, intent: 'primary' | 'secondary' | 'ghost'): string {
  const base = `display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:12px 20px;border-radius:${t.radius.pill};font-family:${t.font.body};font-size:14px;font-weight:700;cursor:pointer;border:1px solid transparent;`;
  if (intent === 'primary') return `${base}background:${t.color.brand};color:${t.color.onBrand};`;
  if (intent === 'secondary')
    return `${base}background:${t.color.surfaceAlt};color:${t.color.text};border-color:${t.color.border};`;
  return `${base}background:transparent;color:${t.color.brand};`;
}

function trendArrow(trend?: 'up' | 'down' | 'flat'): string {
  if (trend === 'up') return '▲';
  if (trend === 'down') return '▼';
  return '•';
}

/** 把单个 IR 节点渲染成 HTML 字符串 */
export function renderNode(node: UINode, t: ThemeTokens): string {
  switch (node.kind) {
    case 'screen': {
      const children = node.children.map((c) => renderNode(c, t)).join('');
      return `<div style="display:flex;flex-direction:column;gap:${sp(t, 4)};background:${t.color.bg};color:${t.color.text};padding:${sp(t, 5)};min-height:100%;box-sizing:border-box;">${children}</div>`;
    }
    case 'header': {
      const avatar = node.avatar
        ? `<div style="width:44px;height:44px;border-radius:${t.radius.pill};background:linear-gradient(135deg,${t.color.brand},${t.color.accent});flex:0 0 auto;"></div>`
        : '';
      const sub = node.subtitle
        ? `<div style="${textStyle(t, 'caption')}margin-top:4px;">${esc(node.subtitle)}</div>`
        : '';
      return `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
        <div><div style="${textStyle(t, 'heading')}">${esc(node.title)}</div>${sub}</div>${avatar}
      </div>`;
    }
    case 'text':
      return `<div style="${textStyle(t, node.variant)}">${esc(node.text)}</div>`;
    case 'statGrid': {
      const cols = node.columns ?? node.items.length;
      const cards = node.items
        .map((it) => {
          const arrow = it.delta
            ? `<span style="color:${it.trend === 'down' ? t.color.danger : t.color.success};font-weight:700;">${trendArrow(it.trend)} ${esc(it.delta)}</span>`
            : '';
          return `<div style="background:${t.color.surface};border:1px solid ${t.color.border};border-radius:${t.radius.md};padding:${sp(t, 4)};box-shadow:${t.shadow.card};">
            <div style="${textStyle(t, 'caption')}">${esc(it.label)}</div>
            <div style="font-family:${t.font.display};font-size:26px;font-weight:800;margin-top:6px;color:${t.color.text};">${esc(it.value)}</div>
            <div style="font-size:12px;margin-top:4px;">${arrow}</div>
          </div>`;
        })
        .join('');
      return `<div style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:${sp(t, 3)};">${cards}</div>`;
    }
    case 'list': {
      const rows = node.items
        .map(
          (it) => `<div style="display:flex;align-items:center;gap:${sp(t, 3)};padding:${sp(t, 3)};border-radius:${t.radius.md};background:${t.color.surface};border:1px solid ${t.color.border};">
            <div style="width:10px;height:10px;border-radius:${t.radius.pill};background:${toneColor(t, it.tone)};flex:0 0 auto;"></div>
            <div style="flex:1;min-width:0;">
              <div style="font-family:${t.font.body};font-size:14px;font-weight:700;color:${t.color.text};">${esc(it.title)}</div>
              ${it.subtitle ? `<div style="font-size:12px;color:${t.color.textMuted};margin-top:2px;">${esc(it.subtitle)}</div>` : ''}
            </div>
            ${it.meta ? `<div style="font-size:13px;font-weight:700;color:${toneColor(t, it.tone)};">${esc(it.meta)}</div>` : ''}
          </div>`,
        )
        .join('');
      return `<div style="display:flex;flex-direction:column;gap:${sp(t, 2)};">${rows}</div>`;
    }
    case 'card': {
      const head = node.title
        ? `<div style="${textStyle(t, 'caption')}margin-bottom:${sp(t, 3)};">${esc(node.title)}</div>`
        : '';
      const kids = node.children.map((c) => renderNode(c, t)).join('');
      return `<div style="background:${t.color.surface};border:1px solid ${t.color.border};border-radius:${t.radius.lg};padding:${sp(t, 4)};box-shadow:${t.shadow.card};display:flex;flex-direction:column;gap:${sp(t, 2)};">${head}${kids}</div>`;
    }
    case 'row': {
      const justify = node.align === 'between' ? 'space-between' : node.align === 'center' ? 'center' : 'flex-start';
      const kids = node.children.map((c) => renderNode(c, t)).join('');
      return `<div style="display:flex;align-items:center;justify-content:${justify};gap:${sp(t, 3)};flex-wrap:wrap;">${kids}</div>`;
    }
    case 'button':
      return `<button style="${buttonStyle(t, node.intent ?? 'primary')}">${esc(node.label)}</button>`;
    case 'divider':
      return `<div style="height:1px;background:${t.color.border};margin:${sp(t, 2)} 0;"></div>`;
    case 'spacer':
      return `<div style="height:${sp(t, node.size ?? 2)};"></div>`;
    default: {
      const _exhaustive: never = node;
      return `<!-- unknown node: ${esc((_exhaustive as { kind?: string }).kind)} -->`;
    }
  }
}

/** 渲染整页 */
export function renderPage(page: CompiledPage): string {
  const body = renderNode(page.spec, page.theme);
  return `<div data-lf-route="${esc(page.route)}" data-lf-theme="${esc(page.theme.name)}" style="font-family:${page.theme.font.body};">${body}</div>`;
}

/** 渲染一个完整可打开的 HTML 文档（用于 demo / SSR 预览） */
export function renderDocument(page: CompiledPage, title = 'LinkerFrame'): string {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;background:${page.theme.color.bg};">${renderPage(page)}</body></html>`;
}
