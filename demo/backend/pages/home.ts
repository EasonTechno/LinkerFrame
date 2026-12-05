// LinkerFrame · 多页 Demo · 首页
// 后端页面逻辑：列表 + 统计 + 图片 + 跳转动作。没有一行 HTML / CSS。
//
// 与 dashboard.ts 的区别：这里用上了 S3 新增的布局 / 内容 / 事件 / 导航节点，
// 并通过 on.press 把按钮接到路由上（navigate），而不是只输出一个字符串 action。

import type { ListItem, PageDefinition, StatItem } from '../../../packages/core/src/index.ts';

export interface HomeData {
  revenue: number;
  users: number;
  conversion: number;
  orders: { id: string; name: string; amount: number; trend: number }[];
}

export const homeData: HomeData = {
  revenue: 128430,
  users: 9231,
  conversion: 4.8,
  orders: [
    { id: 'A-1001', name: 'Aurora Headphones', amount: 1299, trend: 12.4 },
    { id: 'A-1002', name: 'Nimbus Keyboard', amount: 899, trend: 3.1 },
    { id: 'A-1003', name: 'Vector Monitor', amount: 3299, trend: -2.2 },
  ],
};

const en: Record<string, string> = {
  'home.title': 'Storefront',
  'home.subtitle': 'Live overview',
  'home.hero.alt': 'Spring collection banner',
  'home.metrics': 'Today at a glance',
  'home.orders': 'Recent orders',
  'home.viewDetail': 'View detail',
  'home.newOrder': 'New order',
  'home.stat.revenue': 'Revenue',
  'home.stat.users': 'Active users',
  'home.stat.conversion': 'Conversion',
  'home.badge.new': 'NEW',
  'home.empty': 'No orders yet',
};

const zhCN: Record<string, string> = {
  'home.title': '商城首页',
  'home.subtitle': '实时概览',
  'home.hero.alt': '春季新品横幅',
  'home.metrics': '今日概览',
  'home.orders': '最近订单',
  'home.viewDetail': '查看详情',
  'home.newOrder': '新建订单',
  'home.stat.revenue': '收入',
  'home.stat.users': '活跃用户',
  'home.stat.conversion': '转化率',
  'home.badge.new': '新',
  'home.empty': '暂无订单',
};

function stats(data: HomeData): StatItem[] {
  return [
    {
      label: { t: 'home.stat.revenue' },
      value: `¥${data.revenue.toLocaleString('en-US')}`,
      delta: '12.4%',
      trend: 'up',
    },
    {
      label: { t: 'home.stat.users' },
      value: data.users.toLocaleString('en-US'),
      delta: '3.1%',
      trend: 'up',
    },
    {
      label: { t: 'home.stat.conversion' },
      value: `${data.conversion}%`,
      delta: '0.6%',
      trend: 'down',
    },
  ];
}

function orders(data: HomeData): ListItem[] {
  return data.orders.map((order) => ({
    title: order.name,
    subtitle: `${order.id} · ¥${order.amount.toLocaleString('en-US')}`,
    meta: `${order.trend >= 0 ? '+' : ''}${order.trend}%`,
    tone: order.trend >= 0 ? 'success' : 'danger',
    image: `https://picsum.photos/seed/${order.id}/72`,
    badge: order.trend > 10 ? { t: 'home.badge.new' } : undefined,
    action: { type: 'navigate', target: `/detail/${order.id}` },
  }));
}

/** 首页：统计 + 图片 + 列表 + 跳转 */
export function home(data: HomeData = homeData): PageDefinition {
  return {
    route: '/',
    theme: 'brand',
    data: { revenue: data.revenue, users: data.users },
    i18n: { defaultLocale: 'en', locales: { en, 'zh-CN': zhCN } },
    capabilities: {
      network: { hosts: ['picsum.photos'] },
      storage: true,
    },
    root: {
      kind: 'screen',
      title: { t: 'home.title' },
      children: [
        {
          kind: 'header',
          title: { t: 'home.title' },
          subtitle: { t: 'home.subtitle' },
          avatar: true,
        },
        {
          kind: 'image',
          src: 'https://picsum.photos/seed/spring/960/420',
          alt: { t: 'home.hero.alt' },
          aspect: '16/7',
        },
        {
          kind: 'section',
          title: { t: 'home.metrics' },
          children: [{ kind: 'statGrid', columns: 3, items: stats(data) }],
        },
        {
          kind: 'section',
          title: { t: 'home.orders' },
          children: [
            data.orders.length > 0
              ? { kind: 'list', items: orders(data) }
              : { kind: 'empty', title: { t: 'home.empty' } },
          ],
        },
        {
          kind: 'row',
          align: 'between',
          children: [
            {
              kind: 'button',
              label: { t: 'home.newOrder' },
              action: 'newOrder',
              intent: 'primary',
              on: { press: { type: 'navigate', target: '/form' } },
            },
            {
              kind: 'button',
              label: { t: 'home.viewDetail' },
              action: 'detail',
              intent: 'secondary',
              on: {
                press: { type: 'navigate', target: `/detail/${data.orders[0]?.id ?? 'A-1001'}` },
              },
            },
          ],
        },
      ],
    },
  };
}
