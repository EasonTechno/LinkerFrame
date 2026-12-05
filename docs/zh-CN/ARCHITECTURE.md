<div align="center">

<img src="../../assets/architecture.svg" alt="LinkerFrame 架构总览" width="100%" />

# LinkerFrame · 架构与设计决策

**写一次后端页面逻辑，编译出 React · Vue 多端 UI。设计令牌永不丢失。**（Flutter / SwiftUI 为路线图目标，当前未实现）

<p><a href="../ARCHITECTURE.md">English</a> · <b>简体中文</b></p>

</div>

---

## 1. 问题陈述

传统软件里，一个后端对应一个前端，二者用 REST 临时粘合。由此产生两类不可逆的损耗：

- **换前端框架（Rust → Flutter）→ 整个项目重写。** 页面结构、交互、样式全部锁死在某一套前端技术栈里。
- **换后端 → 设计令牌丢失。** 颜色、圆角、间距散落在前端各处硬编码，后端一换，视觉语义无从对应。

根因是同一个：**「页面长什么样」这件事，没有一份与技术栈无关的权威描述。**

LinkerFrame 的解法，是在后端与前端之间插入一层**语言无关、渲染器无关的页面描述中间层（Page Spec / IR）**，让「页面逻辑」与「页面渲染」彻底解耦。

---

## 2. 分层架构

```
┌──────────────────────────────────────────────────────────────┐
│  Backend Logic            TypeScript · Go · Rust · …          │  ← 开发者只写这一层
│  数据 + 布局 + 交互意图                                        │
└───────────────────────────────┬──────────────────────────────┘
                                │  PageDefinition（声明式 UI 树）
┌───────────────────────────────▼──────────────────────────────┐
│  Compiler           规范化 · 补默认值 · 稳定 id · 校验         │
│                     校验结构 · 校验 i18n                       │
└───────────────────────────────┬──────────────────────────────┘
                                │
┌───────────────────────────────▼──────────────────────────────┐
│  Page Spec · IR           语言无关 / 渲染器无关 · 唯一可信来源  │  ← 核心契约
└───────────────┬───────────────────────────────┬──────────────┘
                │                               │
┌───────────────▼─────────────┐   ┌─────────────▼──────────────┐
│  Token Engine               │   │  Renderer ABI              │
│  DTCG 设计令牌 · 后端掌控     │   │  IR → 真实 UI 的适配接口    │
└───────────────┬─────────────┘   └─────────────┬──────────────┘
                │                               │
                └───────────────┬───────────────┘
                                ▼
        ┌──────────┬──────────┬──────────┬──────────┐
        │  React   │   Vue    │ Flutter  │ SwiftUI  │   ← 任意扩展
        └──────────┴──────────┴──────────┴──────────┘
```

三条不变式，是整套架构的支点：

| 不变式 | 含义 |
|:--|:--|
| **换后端 = 换一份输入** | 任何语言只要产出同一份 IR，下游完全不变 |
| **换前端 = 换一个渲染器** | 任何前端只要实现 Renderer ABI，上游完全不变 |
| **IR 与令牌始终不变** | 它们是唯一可信来源，是架构里最稳定的部分 |

---

### 2.1 包结构与构建

仓库是 npm workspaces monorepo（`packages/*`）。每个包都可独立安装，发布预构建 ESM 与类型声明，同时保持源码可直接在 Node 24 上运行。

| 包 | 职责 | 依赖 |
|:--|:--|:--|
| `@linkerframe/core` | IR 类型、编译器、令牌引擎 | — |
| `@linkerframe/renderer-shared` | IR → 渲染树遍历、渲染期 i18n | core |
| `@linkerframe/runtime` | 内存路由、signal 状态树、action 归约、能力校验 | core |
| `@linkerframe/renderer-web` | 渲染树 → HTML 字符串 | core、renderer-shared |
| `@linkerframe/renderer-react` | 渲染树 → React 元素 + 字符串 SSR | core、renderer-shared |
| `@linkerframe/renderer-vue` | 渲染树 → Vue VNode + 字符串 SSR | core、renderer-shared |
| `linkerframe`（CLI） | `build` / `render`、参数解析 | core、renderer-web、renderer-react、renderer-vue |

