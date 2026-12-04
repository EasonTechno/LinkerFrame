// LinkerFrame Core —— 公共出口
export type {
  IRVersion,
  TextRef,
  LocalizedText,
  I18nConfig,
  Tone,
  TextVariant,
  ButtonIntent,
  StatItem,
  ListItem,
  UINode,
  PageDefinition,
} from './spec.ts';
export { IR_VERSION } from './spec.ts';

export type { ThemeTokens } from './tokens.ts';
export { themes, getTheme, toneColor, sp } from './tokens.ts';

export type { CompiledPage } from './compile.ts';
export { compile } from './compile.ts';

export const VERSION = '0.1.0';
