// 由 linkerframe render --to react 生成，请勿手改。
// 运行：node <本文件>   打印 SSR HTML。
// 真实 React 项目：把 NodeView 挂到根节点，或 `createNodeView(React.createElement)`。
import type { CompiledPage } from '../../../packages/core/src/index.ts';
import { createNodeView, renderToStaticMarkup } from '../../../packages/renderer-react/src/index.ts';

const snapshot = {
  "route": "dashboard",
  "theme": {
    "name": "brand",
    "color": {
      "bg": "#0B1020",
      "surface": "#141A32",
      "surfaceAlt": "#1B2140",
      "border": "#2A3157",
      "text": "#F5F7FF",
      "textMuted": "#9AA4C7",
      "brand": "#7C6CF6",
      "accent": "#22D3EE",
      "success": "#34D399",
      "warn": "#FBBF24",
      "danger": "#FB7185",
      "onBrand": "#FFFFFF"
    },
    "radius": {
      "sm": "8px",
      "md": "14px",
      "lg": "22px",
      "pill": "999px"
    },
    "space": {
      "unit": 4
    },
    "font": {
      "display": "Inter, 'SF Pro Display', system-ui, sans-serif",
      "body": "Inter, system-ui, -apple-system, sans-serif",
      "mono": "'JetBrains Mono', ui-monospace, Menlo, monospace"
    },
    "shadow": {
      "card": "0 18px 40px -18px rgba(124,108,246,0.45)"
    }
  },
  "spec": {
    "kind": "screen",
    "title": "运营总览",
    "children": [
      {
        "kind": "header",
        "title": "运营总览",
        "subtitle": "今天 · 实时数据",
        "avatar": true,
        "id": "dashboard.screen.1.header.1"
      },
      {
        "kind": "card",
        "title": "核心指标",
        "children": [
          {
            "kind": "statGrid",
            "columns": 3,
            "items": [
              {
                "label": "本月收入",
                "value": "¥128,430",
                "delta": "12.4%",
                "trend": "up"
              },
              {
                "label": "活跃用户",
                "value": "9,231",
                "delta": "3.1%",
                "trend": "up"
              },
              {
                "label": "转化率",
                "value": "4.8%",
                "delta": "0.6%",
                "trend": "down"
              }
            ],
            "id": "dashboard.screen.1.card.2.statGrid.1"
          }
        ],
        "id": "dashboard.screen.1.card.2"
      },
      {
        "kind": "card",
        "title": "重点渠道",
        "children": [
          {
            "kind": "list",
            "items": [
              {
                "title": "官网直达",
                "subtitle": "SEO 优化生效",
                "meta": "+18.2%",
                "tone": "success"
              },
              {
                "title": "应用商店",
                "subtitle": "新版本上线",
                "meta": "+9.4%",
                "tone": "success"
              },
              {
                "title": "社群裂变",
                "subtitle": "活动已结束",
                "meta": "-4.1%",
                "tone": "danger"
              }
            ],
            "id": "dashboard.screen.1.card.3.list.1"
          }
        ],
        "id": "dashboard.screen.1.card.3"
      },
      {
        "kind": "row",
        "align": "between",
        "children": [
          {
            "kind": "button",
            "label": "导出报表",
            "action": "export",
            "intent": "primary",
            "id": "dashboard.screen.1.row.4.button.1"
          },
          {
            "kind": "button",
            "label": "查看详情",
            "action": "details",
            "intent": "secondary",
            "id": "dashboard.screen.1.row.4.button.2"
          }
        ],
        "id": "dashboard.screen.1.row.4"
      },
      {
        "kind": "text",
        "text": "本页面由后端逻辑生成，前端零手写。",
        "variant": "caption",
        "id": "dashboard.screen.1.text.5"
      }
    ],
    "id": "dashboard.screen.1"
  },
  "nodeCount": 10
} as Omit<CompiledPage, 'createdAt'>;

export const page: CompiledPage = { ...snapshot, createdAt: new Date().toISOString() };

/** 真实 React 项目里传入 React.createElement 即可得到可挂载的组件 */
const NodeView = createNodeView();

export function App() {
  return NodeView({ page });
}

if (import.meta.main) {
  console.log(renderToStaticMarkup(page));
}