```text
core ─┬─► renderer-shared ─┬─► renderer-web ───┐
      │                    ├─► renderer-react ─┤
      │                    └─► renderer-vue ───┤
      ├─► renderer-web ────────────────────────┤
      ├─► renderer-react ──────────────────────┤
      └─► renderer-vue ────────────────────────┤
                                               └─► cli (linkerframe) ─► core
```

每个包都有自己的 `package.json`（`type: module`、`exports` 含 `types` + `import`、`files: ["dist"]`）与 `tsconfig.json`。`npm run build` 把每个包编译到 `dist/*.js` + `dist/*.d.ts`。

构建受两条约束：

- **源码保持可直接执行。** 包之间通过仓库相对的 `.ts` 路径互相导入，因此 `node demo/run.ts` 与 `node --test` 在 Node 24 上无需构建即可直接跑源码。
- **发布产物必须自包含。** tarball 只带 `dist/`，其中的跨包导入必须是 npm 包名。构建按依赖顺序为每个包准备一份 staging 副本，把跨包导入改写为 `@linkerframe/*`；TypeScript 的 `rewriteRelativeImportExtensions` 把包内 `.ts` 说明符改成 `.js`，构建后处理再修正声明文件（声明文件会保留 `.ts`）并校验没有源码路径残留。

engines 按入口区分：仓库（源码路径）要求 Node `>=24`；发布包声明 Node `>=20`，因为 `dist/*.js` 是普通 ESM。CI 在 Node 24 上跑 typecheck/lint/test/build，并重新打包全部包、安装进空的 Node 22 项目、从 `dist` 运行 CLI（`.github/workflows/ci.yml` 的 `test` 与 `pack-install` job）。发布使用 Changesets：`npx changeset` 记录变更、`npm run version-packages` 升版本、`npm run release` 在提供 npm token 后发布。

---

## 3. Page Spec (IR)：页面的词汇表

IR 是一棵声明式 UI 树，定义在 [`packages/core/src/spec.ts`](../../packages/core/src/spec.ts)。它是「页面」的全部词汇 —— 超出这套词汇的表达，就是当前版本的能力边界。

节点联合类型（简化；文本字段类型为 `LocalizedText = string | { t: string }`）：

```ts
export type LocalizedText = string | { t: string };

export type UINode =
  | { kind: 'screen';   title: LocalizedText; children: UINode[] }
  | { kind: 'header';   title: LocalizedText; subtitle?: LocalizedText; avatar?: boolean }
  | { kind: 'text';     text: LocalizedText; variant?: TextVariant }
  | { kind: 'statGrid'; columns?: number; items: StatItem[] }
  | { kind: 'list';     items: ListItem[] }
  | { kind: 'card';     title?: LocalizedText; children: UINode[] }
  | { kind: 'row';      children: UINode[]; align?: 'start' | 'center' | 'between' }
  | { kind: 'button';   label: LocalizedText; action: string; intent?: ButtonIntent }
  | { kind: 'divider' }
  | { kind: 'spacer';   size?: number };
```

每个节点都可携带三个通用字段：

- `id?` —— 稳定 id（编译期分配，见 §4）；
- `tone?` —— **语义色调**（`brand` / `accent` / `success` / `warn` / `danger` / `neutral`），由令牌解析成色值，节点自身从不写死颜色；
- `gap?` —— 间距倍数（乘以 `token.space.unit`）。

后端「页面逻辑」的返回值是一个 `PageDefinition`：

```ts
export interface PageDefinition {
  route: string;                    // 例如 "dashboard"
  theme?: string;                   // 用哪套令牌主题（backend-controlled）
  root: UINode;                     // 根节点，必须是 screen
  data?: Record<string, unknown>;   // 后端数据快照，便于审计 / 回放
  i18n?: {                          // 可选：语言无关的文案表
    defaultLocale: string;
    locales: Record<string, Record<string, string>>;
  };
}
```

> **为什么是声明式树而不是模板字符串？** 树可以被程序化校验、比对、增量 patch、跨语言序列化；模板字符串不能。IR 的结构化，是后续所有能力（稳定 id、远程热更新、多渲染器一致性）的前提。

---

## 4. Compiler：从逻辑到规范化 IR

