// LinkerFrame · Compiler —— 页面逻辑 → 规范化 IR
// 负责：补全默认值、分配稳定 id、校验结构、装载设计令牌。
// 输出是渲染器的唯一输入，与"页面逻辑"用什么语言写完全无关。

import type { PageDefinition, UINode } from './spec.ts';
import { getTheme, type ThemeTokens } from './tokens.ts';

export interface CompiledPage {
  route: string;
  theme: ThemeTokens;
  spec: UINode;
  nodeCount: number;
  createdAt: string;
}

function childrenOf(node: UINode): UINode[] {
  return 'children' in node && Array.isArray(node.children) ? node.children : [];
}

/**
 * 稳定 id：由「父节点路径 + kind + 同级序号」决定，绝不复用进程级自增计数器。
 * 因此同一进程内多次编译、以及跨进程重新编译，同输入的 id 都完全一致。
 * 例：dashboard.screen.1.card.2.statGrid.1
 */
function normalize(node: UINode, prefix: string, index: number): UINode {
  const id = node.id ?? `${prefix}.${node.kind}.${index + 1}`;
  const base = { ...node, id } as UINode;

  if ('children' in base) {
    const kids = childrenOf(node);
    (base as { children: UINode[] }).children = kids.map((c, i) => normalize(c, id, i));
  }
  return base;
}

function count(node: UINode): number {
  return 1 + childrenOf(node).reduce((acc, c) => acc + count(c), 0);
}

export function compile(page: PageDefinition): CompiledPage {
  if (!page || !page.root) {
    throw new Error('compile(): 缺少 page.root —— 后端没有提供页面描述');
  }
  if (page.root.kind !== 'screen') {
    throw new Error(`compile(): 根节点必须是 "screen"，收到 "${page.root.kind}"`);
  }
  const theme = getTheme(page.theme);
  const spec = normalize(page.root, page.route || 'page', 0);
  return {
    route: page.route,
    theme,
    spec,
    nodeCount: count(spec),
    createdAt: new Date().toISOString(),
  };
}
