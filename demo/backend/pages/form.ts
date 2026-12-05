// LinkerFrame · 多页 Demo · 表单页
// 展示表单词汇表：input / textarea / switch / radioGroup / select / slider / form。
// 表单通过 on.submit 提交到宿主 handler（submit → call），字段由运行时收集。

import type { PageDefinition } from '../../../packages/core/src/index.ts';

const en: Record<string, string> = {
  'form.title': 'Create order',
  'form.subtitle': 'All fields are generated from backend logic',
  'form.customer': 'Customer',
  'form.name': 'Full name',
  'form.name.placeholder': 'Ada Lovelace',
  'form.email': 'Email',
  'form.email.placeholder': 'ada@example.com',
  'form.notes': 'Notes',
  'form.notes.placeholder': 'Delivery instructions',
  'form.plan': 'Plan',
  'form.plan.basic': 'Basic',
  'form.plan.pro': 'Pro',
  'form.plan.team': 'Team',
  'form.region': 'Region',
  'form.region.cn': 'China',
  'form.region.us': 'United States',
  'form.region.eu': 'Europe',
  'form.notify': 'Email me status updates',
  'form.terms': 'I accept the terms',
  'form.budget': 'Budget',
  'form.submit': 'Create order',
  'form.back': 'Back',
  'form.hint': 'Submit dispatches a "submit" action with every field.',
};

const zhCN: Record<string, string> = {
  'form.title': '新建订单',
  'form.subtitle': '所有字段都由后端逻辑生成',
  'form.customer': '客户信息',
  'form.name': '姓名',
  'form.name.placeholder': '张伟',
  'form.email': '邮箱',
  'form.email.placeholder': 'zhangwei@example.com',
  'form.notes': '备注',
  'form.notes.placeholder': '配送说明',
  'form.plan': '套餐',
  'form.plan.basic': '基础版',
  'form.plan.pro': '专业版',
  'form.plan.team': '团队版',
  'form.region': '地区',
  'form.region.cn': '中国',
  'form.region.us': '美国',
  'form.region.eu': '欧洲',
  'form.notify': '邮件通知我订单状态',
  'form.terms': '我接受服务条款',
  'form.budget': '预算',
  'form.submit': '创建订单',
  'form.back': '返回',
  'form.hint': '提交时会把所有字段作为 submit action 分发。',
};

/** 表单页 */
export function formPage(): PageDefinition {
  return {
    route: '/form',
    theme: 'light',
    i18n: { defaultLocale: 'en', locales: { en, 'zh-CN': zhCN } },
    root: {
      kind: 'screen',
      title: { t: 'form.title' },
      children: [
        {
          kind: 'navBar',
          title: { t: 'form.title' },
          subtitle: { t: 'form.subtitle' },
          back: { type: 'navigate', target: '/' },
        },
        {
          kind: 'form',
          name: 'order',
          children: [
            {
              kind: 'section',
              title: { t: 'form.customer' },
              children: [
                {
                  kind: 'input',
                  name: 'name',
                  label: { t: 'form.name' },
                  placeholder: { t: 'form.name.placeholder' },
                  value: { bind: 'form.order.name' },
                },
                {
                  kind: 'input',
                  name: 'email',
                  type: 'email',
                  label: { t: 'form.email' },
                  placeholder: { t: 'form.email.placeholder' },
                  value: { bind: 'form.order.email' },
                },
                {
                  kind: 'textarea',
                  name: 'notes',
                  label: { t: 'form.notes' },
                  placeholder: { t: 'form.notes.placeholder' },
                  rows: 3,
                  value: { bind: 'form.order.notes' },
                },
              ],
            },
            {
              kind: 'radioGroup',
              name: 'plan',
              value: 'pro',
              options: [
                { label: { t: 'form.plan.basic' }, value: 'basic' },
                { label: { t: 'form.plan.pro' }, value: 'pro' },
                { label: { t: 'form.plan.team' }, value: 'team' },
              ],
            },
            {
              kind: 'select',
              name: 'region',
              label: { t: 'form.region' },
              value: 'cn',
              options: [
                { label: { t: 'form.region.cn' }, value: 'cn' },
                { label: { t: 'form.region.us' }, value: 'us' },
                { label: { t: 'form.region.eu' }, value: 'eu' },
              ],
            },
            {
              kind: 'slider',
              name: 'budget',
              min: 0,
              max: 10000,
              step: 100,
              value: 3000,
            },
            { kind: 'switch', name: 'notify', label: { t: 'form.notify' }, checked: true },
            { kind: 'checkbox', name: 'terms', label: { t: 'form.terms' } },
          ],
          submitLabel: { t: 'form.submit' },
          on: { submit: { type: 'submit', target: 'orders.create' } },
        },
        { kind: 'text', text: { t: 'form.hint' }, variant: 'caption' },
      ],
    },
  };
}
