<div align="center">

<img src="assets/banner.svg" alt="LinkerFrame — 写一次后端页面逻辑，编译出多端 UI" width="100%" />

<br/>

**写一次后端页面逻辑，编译出 React · Vue 多端 UI。设计令牌永不丢失，换后端如换插件。**（Flutter / SwiftUI 仍在路线图，尚未实现）

<p><a href="README.md">English</a> · <b>简体中文</b></p>

<p>
<img alt="license" src="https://img.shields.io/badge/license-MIT-7C6CF6?style=flat-square&labelColor=0B1020" />
<img alt="status" src="https://img.shields.io/badge/status-early--preview-F472B6?style=flat-square&labelColor=0B1020" />
<img alt="ir" src="https://img.shields.io/badge/IR-language--neutral-22D3EE?style=flat-square&labelColor=0B1020" />
<img alt="renderers" src="https://img.shields.io/badge/renderers-React%20%C2%B7%20Vue-818CF8?style=flat-square&labelColor=0B1020" />
</p>

<p>
<a href="#-什么是-linkerframe">是什么</a> ·
<a href="#-解剖一页-linkerframe-anatomy">解剖图</a> ·
<a href="#-快速开始">快速开始</a> ·
<a href="#-核心概念">核心概念</a> ·
<a href="#-组件词汇表46-种节点足够描述真实应用">节点表</a> ·
<a href="#-事件协议从页面到应用">事件协议</a> ·
<a href="#-应用运行时路由状态副作用生命周期持久化">运行时</a> ·
<a href="#-定位与竞品">定位</a> ·
<a href="docs/zh-CN/ARCHITECTURE.md">架构文档</a>
</p>

</div>

---

## ✦ 一句话

> 前端不该是「换后端就重写」的负担。
> **LinkerFrame 把前端变成一种编译目标** —— 你写后端页面逻辑，它编译出多端 UI，设计令牌始终由后端掌控。

传统开发里，一个后端配一个前端，二者用 REST 临时粘合；换框架（Rust→Flutter）或换后端，UI 与设计令牌一起报废。
LinkerFrame 在两者之间插入一层**语言无关、渲染器无关的 IR（页面描述中间层）**，让后端与前端各司其职、互不绑架。

<div align="center">
<img src="assets/architecture.svg" alt="架构总览：多语言后端 → LinkerFrame Core → 多渲染器" width="100%" />
</div>

---

## ✦ 解剖一页 LinkerFrame · Anatomy

> 一页应用被拆成 **6 层**。每层都可独立替换 —— 换后端不动设计，换前端不丢令牌。

<div align="center">
<img src="assets/anatomy.svg" alt="LinkerFrame 页面解剖爆炸图" width="100%" />
</div>

| # | 层 | 职责 | 可替换性 |
|:-:|:--|:--|:--|
| **01** | **Backend Logic** | 用 TS / Go / Rust 描述「数据 + 布局 + 交互意图」 | ✅ 换语言零成本 |
| **02** | **Compiler** | 规范化、补默认值、分配稳定 id、校验 | 核心，稳定 |
| **03** | **Page Spec · IR** | 语言无关 / 渲染器无关的页面描述，唯一可信来源 | 核心契约 |
| **04** | **Token Engine** | DTCG 设计令牌，语义色 / 圆角 / 间距 / 字体 | ✅ 后端掌控 |
| **05** | **Renderer ABI** | 渲染器适配接口，IR → 真实 UI | ✅ 换前端零成本 |
| **06** | **Rendered UI** | React / Vue 的真实界面（Flutter / SwiftUI 规划中） | 任意扩展 |

---

## ✦ 它解决什么

<table>
<tr>
<td width="50%" valign="top">

### 😩 今天
- 换后端 → 前端全部重写
- 换前端框架 → 设计令牌全丢
- 设计稿与代码各改各的，逐渐漂移
- 一个功能，前后端两套逻辑对不齐

</td>
<td width="50%" valign="top">

### ✨ 用 LinkerFrame
- 换后端 → 只换「输入」，UI 不动
- 换前端 → 只换「渲染器」，令牌不动
- 令牌是后端一等公民，天然一致
- 页面逻辑只有一份，编译到多端

