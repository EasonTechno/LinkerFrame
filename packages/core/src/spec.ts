// LinkerFrame · Page Spec (IR) —— 语言无关、渲染器无关的页面描述中间层
// 后端（任意语言）只需产出这棵声明式的 UI 树；渲染器负责把它变成真正的 UI。

export type Tone =
  | 'brand'
  | 'accent'
  | 'success'
  | 'warn'
  | 'danger'
  | 'neutral';

export type TextVariant = 'display' | 'heading' | 'body' | 'caption';
export type ButtonIntent = 'primary' | 'secondary' | 'ghost';

export interface StatItem {
  label: string;
  value: string;
  delta?: string;
  trend?: 'up' | 'down' | 'flat';
}

export interface ListItem {
  title: string;
  subtitle?: string;
  meta?: string;
  tone?: Tone;
}

interface NodeBase {
  /** 稳定 id：用于增量更新与远程 patch，缺省时由编译器分配 */
  id?: string;
  /** 语义色调，映射到设计令牌里的颜色，而非硬编码 */
  tone?: Tone;
  /** 间距倍数（乘以 token space.unit） */
  gap?: number;
}

/** IR 节点联合类型 —— 这就是"页面"的全部词汇表 */
export type UINode =
  | (NodeBase & { kind: 'screen'; title: string; children: UINode[] })
  | (NodeBase & { kind: 'header'; title: string; subtitle?: string; avatar?: boolean })
  | (NodeBase & { kind: 'text'; text: string; variant?: TextVariant })
  | (NodeBase & { kind: 'statGrid'; columns?: number; items: StatItem[] })
  | (NodeBase & { kind: 'list'; items: ListItem[] })
  | (NodeBase & { kind: 'card'; title?: string; children: UINode[] })
  | (NodeBase & { kind: 'row'; children: UINode[]; align?: 'start' | 'center' | 'between' })
  | (NodeBase & { kind: 'button'; label: string; action: string; intent?: ButtonIntent })
  | (NodeBase & { kind: 'divider' })
  | (NodeBase & { kind: 'spacer'; size?: number });

/** 后端"页面逻辑"的返回值：一个 screen 根节点 + 元信息 */
export interface PageDefinition {
  /** 页面路由标识，例如 "dashboard" */
  route: string;
  /** 用哪套设计令牌主题（backend-controlled） */
  theme?: string;
  /** 根节点 */
  root: UINode;
  /** 任意后端数据快照，便于审计/回放 */
  data?: Record<string, unknown>;
}
