// @linkerframe/renderer-flutter —— IR + 设计令牌 → 可运行的 Flutter 工程（Dart 源码）。
//
// 这是「代码生成器」而不是运行时解释器：生成的工程可以直接 `flutter run`，
// 不依赖 Node、不依赖 LinkerFrame 运行时。

export type { FlutterNodeStatus } from './coverage.ts';
export { FLUTTER_NODE_SUPPORT, flutterNodeSupport } from './coverage.ts';
export type { FlutterPageOptions } from './page.ts';
export { collectKinds, emitPage, themeUsesTokenColors } from './page.ts';
export type { FlutterProjectOptions, GeneratedFile } from './project.ts';
export { flutterProjectName, generateFlutterProject } from './project.ts';
export { emitTheme } from './theme.ts';
export { emitI18n } from './i18n.ts';