</td>
</tr>
</table>

---

## ✦ 三步工作流

<div align="center">
<img src="assets/flow.svg" alt="三步工作流：写后端逻辑 → 生成 IR → 多端渲染" width="100%" />
</div>

```ts
// ① 后端页面逻辑（TS / Go / Rust 皆可，这里以 TS 示意）
export function dashboard(data: DashboardData): PageDefinition {
  return {
    route: 'dashboard',
    theme: 'brand',                       // 令牌主题，由后端决定
    i18n: {
      defaultLocale: 'en',
      locales: {
        en: { 'dashboard.title': 'Operations Overview', 'dashboard.export': 'Export report' },
        'zh-CN': { 'dashboard.title': '运营总览', 'dashboard.export': '导出报表' },
      },
    },
    root: {
      kind: 'screen',
      title: { t: 'dashboard.title' },    // 文案只存 key，语言在渲染时决定
      children: [
        { kind: 'header', title: { t: 'dashboard.title' }, subtitle: '今天 · 实时数据', avatar: true },
        { kind: 'card', title: '核心指标', children: [
          { kind: 'statGrid', columns: 3, items: toStats(data) },
        ]},
        { kind: 'button', label: { t: 'dashboard.export' }, action: 'export', intent: 'primary' },
      ],
    },
  };
}
```

```jsonc
// ② 编译产物：Page Spec (IR) —— 语言无关、渲染器无关
{
  "irVersion": 1,
  "route": "dashboard",
  "spec": {
    "kind": "screen",
    "title": { "t": "dashboard.title" },
    "children": [
      { "kind": "header", "title": { "t": "dashboard.title" }, "id": "dashboard.screen.1.header.1" },
      { "kind": "card", "title": "核心指标", "id": "dashboard.screen.1.card.2",
        "children": [{ "kind": "statGrid", "columns": 3, "items": [/* … */] }] }
    ]
  },
  "i18n": {
    "defaultLocale": "en",
    "locales": {
      "en": { "dashboard.title": "Operations Overview" },
      "zh-CN": { "dashboard.title": "运营总览" }
    }
  }
}
```

```bash
# ③ 渲染到任意端（同一份 IR + 同一套令牌）
$ linkerframe render --to web   demo/backend/pages/dashboard.ts --out demo/web/preview.html
$ linkerframe render --to react demo/backend/pages/dashboard.ts --out demo/web/react/App.ts
$ linkerframe render --to vue   demo/backend/pages/dashboard.ts --out demo/web/vue/App.ts

# 渲染时选择语言 —— IR 本身不变
$ linkerframe render --to web demo/backend/pages/dashboard.ts --locale zh-CN --out demo/web/zh-CN/preview.html
```

三个渲染器共用同一套 IR→渲染树遍历，输出的节点数与 `data-lf-id` 完全一致；同一份 IR 通过 `--locale` 渲染成英文或中文。
Flutter / SwiftUI 渲染器尚未实现，不在当前能力范围内。

---

## ✦ Design Tokens 是一等公民

<div align="center">
<img src="assets/tokens.svg" alt="同一套设计令牌渲染出 Light / Dark / Neon 三种主题" width="100%" />
</div>

令牌由**后端掌控**，渲染器只认语义（`brand` / `accent` / `success`…），从不硬编码色值。
换后端、换渲染器，视觉语义都不漂移 —— 这就是「不会因为换框架而丢失设计 token」的机制保证。

---

## ✦ 稳定契约：IR Schema、Diagnostics、DTCG 令牌

IR 与令牌不是实现细节，而是**可依赖的契约**：有版本、可校验、可机器读取。

### IR JSON Schema 与版本迁移

`packages/core/schema/ir.schema.json` 是 JSON Schema 2020-12，由 `IRArtifact`（`packages/core/src/ir.ts`）及其引用的 TypeScript 类型**单一来源生成**，绝不手抄。`npm run schema` 用 TypeScript 类型检查器把接口、联合、交叉与递归的 `UINode` 自动转成 `$defs`；`validateIR()` 运行时使用同一份生成结果。

