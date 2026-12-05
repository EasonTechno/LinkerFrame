// LinkerFrame Core —— 公共出口
export type {
  IRVersion,
  TextRef,
  LocalizedText,
  BindRef,
  BindableText,
  BindableNumber,
  BindableBoolean,
  BindableValue,
  I18nConfig,
  Tone,
  TextVariant,
  ButtonIntent,
  ActionType,
  Action,
  EventName,
  NodeEvents,
  LifecycleHooks,
  Dispatch,
  NetworkCapability,
  CapabilityDeclaration,
  CapabilityName,
  StatItem,
  ListItem,
  Option,
  TabItem,
  BreadcrumbItem,
  TableColumn,
  ChartPoint,
  SafeEdge,
  InputType,
  ChartType,
  StackAlign,
  FlexAlign,
  FlexJustify,
  UINode,
  PageDefinition,
} from './spec.ts';
export { IR_VERSION } from './spec.ts';

export type {
  CancelSignal,
  StorageAdapter,
  CallContext,
  CallHandler,
  LinkerHost,
} from './host.ts';

export type { Diagnostic, DiagnosticCode, DiagnosticSeverity } from './diagnostics.ts';
export {
  DiagnosticCodes,
  DiagnosticError,
  diagnostic,
  formatDiagnostic,
  formatDiagnostics,
} from './diagnostics.ts';

export type { IRArtifact, IRValidationResult } from './ir.ts';
export {
  IRMigrationError,
  SUPPORTED_IR_VERSIONS,
  migrateIR,
  validateIR,
} from './ir.ts';

export type { ThemeTokens } from './tokens.ts';
export { themes, getTheme, toneColor, sp } from './tokens.ts';

export type { DTCGDocument, DTCGToken, ImportDTCGOptions } from './dtcg.ts';
export { DTCGError, exportDTCG, extendTheme, importDTCG } from './dtcg.ts';

export type { ContrastLevel, ContrastOptions } from './contrast.ts';
export { checkContrast, contrastRatio } from './contrast.ts';

export type { CompiledPage } from './compile.ts';
export { CompileError, compile } from './compile.ts';

export const VERSION = '0.1.0';
