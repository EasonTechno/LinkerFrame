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
```

打开 `demo/web/preview.html`，你会看到**完全由后端逻辑生成**的界面 —— 前端零手写。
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
├── packages/
│   ├── core/                 # IR 类型 · Compiler · Token Engine
│   │   └── src/{spec,compile,tokens,index}.ts
│   ├── renderer-shared/      # 公共遍历 + 渲染期 i18n 文案解析
│   ├── renderer-web/         # Web 渲染器：渲染树 → HTML 字符串
│   ├── renderer-react/       # React 渲染器：函数组件 + 字符串 SSR
│   ├── renderer-vue/         # Vue 渲染器：h() 渲染函数 + 字符串 SSR
│   └── cli/                  # CLI 逻辑：build / render / 参数解析
├── bin/linkerframe.mjs       # 命令行入口（node 直接执行）
├── demo/
│   ├── backend/pages/        # 后端页面逻辑示例（只写逻辑，不写 UI）
│   ├── run.ts                # 一键：编译 → IR → en/zh-CN 预览 + 一致性校验
│   └── web/                  # 产物：IR、preview.html、react|vue 的 App.ts
├── tests/                    # node:test：core / i18n / 三渲染器一致性 / CLI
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
- [ ] Flutter / SwiftUI 渲染器 —— **未实现**，Roadmap 待办
- [ ] Go / Rust 后端 SDK（产出同一 IR）
- [ ] 远程 patch / SDUI 热更新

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