```ts
import { validateIR, migrateIR, IR_VERSION } from '@linkerframe/core';

const result = validateIR(ir);        // { ok, diagnostics }，不抛错
if (!result.ok) console.error(result.diagnostics);

const current = migrateIR(legacyIr);  // 缺 irVersion 的历史产物 v0 → v1
```

- 每个编译产物都携带 `IR_VERSION`。
- `migrateIR()` 按序应用迁移；高于当前版本时抛 `IRMigrationError`，带稳定错误码（LF3103）与 `supportedVersions`。
- schema 随 `@linkerframe/core` 发布包一起分发。

### Diagnostics

编译器、schema 校验、DTCG 与对比度检查共用同一种结构：

```ts
interface Diagnostic {
  code: string;        // 稳定错误码，如 LF2001
  severity: 'error' | 'warning' | 'info';
  path: string;        // 节点路径，如 dashboard.children[0].title
  message: string;
}
```

编译会**一次聚合所有问题**后抛错（`CompileError.diagnostics`）。CLI 默认输出人类可读文本，加 `--format json` 输出机器可读 JSON。

| 错误码 | 含义 |
|:--|:--|
| `LF1001` | 缺少 `page.root` |
| `LF1002` | 根节点不是 `screen` |
| `LF1003` | `i18n.defaultLocale` 不在 `locales` 中 |
| `LF1004` | 未知节点 `kind` |
| `LF1005` | 文本字段既不是字符串也不是 `{ t: key }` |
| `LF2001` | 未知 i18n key |
| `LF2002` | 使用 `{ t: key }` 但未定义 i18n 表 |
| `LF3001`–`LF3005` | schema：必填 / 类型 / 枚举 / 额外字段 / anyOf |
| `LF3101`–`LF3103` | IR 版本非法 / 过旧 / 过新 |
| `LF4001` | 对比度不足（仅 warning，不阻塞） |
| `LF5001`–`LF5006` | DTCG：alias 循环 / 未知 alias / 非法值 / 缺令牌 / 未知 extends / 非法文档 |
| `LF9001` | CLI 页面加载失败 |

```bash
$ linkerframe build page.ts --format json
{
  "ok": false,
  "diagnostics": [
    { "code": "LF2001", "severity": "error", "path": "dashboard.children[0].title", "message": "…" }
  ]
}
```

### DTCG 令牌、alias 与对比度

```ts
import { exportDTCG, importDTCG, checkContrast, contrastRatio } from '@linkerframe/core';

const doc = exportDTCG(theme);      // W3C DTCG：$value / $type，支持组嵌套
const back = importDTCG(doc);       // 往返等价（含主题名）

const custom = importDTCG({         // extends 继承 + 覆盖
  $extensions: { 'com.linkerframe.theme': { name: 'custom', extends: 'light' } },
  color: {
    brand: { $value: '{color.scale.500}' },
    scale: { 500: { $value: '#4F46E5' } },
  },
});

contrastRatio('#000000', '#FFFFFF');                   // 21
const issues = checkContrast(custom, { level: 'AA' }); // Diagnostic[]（LF4001，warning）
```

alias 采用整值引用（`{color.brand.500}`），递归解析并检测循环（`LF5001`）与未知目标（`LF5002`）。`checkContrast()` 把不足的语义组合（token + 比值）作为 **warning** 暴露，编译与渲染照常成功。

---

## ✦ 组件词汇表：46 种节点，足够描述真实应用

`irVersion` 保持 `1`，新增节点全部可选、向后兼容。联合类型定义在 [`packages/core/src/spec.ts`](packages/core/src/spec.ts)，JSON Schema 由它重新生成（`npm run schema`）。