实现见 [`packages/core/src/compile.ts`](../../packages/core/src/compile.ts)。它输出 `CompiledPage`：

```ts
export interface CompiledPage {
  irVersion: 1;        // IR 契约版本，编译产物必须携带
  route: string;
  theme: ThemeTokens;
  spec: UINode;        // 已规范化（含稳定 id）
  nodeCount: number;
  createdAt: string;
  i18n?: I18nConfig;   // key + messages 表；绝不解析成某一种语言
}
```

1. **校验结构**：`page.root` 必须存在且 `kind === 'screen'`，否则抛错。IR 的根永远是整页。
2. **校验 i18n**：`defaultLocale` 必须存在于 `locales`；每个 `{ t: 'key' }` 引用必须在默认语言中存在。错误带节点路径（如 `root.children[0] (header).title`），绝不静默降级。
3. **规范化**：递归遍历，为缺省 `id` 的节点分配**稳定 id**，格式为 `${父id}.${kind}.${序号}`，例如 `dashboard.screen.1.card.3.statGrid.4`。
4. **装载令牌**：按 `page.theme` 取 `ThemeTokens`（缺省回落 `brand`）。
5. **审计**：统计 `nodeCount`、记录 `createdAt`，让每次编译产物可复现、可版本化、可审计。

**稳定 id 为什么重要？** 因为它是增量更新与远程 patch 的锚点：同一份页面逻辑，只要结构不变，节点的 id 就不变；客户端可以据此只替换变化的子树，而不必整页重绘。这是未来 SDUI 热更新的地基。

> **确定性**：给定相同的输入与相同的编译顺序，`compile()` 产出相同的 IR 结构。这是 LinkerFrame 相对「AI 生成 UI」的护城河 —— 可复现，而非每次都不一样。

---

## 5. Token Engine：设计令牌是一等公民

实现见 [`packages/core/src/tokens.ts`](../../packages/core/src/tokens.ts)。令牌分四组：

```ts
export interface ThemeTokens {
  name: string;
  color: { bg; surface; surfaceAlt; border; text; textMuted;
           brand; accent; success; warn; danger; onBrand };
  radius: { sm; md; lg; pill };
  space: { unit: number };          // 间距基准单位（当前为 4）
  font:   { display; body; mono };
  shadow: { card };
}
```

内置四套主题：`brand`（默认深色品牌）、`light`、`dark`、`neon`。渲染器**只认语义**，通过两个函数解引用：

```ts
toneColor(theme, 'success')  // 语义 → 具体色值
sp(theme, 4)                 // 间距倍数 → "16px"
```

**这就是「换后端不会丢失设计令牌」的机制保证**：令牌属于后端产出的一部分，随 IR 一起下发；渲染器没有任何硬编码色值可以「丢」。换一套后端，只要它产出同一套语义令牌，视觉语义就完全不漂移。

---

## 6. i18n：语言在渲染时才决定

实现见 [`packages/renderer-shared/src/i18n.ts`](../../packages/renderer-shared/src/i18n.ts)。

IR 始终保持语言无关。文本字段既可以是普通字符串，也可以是引用：

```ts
{ kind: 'button', label: { t: 'dashboard.export' }, action: 'export' }
```

编译产物保留 **key + messages 表**，绝不把文案解析成具体语言：

```jsonc
{
  "irVersion": 1,
  "spec": { "kind": "screen", "title": { "t": "dashboard.title" } },
  "i18n": {
    "defaultLocale": "en",
    "locales": {
      "en": { "dashboard.title": "Operations Overview", "dashboard.export": "Export report" },
      "zh-CN": { "dashboard.title": "运营总览", "dashboard.export": "导出报表" }
    }
  }
}
```

### 6.1 解析规则

`resolveText(value, page, locale)`：

1. 普通字符串原样返回（向后兼容）；
2. `{ t: 'key' }` 按 `请求 locale → defaultLocale` 回退；
3. 两种语言都没有该 key 时**抛错**，绝不返回空字符串。错误会指出 key、请求 locale 与回退 locale。

未传 locale 时，渲染器使用 `ir.i18n.defaultLocale`；页面没有 `i18n` 时使用 `en`。

### 6.2 编译期校验，渲染期报错

