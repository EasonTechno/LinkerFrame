// LinkerFrame · 后端页面逻辑示例
// 这里"只有后端"：拿数据 → 组装页面描述。没有一行 HTML / CSS / 组件。
// 同一份逻辑，无论用 TS / Go / Rust 写，产出的 IR 完全一致。

import type { PageDefinition, StatItem, ListItem } from '../../../packages/core/src/index.ts';

export interface DashboardData {
  revenue: number;
  users: number;
  conversion: number;
  channels: { name: string; trend: number; note: string }[];
}

// 模拟后端数据源
export const sampleData: DashboardData = {
  revenue: 128430,
  users: 9231,
  conversion: 4.8,
  channels: [
    { name: '官网直达', trend: 18.2, note: 'SEO 优化生效' },
    { name: '应用商店', trend: 9.4, note: '新版本上线' },
    { name: '社群裂变', trend: -4.1, note: '活动已结束' },
  ],
};

const fmtMoney = (n: number) => '¥' + n.toLocaleString('zh-CN');

function toStats(d: DashboardData): StatItem[] {
  return [
    { label: '本月收入', value: fmtMoney(d.revenue), delta: '12.4%', trend: 'up' },
    { label: '活跃用户', value: d.users.toLocaleString('zh-CN'), delta: '3.1%', trend: 'up' },
    { label: '转化率', value: d.conversion + '%', delta: '0.6%', trend: 'down' },
  ];
}

function toChannels(d: DashboardData): ListItem[] {
  return d.channels.map((c) => ({
    title: c.name,
    subtitle: c.note,
    meta: (c.trend >= 0 ? '+' : '') + c.trend + '%',
    tone: c.trend >= 0 ? 'success' : 'danger',
  }));
}

/** 后端页面逻辑：产出 PageDefinition（IR 树） */
export function dashboard(data: DashboardData = sampleData): PageDefinition {
  return {
    route: 'dashboard',
    theme: 'brand',
    data: { revenue: data.revenue, users: data.users },
    root: {
      kind: 'screen',
      title: '运营总览',
      children: [
        { kind: 'header', title: '运营总览', subtitle: '今天 · 实时数据', avatar: true },
        {
          kind: 'card',
          title: '核心指标',
          children: [{ kind: 'statGrid', columns: 3, items: toStats(data) }],
        },
        {
          kind: 'card',
          title: '重点渠道',
          children: [{ kind: 'list', items: toChannels(data) }],
        },
        {
          kind: 'row',
          align: 'between',
          children: [
            { kind: 'button', label: '导出报表', action: 'export', intent: 'primary' },
            { kind: 'button', label: '查看详情', action: 'details', intent: 'secondary' },
          ],
        },
        { kind: 'text', text: '本页面由后端逻辑生成，前端零手写。', variant: 'caption' },
      ],
    },
  };
}