| 分组 | 节点 |
|:--|:--|
| **骨架**（原有 10 种） | `screen` `header` `text` `statGrid` `list` `card` `row` `button` `divider` `spacer` |
| **布局** | `column` `grid`（columns / span）`stack` `scroll` `safeArea` `section` |
| **内容** | `image`（src / alt / aspect）`icon`（name / size / tone）`badge` `avatar` `chip` `tag` |
| **表单** | `input`（text / password / number / email）`textarea` `switch` `checkbox` `radioGroup` `select` `slider` `form` |
| **反馈** | `alert` `toast` `modal` `sheet` `progress` `skeleton` `empty` |
| **导航** | `tabs` `navBar` `listItem` `breadcrumb` `pagination` |
| **数据** | `table`（columns / rows）`chart`（bar / line / pie，只声明数据）`virtualList`（itemTemplate + 数据源） |
| **逃生口** | `native`（name / props） |

```ts
{ kind: 'input', name: 'email', type: 'email', label: { t: 'form.email' }, value: { bind: 'form.email' } }
{ kind: 'switch', name: 'notify', label: '通知我', checked: { bind: 'form.notify' } }
{ kind: 'grid', columns: 2, children: [
  { kind: 'statGrid', columns: 2, items: stats, span: 2 },
  { kind: 'chart', chart: 'line', data: points },
] }
```

---

## ✦ 事件协议：从「页面」到「应用」

节点通过 `on` 挂语义动作：

```ts
interface Action {
  type: 'submit' | 'navigate' | 'call' | 'set' | 'open';
  target: string;                      // 路由、handler 名或状态路径
  payload?: Record<string, unknown>;
}

{ kind: 'button', label: '详情', action: 'details',
  on: { press: { type: 'navigate', target: '/detail/A-1001' } } }

{ kind: 'form', name: 'order', children: [/* … */],
  on: { submit: { type: 'submit', target: 'orders.create' } } }
```

渲染器不再只输出静态 `data-lf-action`：

- **Web** — 输出 `data-lf-on-press="<Action JSON>"`，并在 `renderDocument` 注入一小段委托脚本：解析 Action、合并表单字段，交给 `window.__linkerframeHost.dispatch(action)`（无宿主时退化为 hash 路由，便于直接打开预览）。
- **React** — 输出真实的 `onClick` / `onChange` / `onSubmit`，调用 `dispatch(action)`。
- **Vue** — 输出等价的 `onClick` / `onSubmit`（即模板里的 `@click` / `@submit`）。

三端共用同一个 `Action` 负载，SSR 产物仍逐字节一致。

### 宿主接口

```ts
interface LinkerHost {
  dispatch(action: Action): unknown;
  navigate(route: string, params?: Record<string, string>): unknown;
  call(name: string, payload?: Record<string, unknown>): unknown;
  set(path: string, value: unknown): void;
  getState(): Record<string, unknown>;
}
```

渲染器只依赖这个接口。`@linkerframe/runtime` 提供可整体替换的默认实现：

```ts
import { createHost, createRouter, createStore, createMemoryStorage } from '@linkerframe/runtime';

const store = createStore({ form: {} });
const router = createRouter({
  routes: [
    { path: '/', page: () => home() },
    { path: '/detail/:id', page: (ctx) => detail({ id: ctx.params.id }) },
  ],
  initial: '/',
});
const host = createHost({
  router,
  store,
  storage: createMemoryStorage(),     // 由宿主注入，框架不直接碰 localStorage
  capabilities: { network: { hosts: ['api.example.com'] }, storage: true },
});

host.register('orders.create', async (ctx) => {
  // 对同一 handler 发起新调用时，旧调用的 ctx.signal 会被取消
  return { id: 'A-2001' };
});
```

---

## ✦ 应用运行时：路由、状态、副作用、生命周期、持久化

| 关注点 | API | 说明 |
|:--|:--|:--|
| **路由** | `createRouter({ routes, initial })` → `navigate` / `back` / `current` / `depth` / `subscribe` | `:param` 段、查询串、返回栈、深链 |
| **状态** | `createStore(initial)` → `get` / `set` / `update` / `subscribe` / `snapshot` | signal 风格，路径 `a.b[0].c`，中间层级自动创建 |
| **副作用** | `host.register(name, handler)` + `call` action | 异步、可取消（`ctx.signal`），经 `onCall` 暴露 loading / success / error / cancelled |
| **生命周期** | `PageDefinition.lifecycle = { onMount, onUnmount, onFocus }` + `host.mountLifecycle()` | 路由变化时触发 |
| **持久化** | `storage: StorageAdapter` + `persistPaths` | 注入式适配器；`persist()` / `hydrate()` 往返 |

