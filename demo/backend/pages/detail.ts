// LinkerFrame · 多页 Demo · 详情页
// 展示数据节点（table / chart / virtualList）、面包屑、分页，以及 native 逃生口。
// native 节点由宿主注册自定义组件：Web 端是占位，React/Vue 端可挂真实组件。

import type { PageDefinition } from '../../../packages/core/src/index.ts';

const en: Record<string, string> = {
  'detail.title': 'Order detail',
  'detail.crumb.home': 'Home',
  'detail.crumb.orders': 'Orders',
  'detail.breakdown': 'Price breakdown',
  'detail.timeline': 'Shipment timeline',
  'detail.col.item': 'Item',
  'detail.col.qty': 'Qty',
  'detail.col.price': 'Price',
  'detail.item.headphones': 'Aurora Headphones',
  'detail.item.keyboard': 'Nimbus Keyboard',
  'detail.item.warranty': 'Extended warranty',
  'detail.chart': 'Revenue by month',
  'detail.map': 'Delivery map',
  'detail.map.hint': 'native escape hatch — rendered by the host',
  'detail.confirm': 'Confirm delivery',
  'detail.cancel': 'Cancel order',
};

const zhCN: Record<string, string> = {
  'detail.title': '订单详情',
  'detail.crumb.home': '首页',
  'detail.crumb.orders': '订单',
  'detail.breakdown': '价格明细',
  'detail.timeline': '物流时间线',
  'detail.col.item': '商品',
  'detail.col.qty': '数量',
  'detail.col.price': '价格',
  'detail.item.headphones': 'Aurora 耳机',
  'detail.item.keyboard': 'Nimbus 键盘',
  'detail.item.warranty': '延保服务',
  'detail.chart': '月度收入',
  'detail.map': '配送地图',
  'detail.map.hint': 'native 逃生口 —— 由宿主渲染',
  'detail.confirm': '确认收货',
  'detail.cancel': '取消订单',
};

export interface DetailContext {
  id: string;
}

/** 详情页：数据节点 + native 逃生口 */
export function detailPage(context: DetailContext): PageDefinition {
  const orderId = context.id;
  return {
    route: `/detail/${orderId}`,
    theme: 'brand',
    data: { orderId },
    i18n: { defaultLocale: 'en', locales: { en, 'zh-CN': zhCN } },
    capabilities: {
      network: { hosts: ['maps.example.com'] },
      storage: true,
    },
    lifecycle: {
      onMount: { type: 'call', target: 'analytics.view', payload: { orderId } },
    },
    root: {
      kind: 'screen',
      title: { t: 'detail.title' },
      children: [
        {
          kind: 'breadcrumb',
          items: [
            { label: { t: 'detail.crumb.home' }, action: { type: 'navigate', target: '/' } },
            { label: { t: 'detail.crumb.orders' }, action: { type: 'navigate', target: '/' } },
            { label: orderId },
          ],
        },
        {
          kind: 'navBar',
          title: `${orderId}`,
          subtitle: { t: 'detail.title' },
          back: { type: 'navigate', target: '/' },
        },
        {
          kind: 'section',
          title: { t: 'detail.breakdown' },
          children: [
            {
              kind: 'table',
              columns: [
                { key: 'item', title: { t: 'detail.col.item' } },
                { key: 'qty', title: { t: 'detail.col.qty' }, align: 'center' },
                { key: 'price', title: { t: 'detail.col.price' }, align: 'end' },
              ],
              rows: [
                { item: { t: 'detail.item.headphones' }, qty: '1', price: '¥1,299' },
                { item: { t: 'detail.item.keyboard' }, qty: '2', price: '¥1,798' },
                { item: { t: 'detail.item.warranty' }, qty: '1', price: '¥199' },
              ],
            },
          ],
        },
        {
          kind: 'chart',
          chart: 'line',
          title: { t: 'detail.chart' },
          data: [
            { label: 'Jan', value: 1200 },
            { label: 'Feb', value: 1680 },
            { label: 'Mar', value: 2140 },
            { label: 'Apr', value: 1930 },
          ],
        },
        {
          kind: 'section',
          title: { t: 'detail.timeline' },
          children: [
            {
              kind: 'virtualList',
              items: [
                { step: '1', label: 'Order created' },
                { step: '2', label: 'Packed' },
                { step: '3', label: 'Shipped' },
                { step: '4', label: 'Out for delivery' },
              ],
              limit: 10,
              estimate: 56,
              itemTemplate: {
                kind: 'listItem',
                title: 'Shipment step',
                subtitle: 'Generated from a template',
                meta: '›',
              },
            },
          ],
        },
        // native 逃生口：Web 显示占位，React/Vue 可注册 DeliveryMap 组件
        {
          kind: 'native',
          name: 'DeliveryMap',
          props: { orderId, zoom: 12, host: 'maps.example.com' },
        },
        { kind: 'text', text: { t: 'detail.map.hint' }, variant: 'caption' },
        {
          kind: 'row',
          align: 'between',
          children: [
            {
              kind: 'button',
              label: { t: 'detail.confirm' },
              action: 'confirm',
              intent: 'primary',
              on: { press: { type: 'call', target: 'orders.confirm', payload: { orderId } } },
            },
            {
              kind: 'button',
              label: { t: 'detail.cancel' },
              action: 'cancel',
              intent: 'ghost',
              on: {
                press: {
                  type: 'call',
                  target: 'orders.cancel',
                  payload: { orderId },
                },
              },
            },
          ],
        },
      ],
    },
  };
}
