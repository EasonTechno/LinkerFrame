// LinkerFrame · Page Spec (IR) —— 语言无关、渲染器无关的页面描述中间层
// 后端（任意语言）只需产出这棵声明式的 UI 树；渲染器负责把它变成真正的 UI。
//
// i18n 原则：IR 里永远保留「key + messages 表」，不把具体语言烧死进编译产物。
// 语言在渲染时由 locale 决定，同一个 IR 可以渲染出任意语言的 UI。
//
// 向后兼容：irVersion 保持 1。新节点 / 新字段一律「只增不改」，旧页面无需改动。

/** IR 版本号：编译产物必须携带，供未来做无破坏迁移 */
export const IR_VERSION = 1 as const;
export type IRVersion = typeof IR_VERSION;

/** 多语言文本引用：IR 只保存 key，渲染时按 locale 解析 */
export interface TextRef {
  t: string;
}

/** 所有用户可见文本：普通字符串行为不变；写成 { t: 'key' } 则交给 i18n 表 */
export type LocalizedText = string | TextRef;

/**
 * 状态绑定引用：`{ bind: 'form.profile.email' }` 指向宿主状态树中的一个路径。
 * 静态渲染时只透传 `data-lf-bind`，交互时由运行时把值写回/读出。
 */
export interface BindRef {
  bind: string;
}

/** 可绑定文本：字面量或对宿主状态的引用 */
export type BindableText = string | BindRef;
/** 可绑定数字（slider / progress 等） */
export type BindableNumber = number | BindRef;
/** 可绑定布尔（switch / checkbox） */
export type BindableBoolean = boolean | BindRef;
/** 表单值：字符串 / 数字 / 布尔，或状态路径引用 */
export type BindableValue = string | number | boolean | BindRef;

/** 页面级多语言配置。defaultLocale 必须存在于 locales 中 */
export interface I18nConfig {
  defaultLocale: string;
  locales: Record<string, Record<string, string>>;
}

export type Tone = 'brand' | 'accent' | 'success' | 'warn' | 'danger' | 'neutral';

export type TextVariant = 'display' | 'heading' | 'body' | 'caption';
export type ButtonIntent = 'primary' | 'secondary' | 'ghost';

// ─────────────────────────────────────────────────────────────
// 事件协议：从「页面」跨到「应用」的分界线
// ─────────────────────────────────────────────────────────────

/** 动作类型：提交 / 路由跳转 / 调用宿主能力 / 写状态 / 打开外部目标 */
export type ActionType = 'submit' | 'navigate' | 'call' | 'set' | 'open';

/**
 * 一个可被宿主归约的动作。
 * - submit：收集表单字段后调用 target 对应的 handler；
 * - navigate：切换到 target 路由，payload 可携带参数；
 * - call：调用宿主注册的异步 handler（请求 / 存储 / 权限都走这里）；
 * - set：把 payload.value 写到 target 指定的状态路径；
 * - open：打开外部 URL / 深链。
 */
export interface Action {
  type: ActionType;
  /** 语义目标：路由路径、handler 名或状态路径，取决于 type */
  target: string;
  /** 附加数据；submit 会自动合并表单字段到 payload.fields */
  payload?: Record<string, unknown>;
}

/** IR 节点可挂载的语义事件 */
export type EventName = 'press' | 'change' | 'submit' | 'focus' | 'blur';

/** 节点事件表：`on: { press: Action, change: Action, submit: Action }` */
export interface NodeEvents {
  press?: Action;
  change?: Action;
  submit?: Action;
  focus?: Action;
  blur?: Action;
}

/** 页面生命周期声明位（由运行时在路由切换时触发） */
export interface LifecycleHooks {
  onMount?: Action;
  onUnmount?: Action;
  onFocus?: Action;
}

// ─────────────────────────────────────────────────────────────
// 能力清单：call 越权校验的依据
// ─────────────────────────────────────────────────────────────

/** 网络能力：只允许访问声明过的 host */
export interface NetworkCapability {
  hosts: string[];
}