`set` 按路径写入（`host.set('profile.name', 'Ada')`）；`call` 调用注册的 handler，并执行能力校验。

---

## ✦ 逃生口与能力清单

**自定义节点。** 任意节点都可写成 `{ kind: 'native', name, props }`。Web 端渲染虚线占位并警告一次；React / Vue 端可注册组件接管：

```ts
const NodeView = createNodeView(React.createElement, {
  components: { DeliveryMap: MyMapComponent },
});
```

**能力清单。** 应用声明 `call` 可以触及的能力；运行时拒绝未声明的能力（`LF6001`）与不在网络白名单内的 host（`LF6002`）：

```ts
capabilities: {
  network: { hosts: ['api.example.com', 'maps.example.com'] },
  storage: true,
  notifications: false,
  clipboard: false,
  camera: false,
  webview: false,
}
```

只有命名空间属于已声明能力的 `call`（`network.*`、`storage.*`、`camera.*` 等）才会被校验，`orders.create` 这类普通 handler 不受影响。

### 第三方如何注册自定义节点

1. 在 `packages/core/src/spec.ts` 的 `UINode` 联合里加入 kind，并运行 `npm run schema`。
2. 在 `packages/renderer-shared/src/tree.ts` 的 `renderKind()` 加一个 `case`（穷尽检查 `never` 会强制你补上）。
3. 若需要框架特有行为，用 `components` 注册组件，而不是扩展 IR。

---

## ✦ 从 npm 安装与使用

发布包自带构建好的 ESM（`dist/*.js`）与类型声明（`dist/*.d.ts`），CLI 与所有渲染器在 **Node 20+** 上无需 TypeScript loader 即可运行；仓库本身仍用 Node 24 原生执行 TS。

```bash
# 发布后（CLI 会带上 6 个 @linkerframe/* 包）
npm install linkerframe

# 页面文件导出 PageDefinition；消费者项目需为 ESM
#（package.json 里 "type": "module"，或页面文件用 .mts）
npx linkerframe build page.ts
npx linkerframe render --to react --locale zh-CN page.ts --out ./out
npx linkerframe render --to web   --locale zh-CN page.ts --out ./out/preview.html
npx linkerframe validate page.ts           # 只输出诊断，不写文件
npx linkerframe dev page.ts --port 5173    # 最小预览服务器
```

`--out` 可给文件或目录（目录时自动写入 `preview.html` / `App.ts`）。不依赖 registry 时，可在本仓库打出 tarball 再装进空项目：

```bash
npm pack -w linkerframe -w @linkerframe/core -w @linkerframe/renderer-shared \
  -w @linkerframe/runtime -w @linkerframe/renderer-web \
  -w @linkerframe/renderer-react -w @linkerframe/renderer-vue \
  --pack-destination ./packs

mkdir -p /tmp/consumer && cd /tmp/consumer
npm init -y && npm pkg set type=module
npm install /path/to/LinkerFrame/packs/*.tgz
npx linkerframe build page.ts
```

### 开发命令（Node 24+）

```bash
npm ci              # 安装锁定版本的工具链（TypeScript / Biome / Changesets）
npm run typecheck   # tsc --noEmit
npm run lint        # biome check
npm test            # node --test（92 条）
npm run build       # 每个包 → dist/*.js + dist/*.d.ts
npm run format      # biome format --write
node demo/run.ts    # 直接跑源码，无需构建
```

### 发布流程（Changesets）

```bash
npx changeset             # 记录变更并选择 semver 升级
npm run version-packages  # 应用版本号与 changelog
npm run build && npm test
npm run release           # changeset publish（需要 npm login 或 NPM_TOKEN）
```

仓库不会自动发布；`npm run release` 是唯一发布步骤，且需要 registry 凭据。

---

## ✦ 快速开始

