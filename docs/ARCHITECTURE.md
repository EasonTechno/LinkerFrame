<div align="center">

<img src="../assets/architecture.svg" alt="LinkerFrame 架构总览" width="100%" />

# LinkerFrame · 架构与设计决策

**写一次后端页面逻辑，编译出 React · Vue 多端 UI。设计令牌永不丢失。**（Flutter / SwiftUI 为路线图目标，当前未实现）

</div>

---

## 1. 问题陈述

传统软件里，一个后端对应一个前端，二者用 REST 临时粘合。由此产生两类不可逆的损耗：

- **换前端框架（Rust → Flutter）→ 整个项目重写。** 页面结构、交互、样式全部锁死在某一套前端技术栈里。
- **换后端 → 设计令牌丢失。** 颜色、圆角、间距散落在前端各处硬编码，后端一换，视觉语义无从对应。

根因是同一个：**"页面长什么样"这件事，没有一份与技术栈无关的权威描述。**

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
│  Compiler                 规范化 · 补默认值 · 稳定 id · 校验    │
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

## 3. Page Spec (IR)：页面的词汇表

IR 是一棵声明式 UI 树，定义在 [`packages/core/src/spec.ts`](../packages/core/src/spec.ts)。它是「页面」的全部词汇 —— 超出这套词汇的表达，就是当前版本的能力边界。

节点联合类型（简化）：

```ts
export type UINode =
  | { kind: 'screen';   title: string; children: UINode[] }
  | { kind: 'header';   title: string; subtitle?: string; avatar?: boolean }
  | { kind: 'text';     text: string; variant?: TextVariant }
  | { kind: 'statGrid'; columns?: number; items: StatItem[] }
  | { kind: 'list';     items: ListItem[] }
  | { kind: 'card';     title?: string; children: UINode[] }
  | { kind: 'row';      children: UINode[]; align?: 'start' | 'center' | 'between' }
  | { kind: 'button';   label: string; action: string; intent?: ButtonIntent }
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
}
```

> **为什么是声明式树而不是模板字符串？** 树可以被程序化校验、比对、增量 patch、跨语言序列化；模板字符串不能。IR 的结构化，是后续所有能力（稳定 id、远程热更新、多渲染器一致性）的前提。

---

## 4. Compiler：从逻辑到规范化 IR

实现见 [`packages/core/src/compile.ts`](../packages/core/src/compile.ts)。它做四件事，输出 `CompiledPage`：

```ts
export interface CompiledPage {
  route: string;
  theme: ThemeTokens;
  spec: UINode;        // 已规范化（含稳定 id）
  nodeCount: number;
  createdAt: string;
}
```

1. **校验**：`page.root` 必须存在且 `kind === 'screen'`，否则抛错。IR 的根永远是整页。
2. **规范化**：递归遍历，为缺省 `id` 的节点分配**稳定 id**，格式为 `${父id}.${kind}.${自增序号}`，例如 `dashboard.screen.1.card.3.statGrid.4`。
3. **装载令牌**：按 `page.theme` 取 `ThemeTokens`（缺省回落 `brand`）。
4. **审计**：统计 `nodeCount`、记录 `createdAt`，让每次编译产物可复现、可版本化、可审计。

**稳定 id 为什么重要？** 因为它是增量更新与远程 patch 的锚点：同一份页面逻辑，只要结构不变，节点的 id 就不变；客户端可以据此只替换变化的子树，而不必整页重绘。这是未来 SDUI 热更新的地基。

> **确定性**：给定相同的输入与相同的编译顺序，`compile()` 产出相同的 IR 结构。这是 LinkerFrame 相对「AI 生成 UI」的护城河 —— 可复现，而非每次都不一样。

---

## 5. Token Engine：设计令牌是一等公民

实现见 [`packages/core/src/tokens.ts`](../packages/core/src/tokens.ts)。令牌分四组：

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

## 6. Renderer ABI：IR → 渲染树 → 目标格式

「渲染器」是一个把 `(IR, ThemeTokens)` 变成真实 UI 的适配器。为了避免三个渲染器各写一遍遍历与样式计算，ABI 拆成两层：

```
IR 节点 ──renderer-shared──► 渲染树 RElement ──各渲染器──► HTML / React Element / Vue VNode
```

### 6.1 共享层：IR → 渲染树

实现见 [`packages/renderer-shared/src/tree.ts`](../packages/renderer-shared/src/tree.ts)。它只做一次穷尽遍历，产出与框架无关的纯数据：

```ts
interface RElement {
  tag: string;                        // 'div' | 'button' | 'span' …
  attrs: Record<string, string>;      // data-lf-id / data-lf-action / data-lf-route …
  style: Record<string, string>;      // 由 ThemeTokens 计算出的内联样式
  children: (RElement | string)[];
}

buildElement(node: UINode, theme: ThemeTokens): RElement   // 单个节点
buildPage(page: CompiledPage): RElement                    // 整页（含 route/theme 元信息）
collectIds(tree: RElement): string[]                       // 测试 / 调试
```

不变式：

- **颜色只来自语义**：所有色值经 `toneColor(theme, tone)` 解析，间距经 `sp(theme, n)`，共享层没有任何硬编码色值；
- **id 原样透传**：每个 IR 节点的 `id` 写成 `data-lf-id`，React / Vue 同样保留，供增量更新定位；
- **穷尽 switch**：未知 `kind` 直接抛错（`const _exhaustive: never`），新增节点类型时 TypeScript 编译期强制补全。

### 6.2 三个渲染器只负责序列化

