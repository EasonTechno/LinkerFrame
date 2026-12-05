// LinkerFrame · Diagnostics —— 稳定的错误码与统一的诊断结构
//
// 编译器、IR schema 校验、DTCG 导入、对比度检查都产出同一种 Diagnostic：
//   { code, severity, path, message }
// code 是对外契约：一经发布不再改义，调用方（CLI / 服务端 / 编辑器）可按码分流。
// path 指向 IR 节点（如 dashboard.children[0].title），不写日志式自由文本。

/** 诊断严重级别：error 阻塞编译，warning 只提示（如对比度不足） */
export type DiagnosticSeverity = 'error' | 'warning' | 'info';

/** 所有诊断共用的稳定结构 */
export interface Diagnostic {
  /** 稳定错误码，如 LF1001；见 docs 中的码表 */
  code: string;
  severity: DiagnosticSeverity;
  /** 指向 IR 节点或文档字段的路径，如 dashboard.children[0].title */
  path: string;
  /** 人类可读说明；中文文案保持与旧版错误含义一致 */
  message: string;
}

/**
 * 稳定错误码表。新增能力只追加新码，不复用旧码表达新含义。
 * 前缀约定：LF1xxx 结构/i18n 编译，LF3xxx IR schema 与版本，LF4xxx 令牌质量，LF5xxx DTCG。
 */
export const DiagnosticCodes = {
  /** 缺少 page.root */
  MISSING_ROOT: 'LF1001',
  /** 根节点不是 screen */
  ROOT_NOT_SCREEN: 'LF1002',
  /** i18n.defaultLocale 不在 locales 中 */
  I18N_CONFIG_INVALID: 'LF1003',
  /** 未知节点 kind */
  UNKNOWN_NODE_KIND: 'LF1004',
  /** 文本字段既不是 string 也不是 { t: key } */
  TEXT_FIELD_INVALID: 'LF1005',
  /** 事件 Action 结构非法（未知 type / 空 target） */
  ACTION_INVALID: 'LF1006',
  /** { t: key } 引用了默认语言里不存在的 key */
  UNKNOWN_I18N_KEY: 'LF2001',
  /** 使用了 { t: key } 但页面未定义 i18n */
  I18N_MISSING: 'LF2002',
  /** JSON Schema：缺少必填字段 */
  SCHEMA_REQUIRED: 'LF3001',
  /** JSON Schema：字段类型不匹配 */
  SCHEMA_TYPE: 'LF3002',
  /** JSON Schema：值不在枚举 / const 允许范围内（含未知 kind） */
  SCHEMA_ENUM: 'LF3003',
  /** JSON Schema：不允许的额外字段 */
  SCHEMA_ADDITIONAL: 'LF3004',
  /** JSON Schema：anyOf 的所有分支都不匹配 */
  SCHEMA_ANY_OF: 'LF3005',
  /** IR 版本字段缺失或不是合法整数 */
  IR_VERSION_INVALID: 'LF3101',
  /** IR 版本过旧且没有可用迁移路径 */
  IR_VERSION_UNSUPPORTED: 'LF3102',
  /** IR 版本高于当前实现支持的上限 */
  IR_VERSION_TOO_NEW: 'LF3103',
  /** 对比度不足 */
  CONTRAST_INSUFFICIENT: 'LF4001',
  /** DTCG alias 循环 */
  DTCG_ALIAS_CYCLE: 'LF5001',
  /** DTCG alias 指向不存在的 token */
  DTCG_ALIAS_UNKNOWN: 'LF5002',
  /** DTCG token 值类型不符合 ThemeTokens 要求 */
  DTCG_TOKEN_INVALID: 'LF5003',
  /** 主题缺少必需 token 且没有可继承的 base */
  DTCG_TOKEN_MISSING: 'LF5004',
  /** extends 指向未知主题 */
  DTCG_BASE_UNKNOWN: 'LF5005',
  /** DTCG 文档不是合法 JSON 对象 */
  DTCG_DOCUMENT_INVALID: 'LF5006',
  /** call 目标所需能力未被应用声明 */
  CAPABILITY_DENIED: 'LF6001',
  /** network 能力未放行请求的 host */
  NETWORK_HOST_DENIED: 'LF6002',
  /** call 指向未注册的 handler */
  CALL_HANDLER_UNKNOWN: 'LF6003',
  /** 路由不存在 / 无法匹配 */
  ROUTE_NOT_FOUND: 'LF7001',
  /** CLI 无法加载页面文件（非 IR 诊断，保持 CLI 可机器读取） */
  PAGE_LOAD_FAILED: 'LF9001',
} as const;

export type DiagnosticCode = (typeof DiagnosticCodes)[keyof typeof DiagnosticCodes];

/** 带诊断列表的错误基类：一次抛出所有问题，而不是遇到第一个就停 */
export class DiagnosticError extends Error {
  readonly diagnostics: readonly Diagnostic[];

  constructor(message: string, diagnostics: readonly Diagnostic[]) {
    super(message);
    this.name = 'DiagnosticError';
    this.diagnostics = diagnostics;
  }
}

/** 单行格式化：[LF2001] dashboard.children[0].title: 说明 */
export function formatDiagnostic(d: Diagnostic): string {
  return `[${d.code}] ${d.path}: ${d.message}`;
}

/** 聚合格式化：首行给出总数，随后每行一个诊断 */
export function formatDiagnostics(diagnostics: readonly Diagnostic[]): string {
  const head = `发现 ${diagnostics.length} 个问题`;
  return [head, ...diagnostics.map(formatDiagnostic)].join('\n');
}

/** 构造诊断的小工具，保证 severity / 字段齐全 */
export function diagnostic(
  code: DiagnosticCode,
  severity: DiagnosticSeverity,
  path: string,
  message: string,
): Diagnostic {
  return { code, severity, path, message };
}