```bash
git clone https://github.com/EasonTechno/LinkerFrame.git
cd LinkerFrame

# Node 24+ 原生执行 TS，零依赖、无需构建
node demo/run.ts

# 内置测试（node:test）
npm test

# CLI：想全局使用可先 npm link；否则直接 node bin/linkerframe.mjs
linkerframe --help
linkerframe build demo/backend/pages/dashboard.ts
linkerframe render --to web   demo/backend/pages/dashboard.ts --out demo/web/preview.html
linkerframe render --to react demo/backend/pages/dashboard.ts --out demo/web/react/App.ts
linkerframe render --to vue   demo/backend/pages/dashboard.ts --out demo/web/vue/App.ts

# 同一页面渲染中文；未知 locale 会明确报错并列出可用语言
linkerframe render --to web demo/backend/pages/dashboard.ts --locale zh-CN --out demo/web/zh-CN/preview.html
```

输出：

```
  ╭──────────────────────────────────────────────╮
  │  LinkerFrame · build                          │
  ╰──────────────────────────────────────────────╯
  route     : dashboard
  theme     : brand  (backend-controlled)
  irVersion : 1
  nodes     : 10
  locales   : en · zh-CN  (default: en)
  IR        : demo/web/page.ir.json
  preview   : demo/web/preview.html
  react     : demo/web/react/preview.html
  vue       : demo/web/vue/preview.html
  parity en     : web 10 · react 10 · vue 10 → ids identical ✅
  parity zh-CN  : web 10 · react 10 · vue 10 → ids identical ✅
  cross-locale : en 10 = zh-CN 10 → node counts identical ✅

  ── 多页应用（路由 + 运行时） ──────────────────────
  /                  → demo/web/app/home             nodes 10 · ids identical ✅
  /form              → demo/web/app/form             nodes 13 · ids identical ✅
  /detail/A-1001     → demo/web/app/detail-A-1001    nodes 14 · ids identical ✅
  app parity : all routes identical across web / react / vue ✅
```

打开 `demo/web/preview.html`，你会看到**完全由后端逻辑生成**的界面 —— 前端零手写。
`demo/web/app/` 是多页 demo（首页 / 表单 / 详情），由同一套三个渲染器经真实路由与运行时宿主渲染。
`demo/web/react/App.ts` 与 `demo/web/vue/App.ts` 是可直接 `node` 运行的组件源码（打印 SSR HTML），
也可在真实 React / Vue 项目中注入框架自己的 `createElement` / `h` 使用。中文预览在 `demo/web/zh-CN/` 下。

> 💡 想换主题？把后端逻辑里的 `theme: 'brand'` 改成 `'light'` / `'dark'` / `'neon'`，重跑即可。UI 结构不变，视觉焕然一新。

---

## ✦ 核心概念

<table>
<tr><td width="160"><b>Page Spec (IR)</b></td><td>页面描述中间层。一棵声明式 UI 树，是「页面」的全部词汇表。语言无关、渲染器无关。</td></tr>
<tr><td><b>Compiler</b></td><td>把后端页面逻辑规范化为 IR：补默认值、分配稳定 id、校验结构、装载令牌、校验 i18n key。</td></tr>
<tr><td><b>Token Engine</b></td><td>设计令牌（DTCG 风格）解析与主题管理。语义色调 → 具体色值，渲染器永不碰硬编码。</td></tr>
<tr><td><b>i18n</b></td><td>文本字段可写成 <code>{ t: 'key' }</code>。IR 保留 key 与 messages 表，语言在渲染时选择；同一份 IR 可渲染任意语言。</td></tr>
<tr><td><b>Renderer ABI</b></td><td>渲染器适配接口。当前已实现 Web / React / Vue 三个渲染器，共享同一份 IR→渲染树遍历；Flutter / SwiftUI 尚未实现。</td></tr>
<tr><td><b>Stable id</b></td><td>编译期为每个节点分配稳定 id，支撑增量更新与远程 patch（SDUI 热更新）。</td></tr>
</table>

