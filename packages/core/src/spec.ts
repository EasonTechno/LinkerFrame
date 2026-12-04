// LinkerFrame · Page Spec (IR) —— 语言无关、渲染器无关的页面描述中间层
// 后端（任意语言）只需产出这棵声明式的 UI 树；渲染器负责把它变成真正的 UI。
//
// i18n 原则：IR 里永远保留「key + messages 表」，不把具体语言烧死进编译产物。
// 语言在渲染时由 locale 决定，同一个 IR 可以渲染出任意语言的 UI。

/** IR 版本号：编译产物必须携带，供未来做无破坏迁移 */
export const IR_VERSION = 1 as const;
export type IRVersion = typeof IR_VERSION;

/** 多语言文本引用：IR 只保存 key，渲染时按 locale 解析 */
export interface TextRef {
  t: string;
}

/** 所有用户可见文本：普通字符串行为不变；写成 { t: 'key' } 则交给 i18n 表 */
export type LocalizedText = string | TextRef;

/** 页面级多语言配置。defaultLocale 必须存在于 locales 中 */
export interface I18nConfig {
  defaultLocale: string;
  locales: Record<string, Record<string, string>>;
}

export type Tone = 'brand' | 'accent' | 'success' | 'warn' | 'danger' | 'neutral';

export type TextVariant = 'display' | 'heading' | 'body' | 'caption';
export type ButtonIntent = 'primary' | 'secondary' | 'ghost';

export interface StatItem {
  label: LocalizedText;
  value: string;
  delta?: string;
  trend?: 'up' | 'down' | 'flat';
}

export interface ListItem {
  title: LocalizedText;
  subtitle?: LocalizedText;
  meta?: LocalizedText;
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
  | (NodeBase & { kind: 'screen'; title: LocalizedText; children: UINode[] })
  | (NodeBase & {
      kind: 'header';
      title: LocalizedText;
      subtitle?: LocalizedText;
      avatar?: boolean;
    })
  | (NodeBase & { kind: 'text'; text: LocalizedText; variant?: TextVariant })
  | (NodeBase & { kind: 'statGrid'; columns?: number; items: StatItem[] })
  | (NodeBase & { kind: 'list'; items: ListItem[] })
  | (NodeBase & { kind: 'card'; title?: LocalizedText; children: UINode[] })
  | (NodeBase & { kind: 'row'; children: UINode[]; align?: 'start' | 'center' | 'between' })
  | (NodeBase & { kind: 'button'; label: LocalizedText; action: string; intent?: ButtonIntent })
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
  /**
   * 多语言表：defaultLocale 必须存在于 locales 中。
   * 文本字段写成 { t: 'key' } 时，渲染器按 locale → defaultLocale 回退解析。
   */
  i18n?: I18nConfig;
}