/**
 * 应用声明的能力清单。运行时在分发 `call` 前校验，越权直接抛出 LF6001 / LF6002。
 * 缺省 = 不授予任何能力；声明 `true` 表示授予该能力；network 用 hosts 白名单。
 */
export interface CapabilityDeclaration {
  network?: NetworkCapability;
  storage?: boolean;
  notifications?: boolean;
  clipboard?: boolean;
  camera?: boolean;
  webview?: boolean;
}

export type CapabilityName =
  | 'network'
  | 'storage'
  | 'notifications'
  | 'clipboard'
  | 'camera'
  | 'webview';

/** 事件分发函数：渲染器产出的真实 handler 最终都调用它 */
export type Dispatch = (action: Action) => unknown;

// ─────────────────────────────────────────────────────────────
// 数据项（复用型结构）
// ─────────────────────────────────────────────────────────────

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
  /** 行首缩略图（可选） */
  image?: string;
  /** 行尾徽标（可选） */
  badge?: LocalizedText;
  /** 点击整行的动作（可选） */
  action?: Action;
}

/** select / radioGroup 的选项 */
export interface Option {
  label: LocalizedText;
  value: string;
}

/** tabs 的单个标签页 */
export interface TabItem {
  label: LocalizedText;
  value: string;
  icon?: string;
  action?: Action;
}

/** breadcrumb 的单个节点 */
export interface BreadcrumbItem {
  label: LocalizedText;
  action?: Action;
}

/** table 的列定义 */
export interface TableColumn {
  key: string;
  title: LocalizedText;
  align?: 'start' | 'center' | 'end';
}

/** chart 的数据点（只声明数据，不负责绘制） */
export interface ChartPoint {
  label: string;
  value: number;
}

export type SafeEdge = 'top' | 'right' | 'bottom' | 'left';
export type InputType = 'text' | 'password' | 'number' | 'email';
export type ChartType = 'bar' | 'line' | 'pie';
export type StackAlign = 'start' | 'center' | 'end';
export type FlexAlign = 'start' | 'center' | 'end' | 'stretch';
export type FlexJustify = 'start' | 'center' | 'end' | 'between';

// ─────────────────────────────────────────────────────────────
// 节点基类
// ─────────────────────────────────────────────────────────────

interface NodeBase {
  /** 稳定 id：用于增量更新与远程 patch，缺省时由编译器分配 */
  id?: string;
  /** 语义色调，映射到设计令牌里的颜色，而非硬编码 */
  tone?: Tone;
  /** 间距倍数（乘以 token space.unit） */
  gap?: number;
  /** 在父级 grid 中占据的列数（可选） */
  span?: number;
  /** 事件表：把语义动作挂到节点上 */
  on?: NodeEvents;
}

