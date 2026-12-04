// LinkerFrame · 后端页面逻辑示例（双语）
// 这里"只有后端"：拿数据 → 组装页面描述。没有一行 HTML / CSS / 组件。
// 同一份逻辑同时提供 en / zh-CN 文案；语言在渲染时决定，IR 本身保持语言无关。
// 同一份逻辑，无论用 TS / Go / Rust 写，产出的 IR 完全一致。

import type {
  PageDefinition,
  StatItem,
  ListItem,
} from '../../../packages/core/src/index.ts';

export interface ChannelData {
  id: 'web' | 'app' | 'social';
  trend: number;
}

export interface DashboardData {
  revenue: number;
  users: number;
  conversion: number;
  channels: ChannelData[];
}

// 模拟后端数据源（文案不在这里，统一进 i18n 表）
export const sampleData: DashboardData = {
  revenue: 128430,
  users: 9231,
  conversion: 4.8,
  channels: [
    { id: 'web', trend: 18.2 },
    { id: 'app', trend: 9.4 },
    { id: 'social', trend: -4.1 },
  ],
};

const en: Record<string, string> = {
  'dashboard.title': 'Operations Overview',
  'dashboard.subtitle': 'Today · live data',
  'dashboard.metrics': 'Core metrics',
  'dashboard.channels': 'Top channels',
  'dashboard.export': 'Export report',
  'dashboard.details': 'View details',
  'dashboard.footer': 'This page is generated from backend logic — zero handwritten frontend.',
  'dashboard.stat.revenue': 'Revenue this month',
  'dashboard.stat.users': 'Active users',
  'dashboard.stat.conversion': 'Conversion rate',
  'dashboard.channel.web': 'Direct website',
  'dashboard.channel.app': 'App store',
  'dashboard.channel.social': 'Social referrals',
  'dashboard.channel.web.note': 'SEO improvements paying off',
  'dashboard.channel.app.note': 'New release shipped',
  'dashboard.channel.social.note': 'Campaign ended',
};

const zhCN: Record<string, string> = {
  'dashboard.title': '运营总览',
  'dashboard.subtitle': '今天 · 实时数据',
  'dashboard.metrics': '核心指标',
  'dashboard.channels': '重点渠道',
  'dashboard.export': '导出报表',
  'dashboard.details': '查看详情',
  'dashboard.footer': '本页面由后端逻辑生成，前端零手写。',
  'dashboard.stat.revenue': '本月收入',
  'dashboard.stat.users': '活跃用户',
  'dashboard.stat.conversion': '转化率',
  'dashboard.channel.web': '官网直达',
  'dashboard.channel.app': '应用商店',
  'dashboard.channel.social': '社群裂变',
  'dashboard.channel.web.note': 'SEO 优化生效',
  'dashboard.channel.app.note': '新版本上线',
  'dashboard.channel.social.note': '活动已结束',
};

const fmtMoney = (n: number) => '¥' + n.toLocaleString('en-US');

function toStats(d: DashboardData): StatItem[] {
  return [
    {
      label: { t: 'dashboard.stat.revenue' },
      value: fmtMoney(d.revenue),
      delta: '12.4%',
      trend: 'up',
    },
    {
      label: { t: 'dashboard.stat.users' },
      value: d.users.toLocaleString('en-US'),
      delta: '3.1%',
      trend: 'up',
    },
    {
      label: { t: 'dashboard.stat.conversion' },
      value: d.conversion + '%',
      delta: '0.6%',
      trend: 'down',
    },
  ];
}

function toChannels(d: DashboardData): ListItem[] {
  return d.channels.map((c) => ({
    title: { t: `dashboard.channel.${c.id}` },
    subtitle: { t: `dashboard.channel.${c.id}.note` },
    meta: (c.trend >= 0 ? '+' : '') + c.trend + '%',
    tone: c.trend >= 0 ? 'success' : 'danger',
  }));
}

/** 后端页面逻辑：产出 PageDefinition（IR 树）。文案统一写成 i18n key 引用 */
export function dashboard(data: DashboardData = sampleData): PageDefinition {
  return {
    route: 'dashboard',
    theme: 'brand',
    data: { revenue: data.revenue, users: data.users },
    i18n: {
      defaultLocale: 'en',
      locales: { en, 'zh-CN': zhCN },
    },
    root: {
      kind: 'screen',
      title: { t: 'dashboard.title' },
      children: [
        {
          kind: 'header',
          title: { t: 'dashboard.title' },
          subtitle: { t: 'dashboard.subtitle' },
          avatar: true,
        },
        {
          kind: 'card',
          title: { t: 'dashboard.metrics' },
          children: [{ kind: 'statGrid', columns: 3, items: toStats(data) }],
        },
        {
          kind: 'card',
          title: { t: 'dashboard.channels' },
          children: [{ kind: 'list', items: toChannels(data) }],
        },
        {
          kind: 'row',
          align: 'between',
          children: [
            {
              kind: 'button',
              label: { t: 'dashboard.export' },
              action: 'export',
              intent: 'primary',
            },
            {
              kind: 'button',
              label: { t: 'dashboard.details' },
              action: 'details',
              intent: 'secondary',
            },
          ],
        },
        { kind: 'text', text: { t: 'dashboard.footer' }, variant: 'caption' },
      ],
    },
  };
}