- `compile()` 会拒绝不在 `locales` 中的 `defaultLocale`、默认语言里缺失的 key，以及未定义 `i18n` 却使用 key 引用的页面；错误信息带节点路径。
- 渲染器会拒绝请求 locale 及其默认回退都缺失的 key。这是刻意设计：缺翻译是必须暴露的 bug，而不是线上的空白。

### 6.3 一份 IR，多语言

locale 是渲染期选项：

```ts
renderPage(page, { locale: 'zh-CN' });            // Web
renderToStaticMarkup(page, { locale: 'zh-CN' });  // React
renderToString(page, { locale: 'zh-CN' });        // Vue
```

CLI 暴露同一个开关：`linkerframe build|render … --locale <tag>`。未知 locale 退出码为 2，并列出可用语言（`en | zh-CN`）。同一份 IR + 同一 locale，在三个渲染器中输出的文案完全一致（由一致性测试覆盖）。

---

## 7. Renderer ABI：IR → 渲染树 → 目标格式

「渲染器」是一个把 `(IR, ThemeTokens)` 变成真实 UI 的适配器。为了避免三个渲染器各写一遍遍历与样式计算，ABI 拆成两层：

```
IR 节点 ──renderer-shared──► 渲染树 RElement ──各渲染器──► HTML / React Element / Vue VNode
```

### 7.1 共享层：IR → 渲染树

实现见 [`packages/renderer-shared/src/tree.ts`](../../packages/renderer-shared/src/tree.ts)。它只做一次穷尽遍历，产出与框架无关的纯数据：

```ts
interface RElement {
  tag: string;                        // 'div' | 'button' | 'span' …
  attrs: Record<string, string>;      // data-lf-id / data-lf-action / data-lf-route …
  style: Record<string, string>;      // 由 ThemeTokens 计算出的内联样式
  children: (RElement | string)[];
}

buildElement(node, theme, context?)   // 单个节点（context 携带 page + locale）
buildPage(page, options?)             // 整页（含 route/theme 元信息）
collectIds(tree)                      // 测试 / 调试
```

不变式：

- **颜色只来自语义**：所有色值经 `toneColor(theme, tone)` 解析，间距经 `sp(theme, n)`，共享层没有任何硬编码色值；
- **id 原样透传**：每个 IR 节点的 `id` 写成 `data-lf-id`，React / Vue 同样保留，供增量更新定位；
- **文案只解析一次**：`LocalizedText` 字段统一经共享的 `resolveText()` 用页面 `i18n` 表与渲染期 locale 解析；渲染器本身完全不知道 locale 的存在；
- **穷尽 switch**：未知 `kind` 直接抛错（`const _exhaustive: never`），新增节点类型时 TypeScript 编译期强制补全。

### 7.2 三个渲染器只负责序列化

| 渲染器 | 实现 | 对外接口 | 产物 |
|:--|:--|:--|:--|
| Web | [`renderer-web`](../../packages/renderer-web/src/index.ts) | `renderNode` / `renderPage` / `renderDocument` | HTML 字符串 |
| React | [`renderer-react`](../../packages/renderer-react/src/index.ts) | `createNodeView(createElement?, options?)` / `renderPage` / `renderToStaticMarkup` | React 元素 / HTML |
| Vue | [`renderer-vue`](../../packages/renderer-vue/src/index.ts) | `createNodeView(h?, options?)` / `renderPage` / `renderToString` | Vue VNode / HTML |

- React 渲染器把 kebab-case style 转成 camelCase，`createNodeView` 默认使用内置的、与 React 元素同形的 `createElement`；真实项目可注入 `React.createElement`。`renderToStaticMarkup()` 是零依赖字符串 SSR。
- Vue 渲染器把渲染树交给 `h()`，默认 `h()` 产出 `{ type, props, children }` 普通对象；真实项目可注入 Vue 的 `h`。`renderToString()` 是最小 SSR 序列化器，用于测试。
- Web 渲染器直接用 `serialize()` 把渲染树写成 HTML。

**一致性是可测试的**：三个渲染器消费同一份 IR，输出的元素数、`data-lf-id` 序列、甚至 HTML 文本必须完全相同（见 `tests/renderers.test.ts` 与 `tests/i18n.test.ts`）。这正是 ABI 的价值——渲染器之间互不感知，IR 与渲染树是它们唯一的共同语言。