/** IR 节点联合类型 —— 这就是"页面"的全部词汇表 */
export type UINode =
  // ── 骨架（原有 10 种，保持不变） ──────────────────────────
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
  | (NodeBase & { kind: 'spacer'; size?: number })
  // ── 布局 ──────────────────────────────────────────────────
  | (NodeBase & {
      kind: 'column';
      children: UINode[];
      align?: FlexAlign;
      justify?: FlexJustify;
    })
  | (NodeBase & { kind: 'grid'; columns?: number; children: UINode[] })
  | (NodeBase & { kind: 'stack'; children: UINode[]; align?: StackAlign })
  | (NodeBase & { kind: 'scroll'; direction?: 'vertical' | 'horizontal'; children: UINode[] })
  | (NodeBase & { kind: 'safeArea'; edges?: SafeEdge[]; children: UINode[] })
  | (NodeBase & {
      kind: 'section';
      title?: LocalizedText;
      subtitle?: LocalizedText;
      children: UINode[];
    })
  // ── 内容 ──────────────────────────────────────────────────
  | (NodeBase & {
      kind: 'image';
      src: string;
      alt?: LocalizedText;
      aspect?: number | string;
      fit?: 'cover' | 'contain';
    })
  | (NodeBase & { kind: 'icon'; name: string; size?: number })
  | (NodeBase & { kind: 'badge'; text: LocalizedText })
  | (NodeBase & { kind: 'avatar'; src?: string; name?: LocalizedText; size?: number })
  | (NodeBase & { kind: 'chip'; label: LocalizedText; selected?: boolean })
  | (NodeBase & { kind: 'tag'; label: LocalizedText })
  // ── 表单 ──────────────────────────────────────────────────
  | (NodeBase & {
      kind: 'input';
      name?: string;
      type?: InputType;
      label?: LocalizedText;
      placeholder?: LocalizedText;
      value?: BindableValue;
    })
  | (NodeBase & {
      kind: 'textarea';
      name?: string;
      label?: LocalizedText;
      placeholder?: LocalizedText;
      value?: BindableValue;
      rows?: number;
    })
  | (NodeBase & { kind: 'switch'; name?: string; label?: LocalizedText; checked?: BindableBoolean })
  | (NodeBase & {
      kind: 'checkbox';
      name?: string;
      label?: LocalizedText;
      checked?: BindableBoolean;
    })
  | (NodeBase & { kind: 'radioGroup'; name: string; options: Option[]; value?: BindableValue })
  | (NodeBase & {
      kind: 'select';
      name?: string;
      label?: LocalizedText;
      options: Option[];
      value?: BindableValue;
    })
  | (NodeBase & {
      kind: 'slider';
      name?: string;
      min?: number;
      max?: number;
      step?: number;
      value?: BindableNumber;
    })
  | (NodeBase & {
      kind: 'form';
      name: string;
      title?: LocalizedText;
      children: UINode[];
      submitLabel?: LocalizedText;
    })
  // ── 反馈 ──────────────────────────────────────────────────
  | (NodeBase & { kind: 'alert'; title?: LocalizedText; message: LocalizedText })
  | (NodeBase & { kind: 'toast'; message: LocalizedText })
  | (NodeBase & { kind: 'modal'; title?: LocalizedText; open?: boolean; children: UINode[] })
  | (NodeBase & { kind: 'sheet'; title?: LocalizedText; open?: boolean; children: UINode[] })
  | (NodeBase & { kind: 'progress'; value?: number; max?: number; label?: LocalizedText })
  | (NodeBase & {
      kind: 'skeleton';
      width?: number | string;
      height?: number | string;
      rounded?: boolean;
    })
  | (NodeBase & { kind: 'empty'; title?: LocalizedText; description?: LocalizedText })
  // ── 导航 ──────────────────────────────────────────────────
  | (NodeBase & { kind: 'tabs'; items: TabItem[]; active?: BindableText; value?: string })
  | (NodeBase & { kind: 'navBar'; title: LocalizedText; subtitle?: LocalizedText; back?: Action })
  | (NodeBase & {
      kind: 'listItem';
      title: LocalizedText;
      subtitle?: LocalizedText;
      meta?: LocalizedText;
    })
  | (NodeBase & { kind: 'breadcrumb'; items: BreadcrumbItem[] })
  | (NodeBase & {
      kind: 'pagination';
      page: number;
      pageCount: number;
      prev?: Action;
      next?: Action;
    })
  // ── 数据 ──────────────────────────────────────────────────
  | (NodeBase & { kind: 'table'; columns: TableColumn[]; rows: Record<string, LocalizedText>[] })
  | (NodeBase & { kind: 'chart'; chart: ChartType; data: ChartPoint[]; title?: LocalizedText })
  | (NodeBase & {
      kind: 'virtualList';
      itemTemplate: UINode;
      items: Record<string, unknown>[];
      limit?: number;
      estimate?: number;
    })
  // ── 逃生口 ────────────────────────────────────────────────
  | (NodeBase & { kind: 'native'; name: string; props?: Record<string, unknown> });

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
  /** 应用声明的能力清单；运行时据此校验 call 是否越权（可选） */
  capabilities?: CapabilityDeclaration;
  /** 页面生命周期声明位（可选） */
  lifecycle?: LifecycleHooks;
}
