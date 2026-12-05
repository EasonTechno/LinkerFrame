// Flutter 渲染器的节点覆盖表。
//
// `supported`：生成真实的 Flutter widget；
// `placeholder`：生成占位 widget，并留出宿主注册点（native 逃生口）。
//
// 这张表同时是测试与文档的单一来源：新增 IR 节点时，TypeScript 的
// Record<UINode['kind'], …> 会强制这里补全，避免静默漏渲染。

import type { UINode } from '../../core/src/index.ts';

export type FlutterNodeStatus = 'supported' | 'placeholder';

export const FLUTTER_NODE_SUPPORT: Record<UINode['kind'], FlutterNodeStatus> = {
  // 骨架
  screen: 'supported',
  header: 'supported',
  text: 'supported',
  statGrid: 'supported',
  list: 'supported',
  card: 'supported',
  row: 'supported',
  button: 'supported',
  divider: 'supported',
  spacer: 'supported',
  // 布局
  column: 'supported',
  grid: 'supported',
  stack: 'supported',
  scroll: 'supported',
  safeArea: 'supported',
  section: 'supported',
  // 内容
  image: 'supported',
  icon: 'supported',
  badge: 'supported',
  avatar: 'supported',
  chip: 'supported',
  tag: 'supported',
  // 表单
  input: 'supported',
  textarea: 'supported',
  switch: 'supported',
  checkbox: 'supported',
  radioGroup: 'supported',
  select: 'supported',
  slider: 'supported',
  form: 'supported',
  // 反馈
  alert: 'supported',
  toast: 'supported',
  modal: 'supported',
  sheet: 'supported',
  progress: 'supported',
  skeleton: 'supported',
  empty: 'supported',
  // 导航
  tabs: 'supported',
  navBar: 'supported',
  listItem: 'supported',
  breadcrumb: 'supported',
  pagination: 'supported',
  // 数据
  table: 'supported',
  chart: 'supported',
  virtualList: 'supported',
  // 逃生口
  native: 'placeholder',
};

/** 渲染器对外声明的覆盖摘要（用于 CLI 输出与测试断言） */
export function flutterNodeSupport(): {
  total: number;
  supported: number;
  placeholder: number;
  nodes: Record<UINode['kind'], FlutterNodeStatus>;
} {
  const nodes = FLUTTER_NODE_SUPPORT;
  const values = Object.values(nodes);
  return {
    total: values.length,
    supported: values.filter((status) => status === 'supported').length,
    placeholder: values.filter((status) => status === 'placeholder').length,
    nodes,
  };
}