### 7.3 安全与业务边界

- **XSS 安全**：所有文本与属性值经共享的 `escapeHtml()` 转义（`& < > "`）。
- **零业务**：渲染器不认识「收入」「用户」这些词，只认识 `statGrid` / `list` / `button`；业务语义全部留在 IR 里。

---

## 8. 端到端数据流

以 `node demo/run.ts` 为例（[`demo/run.ts`](../../demo/run.ts)）：

```
demo/backend/pages/dashboard.ts   ← 后端页面逻辑（只写逻辑，不写 UI）
        │  dashboard() → PageDefinition（含 en / zh-CN 文案表）
        ▼
compile(page)                     ← 规范化 + 确定性稳定 id + 令牌 + i18n 校验
        │  → CompiledPage { irVersion, spec, theme, nodeCount, i18n }
        ├──────────────► demo/web/page.ir.json    （IR 审计快照，语言无关）
        │
        ├─ buildPage(page, { locale }) ─► 渲染树（renderer-shared，一次遍历）
        │        │
        │        ├─ renderer-web  ─► demo/web/preview.html
        │        ├─ renderer-react ─► demo/web/react/preview.html   (+ App.ts 组件源码)
        │        └─ renderer-vue  ─► demo/web/vue/preview.html     (+ App.ts 组件源码)
        │
        └─ 对 locale zh-CN 重复 ─► demo/web/zh-CN/…
        ▼
   parity 校验：同一 locale 下，三个渲染器的节点数与 data-lf-id 序列必须一致；
                 跨 locale，节点数必须一致。
```

示例页面编译结果：`route = dashboard`，`theme = brand`，`nodes = 10`，`locales = en（默认）· zh-CN`。把 `dashboard.ts` 里的 `theme: 'brand'` 改成 `'light'` / `'dark'` / `'neon'` 并重跑，IR 结构不变、视觉焕然一新 —— 这正是令牌与结构解耦的直接体现。改变 `--locale`，文案随之变化而结构与 id 完全不变 —— 这正是 IR 与语言解耦的直接体现。

`linkerframe` CLI 复用同一链路：`build` 输出 IR JSON；`render --to web|react|vue [--locale <tag>]` 分别输出 HTML 或可运行的组件源码（见 [`packages/cli/src/index.ts`](../../packages/cli/src/index.ts)）。

---

## 9. 设计决策与权衡

| 决策 | 选择 | 理由 / 权衡 |
|:--|:--|:--|
| IR 形态 | 声明式 JSON 树 | 可校验、可 patch、可跨语言序列化；代价是表达力受限于词汇表 |
| 令牌归属 | 后端一等公民 | 保证多端一致、换后端不漂移；代价是后端需理解设计语义 |
| 节点 id | 编译期稳定分配 | 支撑增量更新与远程热更新；依赖「结构稳定」这一约束 |
| 渲染器契约 | 穷尽 switch + `never` 兜底 | 编译期强制覆盖所有节点类型，杜绝静默漏渲染 |
| i18n 存储 | IR 存 key + messages，渲染期解析 | 一份 IR 可渲染任意语言；代价是缺 key 必须显式处理 |
| Demo 运行时 | Node 24 原生执行 TS | 零构建、零依赖即可跑通全链路，降低上手门槛 |
| 文本输出 | 全量 `esc()` 转义 | 在渲染边界杜绝 XSS，业务侧无需关心 |

**已知边界（诚实声明）**：

- **表达力天花板**：IR 是封闭词汇表，复杂自定义交互需要扩展节点类型或提供「逃生舱」。
- **多端一致性 ≠ 像素级相等**：不同平台的字体度量、系统控件存在天然差异，LinkerFrame 保证的是**令牌与布局语义一致**，而非逐像素相同。
- **性能**：结构化 IR 的遍历渲染需要合理的 diff / 缓存策略，超大页面是后续优化重点。
- **i18n 运行时成本**：文案按渲染解析。当前开销可忽略；按 locale 缓存已解析的渲染树是显而易见的下一步。

---

## 10. 契约与版本