详见 [docs/zh-CN/ARCHITECTURE.md](docs/zh-CN/ARCHITECTURE.md)（也有 [English](docs/ARCHITECTURE.md) 版本）。

---

## ✦ 定位与竞品

LinkerFrame 站在三类成熟方案的**交集**，做它们各自没做全的事：

| 类别 | 代表 | 它做到了 | 它没做（LinkerFrame 的差异） |
|:--|:--|:--|:--|
| **Server-Driven UI** | DivKit、Beagle、Hyperview | 后端 JSON → 多端原生 | 规则是死 JSON、绑移动端、无令牌体系 |
| **Schema → 管理后台** | Refine、React-Admin、AdminJS | API 结构 → 自动 CRUD | 锁死 React/MUI、只做后台 |
| **自动 API** | Hasura | 数据库 → 自动 GraphQL | 只到 API，不出 UI |
| **AI 生成 UI** | v0、Lovable、Bolt | 自然语言 → 整套 App | 不可控、难维护、令牌易漂移 |

> **差异点**：后端语言无关 ＋ 同一逻辑编译多渲染器 ＋ 设计令牌后端一等公民 —— 三者交集目前无人同时做到。

**诚实的边界**：SDUI 用灵活性换可控性，存在表达力天花板；AI 生成正在压低门槛。LinkerFrame 的护城河是 AI 给不了的**确定性**：可复现、可版本化、多端像素一致、令牌不漂移。

---

## ✦ 仓库结构

```text
LinkerFrame/
├── package.json              # 私有根包：workspaces + 共享脚本
├── tsconfig.base.json        # 共享编译选项（.ts 导入 → .js）
├── tsconfig.json             # typecheck 程序（packages + demo + tests）
├── biome.json                # lint + format
├── .changeset/               # 版本/发布配置（Changesets）
├── .github/workflows/ci.yml  # test（Node 24）+ pack-install（Node 22）
├── scripts/build.mjs         # 逐包构建（staging 改写跨包导入）
├── packages/
│   ├── core/                 # @linkerframe/core —— IR · Compiler · Token Engine · Host 契约
│   │   ├── package.json      # exports → dist/index.js + dist/index.d.ts
│   │   ├── tsconfig.json
│   │   ├── schema/ir.schema.json     # 由类型源生成
│   │   ├── scripts/generate-schema.mjs
│   │   └── src/{spec,host,compile,tokens,ir,dtcg,diagnostics,contrast,index}.ts
│   ├── renderer-shared/      # @linkerframe/renderer-shared —— IR → 渲染树
│   ├── runtime/              # @linkerframe/runtime —— 路由 · 状态树 · 宿主 · 能力校验
│   ├── renderer-web/         # @linkerframe/renderer-web
│   ├── renderer-react/       # @linkerframe/renderer-react
│   ├── renderer-vue/         # @linkerframe/renderer-vue
│   └── cli/                  # linkerframe —— build / render / validate / dev
├── bin/linkerframe.mjs       # 开发期转发入口（node 直接执行）
├── demo/
│   ├── backend/app.ts        # 多页应用：路由表 + 运行时宿主 + handler
│   ├── backend/pages/        # 首页 / 表单 / 详情 / dashboard（只写逻辑，不写 UI）
│   ├── run.ts                # 一键：编译 → IR → 预览 + 一致性校验
│   └── web/                  # 产物：IR、preview.html、react|vue 预览
├── tests/                    # node:test：core / i18n / 节点 / 事件 / 运行时 / 应用 / CLI
├── types/node-runtime.d.ts   # 最小 Node 类型声明（不引入 @types/node）
├── assets/                   # README 图解（SVG）
├── docs/
│   ├── ARCHITECTURE.md       # 英文架构与设计决策
│   └── zh-CN/ARCHITECTURE.md # 简体中文架构文档
├── README.zh-CN.md
└── README.md
```

---

## ✦ Roadmap