| 渲染器 | 实现 | 对外接口 | 产物 |
|:--|:--|:--|:--|
| Web | [`renderer-web`](../packages/renderer-web/src/index.ts) | `renderNode` / `renderPage` / `renderDocument` | HTML 字符串 |
| React | [`renderer-react`](../packages/renderer-react/src/index.ts) | `createNodeView(createElement?)` / `renderPage` / `renderToStaticMarkup` | React 元素 / HTML |
| Vue | [`renderer-vue`](../packages/renderer-vue/src/index.ts) | `createNodeView(h?)` / `renderPage(h?)` / `renderToString` | Vue VNode / HTML |

- React 渲染器把 kebab-case style 转成 camelCase，`createNodeView` 默认使用内置的、与 React 元素同形的 `createElement`；真实项目可注入 `React.createElement`。`renderToStaticMarkup()` 是零依赖字符串 SSR。
- Vue 渲染器把渲染树交给 `h()`，默认 `h()` 产出 `{ type, props, children }` 普通对象；真实项目可注入 Vue 的 `h`。`renderToString()` 是最小 SSR 序列化器，用于测试。
- Web 渲染器直接用 `serialize()` 把渲染树写成 HTML。

**一致性是可测试的**：三个渲染器消费同一份 IR，输出的元素数、`data-lf-id` 序列、甚至 HTML 文本必须完全相同（见 `tests/renderers.test.ts`）。这正是 ABI 的价值——渲染器之间互不感知，IR 与渲染树是它们唯一的共同语言。

### 6.3 安全与业务边界

- **XSS 安全**：所有文本与属性值经共享的 `escapeHtml()` 转义（`& < > "`）。
- **零业务**：渲染器不认识「收入」「用户」这些词，只认识 `statGrid` / `list` / `button`；业务语义全部留在 IR 里。

---

## 7. 端到端数据流

以 `node demo/run.ts` 为例（[`demo/run.ts`](../demo/run.ts)）：

```
demo/backend/pages/dashboard.ts   ← 后端页面逻辑（只写逻辑，不写 UI）
        │  dashboard() → PageDefinition
        ▼
compile(page)                     ← 规范化 + 确定性稳定 id + 装载令牌
        │  → CompiledPage { spec, theme, nodeCount }
        ├──────────────► demo/web/page.ir.json    （IR 审计快照）
        │
        ├─ buildPage() ─► 渲染树（renderer-shared，一次遍历）
        │        │
        │        ├─ renderer-web  ─► demo/web/preview.html
        │        ├─ renderer-react ─► demo/web/react/preview.html   (+ App.ts 组件源码)
        │        └─ renderer-vue  ─► demo/web/vue/preview.html     (+ App.ts 组件源码)
        ▼
   parity 校验：三个渲染器的节点数与 data-lf-id 序列必须一致
```

示例页面编译结果：`route = dashboard`，`theme = brand`，`nodes = 10`。把 `dashboard.ts` 里的 `theme: 'brand'` 改成 `'light'` / `'dark'` / `'neon'` 并重跑，IR 结构不变、视觉焕然一新 —— 这正是令牌与结构解耦的直接体现。

`linkerframe` CLI 复用同一链路：`build` 输出 IR JSON；`render --to web|react|vue` 分别输出 HTML 或可运行的组件源码（见 [`packages/cli/src/index.ts`](../packages/cli/src/index.ts)）。

---

## 8. 设计决策与权衡

| 决策 | 选择 | 理由 / 权衡 |
|:--|:--|:--|
| IR 形态 | 声明式 JSON 树 | 可校验、可 patch、可跨语言序列化；代价是表达力受限于词汇表 |
| 令牌归属 | 后端一等公民 | 保证多端一致、换后端不漂移；代价是后端需理解设计语义 |
| 节点 id | 编译期稳定分配 | 支撑增量更新与远程热更新；依赖「结构稳定」这一约束 |
| 渲染器契约 | 穷尽 switch + `never` 兜底 | 编译期强制覆盖所有节点类型，杜绝静默漏渲染 |
| Demo 运行时 | Node 24 原生执行 TS | 零构建、零依赖即可跑通全链路，降低上手门槛 |
| 文本输出 | 全量 `esc()` 转义 | 在渲染边界杜绝 XSS，业务侧无需关心 |

**已知边界（诚实声明）**：

- **表达力天花板**：IR 是封闭词汇表，复杂自定义交互需要扩展节点类型或提供「逃生舱」。
- **多端一致性 ≠ 像素级像素级相等**：不同平台的字体度量、系统控件存在天然差异，LinkerFrame 保证的是**令牌与布局语义一致**，而非逐像素相同。
- **性能**：结构化 IR 的遍历渲染需要合理的 diff / 缓存策略，超大页面是后续优化重点。

---

## 9. 路线图

- [x] Page Spec (IR) 类型系统 + 稳定 id
- [x] Compiler（规范化 / 校验 / 令牌装载）
- [x] Token Engine（四套主题）
- [x] Web 渲染器 + 可跑 Demo
- [ ] React / Vue 渲染器适配层
- [ ] Flutter / SwiftUI 渲染器
- [ ] Go / Rust 后端 SDK（产出同一 IR）
- [ ] CLI（`linkerframe render --to <target>`）
- [ ] 远程 patch / SDUI 热更新

---

<div align="center">
<br/>
<img src="../assets/logo.svg" alt="LinkerFrame" width="48" />
<br/>
<sub><b>the frontend is a compilation target, not a rewrite.</b></sub>
</div>