IR 与令牌是可依赖的契约：每个产物携带版本，每类失败都是类型化诊断，schema 由类型源生成而非手工维护。

### 10.1 生成的 JSON Schema

`packages/core/schema/ir.schema.json` 是 JSON Schema 2020-12，由 `packages/core/scripts/generate-schema.mjs` 生成。根类型是 `IRArtifact`（`packages/core/src/ir.ts`）；脚本使用 TypeScript 类型检查器，因此导入类型（`ThemeTokens`、`I18nConfig`）、联合（`LocalizedText`、`Tone`）、交叉（`NodeBase & {…}`）以及递归的 `UINode` 都会自动转成 `$defs`/`$ref`。同一份 schema 还输出为 `src/ir-schema.generated.ts`，供 `validateIR()` 运行时解释 —— 设计时与运行时只有一个真相源。

`validateIR(ir)` 返回 `{ ok, diagnostics }`，从不抛错；`npm run schema:check` 在提交的 schema 过期时失败。

### 10.2 版本与迁移

`IR_VERSION`（当前为 `1`）会写进每个编译产物。`migrateIR(ir)` 按注册表顺序执行迁移：

- 缺少 `irVersion` 的产物视为历史 v0，升级到 v1；
- 过旧且没有迁移路径 → `IRMigrationError` / `LF3102`；
- 高于当前支持的版本 → `IRMigrationError` / `LF3103`，错误携带 `supportedVersions`。

迁移结果会再次校验，因此迁移不可能悄悄产出非法 IR。

### 10.3 把诊断作为错误契约

`Diagnostic { code, severity, path, message }` 由编译器、schema 校验、DTCG 导入与对比度检查共用。`code` 是稳定 API；`path` 指向节点（如 `dashboard.children[0].title`），而不是日志行。编译器收集全部错误后一次性抛出 `CompileError`；CLI 默认打印可读文本，`--format json` 输出 JSON。对比度不足是 `warning`，永不阻塞编译。

### 10.4 DTCG 与可访问性

`importDTCG()` / `exportDTCG()` 实现 W3C DTCG 结构（`$value`、`$type`、组嵌套、`$description`、`$extensions`）。alias 是整值引用，递归解析并检测循环。`$extensions["com.linkerframe.theme"]` 携带 `name` 与 `extends`，因此 DTCG 文档可继承内置主题、只覆盖变化部分。`contrastRatio()` / `checkContrast()` 使用 WCAG 2.x 公式（黑白 = 21:1），并把不足的语义组合暴露为 `LF4001` warning。

---

## 11. 事件与运行时

当节点能「做事」，页面就变成了应用。IR 只表达意图，不表达行为：

```ts
interface Action {
  type: 'submit' | 'navigate' | 'call' | 'set' | 'open';
  target: string;
  payload?: Record<string, unknown>;
}

interface NodeEvents {
  press?: Action; change?: Action; submit?: Action; focus?: Action; blur?: Action;
}

{ kind: 'button', label: '详情', action: 'details',
  on: { press: { type: 'navigate', target: '/detail/A-1001' } } }
```

### 11.1 渲染器绑定真实 handler

共享渲染树为每个事件保留两份等价表示：`data-lf-on-<event>` 属性（Action 的 JSON，供静态 HTML 委托）与 `actions` 映射（供框架渲染器原生绑定）。两者同源，所以三端 SSR 产物仍逐字节一致。

| 渲染器 | 绑定方式 | 宿主调用 |
|:--|:--|:--|
| Web | `renderDocument` 注入的委托脚本 | `window.__linkerframeHost.dispatch(action)`（无宿主时退化为 hash 路由） |
| React | 真实 `onClick` / `onChange` / `onSubmit` props | `dispatch(action)` |
| Vue | `onClick` / `onSubmit` props（即 `@click` / `@submit`） | `dispatch(action)` |

表单提交会把 DOM 字段值合并进 `payload.fields` 再分发，因此 `submit` action 一定携带表单数据。

### 11.2 LinkerHost 契约

渲染器只依赖这一个接口：

```ts
interface LinkerHost {
  dispatch(action: Action): unknown;
  navigate(route: string, params?: Record<string, string>): unknown;
  call(name: string, payload?: Record<string, unknown>): unknown;
  set(path: string, value: unknown): void;
  getState(): Record<string, unknown>;
}
```