- [x] Page Spec (IR) 类型系统 + 确定性稳定 id
- [x] Compiler（规范化 / 校验）
- [x] Token Engine（多主题）
- [x] Web 渲染器 + 可跑 Demo
- [x] React / Vue 渲染器适配层（共享 IR→渲染树遍历）
- [x] CLI（`linkerframe build` / `linkerframe render --to web|react|vue`）
- [x] Node 内置测试（`node --test`，覆盖 stable id / 令牌 / 三端一致性 / CLI）
- [x] 框架级多语言（`{ t: 'key' }` 引用、渲染期 locale 解析、`--locale`）
- [x] 可安装 npm 包（workspaces、`dist/*.js` + `dist/*.d.ts`）与 CI（`test` + `pack-install`）
- [x] Changesets 发布流程（发布需要 npm token）
- [x] IR JSON Schema（生成式）+ `validateIR` / `migrateIR`
- [x] 聚合诊断与稳定错误码 + CLI `--format json`
- [x] DTCG 导入导出、alias、主题 `extends`、对比度检查
- [x] 组件词汇表：46 种节点（布局 / 内容 / 表单 / 反馈 / 导航 / 数据）
- [x] 事件协议（`Action` + `on`），Web / React / Vue 输出真实 handler
- [x] `@linkerframe/runtime`：路由、signal 状态树、可取消 `call`、生命周期、注入式存储
- [x] `native` 逃生口 + 能力清单与 `call` 越权校验
- [x] CLI `validate` / `dev` 与三页 demo 应用（首页 / 表单 / 详情）
- [ ] Flutter / SwiftUI 渲染器 —— **未实现**，Roadmap 待办
- [ ] Go / Rust 后端 SDK（产出同一 IR）
- [ ] 远程 patch / SDUI 热更新

---

## ✦ 产品矩阵 · Zak Matrix

<p align="center"><img src="assets/matrix-overview.svg" alt="Zak 产品矩阵总览" width="100%" /></p>

| 层级 | 产品 | 一句话定位 | 发布 |
| --- | --- | --- | --- |
| 用户级 | [ZakChat](https://github.com/EasonTechno/ZakChat) | 独立即时通讯客户端（Android + Rust 服务端） | [Releases](https://github.com/EasonTechno/ZakChat/releases) |
| 用户级 | [ZakMusic](https://github.com/EasonTechno/ZakMusic) | 个人音乐应用 | [Releases](https://github.com/EasonTechno/ZakMusic/releases) |
| 用户级 | [ZakTodo](https://github.com/EasonTechno/ZakTodo) | 跨平台待办与日历（Android / iOS / Web + 服务端） | [Releases](https://github.com/EasonTechno/ZakTodo/releases) |
| 开发者级 | **[LinkerFrame](https://github.com/EasonTechno/LinkerFrame)** | 写一次后端页面逻辑，编译 React / Vue / Flutter 多端 UI | [Releases](https://github.com/EasonTechno/LinkerFrame/releases) |
| 竞赛生态 | [USACO AKer](https://github.com/EasonTechno/USACO-AKer) | USACO 竞赛备赛桌面工作台 | [Releases](https://github.com/EasonTechno/USACO-AKer/releases) |
| 竞赛生态 | [USACO Cert](https://github.com/EasonTechno/USACO-Cert) | USACO 成绩纪念证书申请与验证（非官方） | [Releases](https://github.com/EasonTechno/USACO-Cert/releases) |

> **归档（暂停维护）**：InstaBox · ZakAgent — 保留归档，不再更新。
> **发布渠道**：矩阵项目统一以 GitHub 为唯一发布渠道（源码 + Releases）；Gitee 仅保留私有归档，不再自动同步。
> 🌐 个人主页：[imnzak.cn](https://imnzak.cn) · 作者：[Eason Zhao (@EasonTechno)](https://github.com/EasonTechno)

---

## ✦ 贡献

欢迎 Issue 与 PR。这个项目在**早期预览**阶段，方向与边界都还在打磨 —— 如果你也厌倦了「换后端就重写前端」，非常欢迎一起把它做出来。

## ✦ License

MIT © LinkerFrame Contributors

<div align="center">
<br/>
<img src="assets/logo.svg" alt="LinkerFrame" width="56" />
<br/>
<sub><b>the frontend is a compilation target, not a rewrite.</b></sub>
</div>