`@linkerframe/runtime` 是默认实现，可整体替换（Redux / Vuex / 真实 history 路由），渲染器无需改动。

### 11.3 路由、状态、副作用、生命周期、持久化

- **路由** — `createRouter({ routes, initial })`。路由是 `path → page 工厂`；`:param` 段与查询串变成 `RouteContext`；`navigate` 压入返回栈，`back()` 出栈。
- **状态** — `createStore(initial)` 暴露 `get` / `set` / `update` / `subscribe` / `snapshot`，路径语法 `a.b[0].c`。`set` 自动补全中间层级；`subscribe` 按路径祖先关系过滤。
- **副作用** — `call` 查找通过 `host.register(name, handler)` 注册的处理器。调用异步且可取消：对同一 handler 发起新调用会中止上一次的 `ctx.signal`。状态迁移（`loading → success | error | cancelled`）可通过 `host.onCall` 观察。
- **生命周期** — `PageDefinition.lifecycle = { onMount, onUnmount, onFocus }`；路由变化时宿主先触发 `onUnmount` 再触发 `onFocus`。
- **持久化** — 宿主接收注入的 `StorageAdapter`，绝不直接碰 `localStorage`。`persist()` / `hydrate()` 让状态树往返（可用 `persistPaths` 限定范围）。

---

## 12. 扩展机制

### 12.1 native 逃生口

任意节点都可写成 `{ kind: 'native', name, props }`。共享层渲染带 `data-lf-native` 与 `data-lf-props` 的虚线占位；Web 渲染器只警告一次。React / Vue 接受组件注册表：

```ts
const NodeView = createNodeView(React.createElement, {
  components: { DeliveryMap: MyMapComponent },
});
```

### 12.2 能力清单

应用声明 `call` 可以触及的能力。运行时拒绝未声明的能力（`LF6001`）与不在白名单内的网络目标（`LF6002`）。只有命名空间属于已声明能力的 `call`（`network.*`、`storage.*`、`camera.*` 等）才会被校验，`orders.create` 这类普通 handler 不受影响。

```ts
capabilities: {
  network: { hosts: ['api.example.com'] },
  storage: true, notifications: false, clipboard: false, camera: false, webview: false,
}
```

### 12.3 第三方如何注册自定义节点

1. 在 `packages/core/src/spec.ts` 的 `UINode` 联合里加入 kind，并运行 `npm run schema`。
2. 在 `renderKind()`（`packages/renderer-shared/src/tree.ts`）加一个 `case`；穷尽检查 `never` 会强制你补上。
3. 框架特有渲染优先用 `components` 注册，而不是新增 IR 节点。

---

## 13. 路线图

- [x] Page Spec (IR) 类型系统 + 稳定 id
- [x] Compiler（规范化 / 校验 / 令牌装载 / i18n 校验）
- [x] Token Engine（四套主题）
- [x] Web 渲染器 + 可跑 Demo
- [x] React / Vue 渲染器适配层
- [x] CLI（`linkerframe build` / `render --to <target>` / `--locale`）
- [x] 框架级 i18n（渲染期 locale 解析）
- [x] 可安装 npm 包（workspaces、`dist/*.js` + `dist/*.d.ts`）与 CI（`test` + `pack-install`）
- [x] Changesets 发布流程（发布需要 npm token）
- [x] IR JSON Schema（生成式）+ `validateIR` / `migrateIR`
- [x] 聚合诊断与稳定错误码 + CLI `--format json`
- [x] DTCG 导入导出、alias、主题 `extends`、对比度检查
- [x] 组件词汇表（46 节点）+ 事件协议 + `@linkerframe/runtime`
- [x] native 逃生口、能力清单、CLI `validate` / `dev`、多页 demo
- [ ] Flutter / SwiftUI 渲染器 —— **未实现**
- [ ] Go / Rust 后端 SDK（产出同一 IR）
- [ ] 远程 patch / SDUI 热更新

---

<div align="center">
<br/>
<img src="../../assets/logo.svg" alt="LinkerFrame" width="48" />
<br/>
<sub><b>the frontend is a compilation target, not a rewrite.</b></sub>
</div>
