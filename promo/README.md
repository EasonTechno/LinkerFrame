# LinkerFrame · 置顶宣传方案

> 目标：让「写一次后端逻辑，编译出多端 UI」这句话，在 30 秒内被看懂、被转发、被收藏。
> 本文件是**发布当天的操作手册** —— 照着复制粘贴即可，不需要临场发挥。

---

## 0. 一句话定位（所有文案的锚点）

> **LinkerFrame —— 前端是一种编译目标，不是一次重写。**
> 写一次后端页面逻辑，编译出 React · Vue · Flutter 多端 UI；换后端如换插件，设计令牌永不丢失。

三根支柱（任何一条文案都必须能回指到其中一根）：

1. **后端语言无关** —— TS / Go / Rust 都能产出同一份 IR。
2. **同一逻辑编译多渲染器** —— 一份页面逻辑 → React / Vue / Flutter / SwiftUI。
3. **设计令牌后端一等公民** —— 换栈不漂移，视觉语义天然一致。

> 护城河一句话：AI 生成给不了**确定性** —— 可复现、可版本化、多端一致、令牌不漂移。

---

## 1. GitHub 仓库置顶（About 栏）

**Description（≤ 350 字符，直接粘贴）：**

```
Write backend page logic once — compile to React · Vue · Flutter. A language- & renderer-neutral IR keeps design tokens backend-owned, so swapping stacks never means a rewrite. 写一次后端逻辑，编译出多端 UI，设计令牌永不丢失。
```

**Topics（逐个添加，直接影响搜索命中）：**

```
server-driven-ui  sdui  backend-driven-ui  design-tokens  codegen
multi-platform  ir  cross-platform  flutter  react  vue  typescript
low-code  ui-compiler  dtcg
```

**Social preview 图**：用 `assets/banner.svg` 导出 1280×640 PNG（GitHub Settings → Social preview）。见 §6 命令。

**置顶 Issue（Pinned）**：新建一条 issue 标题 `📌 Start here — What is LinkerFrame?`，正文贴 §3 的「30 秒版」，然后 Pin 到仓库顶部。

---

## 2. 发布节奏（D-Day 时间线）

| 时间 | 动作 | 平台 |
|:--|:--|:--|
| T-2 天 | 仓库公开、README/官网/文档就绪、Demo 跑通截图 | GitHub |
| T-1 天 | 准备 3 条推文、1 条长帖、1 个 GIF 录屏 | 本地 |
| **D-Day 09:00** | 发 GitHub Release `v0.1.0-preview`，正文用 §3 长版 | GitHub |
| **D-Day 10:00** | 发 X/Twitter 主推文（§4-A） | X |
| **D-Day 11:00** | 发 V2EX / 掘金 / 少数派（中文长文，§5） | 中文社区 |
| **D-Day 20:00** | 发 Hacker News `Show HN`（英文，§4-C） | HN |
| D+1 | 转发到 Reddit r/webdev、r/programming | Reddit |
| D+2 | Dev.to 英文技术长文 | Dev.to |
| D+3 | 收集反馈 → 回填 Roadmap issue → 二次转发 | 全平台 |

> 原则：**先英文圈引爆、再中文圈沉淀**。HN 有黄金 2 小时，选美西时间早上（对应北京 20:00–22:00）。

---

## 3. 主文案（三档长度）

### A. 30 秒版（置顶 Issue / 转发）

> **前端不该是「换后端就重写」的负担。**
>
> LinkerFrame 在前后端之间插入一层**语言无关、渲染器无关的 IR**：
> 你只写后端页面逻辑，它编译出 React / Vue / Flutter 多端 UI。
> 换后端 = 换一份输入；换前端 = 换一个渲染器；**设计令牌始终由后端掌控，永不漂移。**
>
> `node demo/run.ts` 即可跑通全链路。MIT 开源。

### B. 中文长版（掘金 / 少数派 / V2EX 正文）

> **起因**：一个后端配一个前端，开发者被迫前后端双修。更痛的是 —— 从 Rust 切到 Flutter，整个项目重写；换个后端，设计 token 全丢。
>
> **根因**：「页面长什么样」这件事，从来没有一份**与技术栈无关**的权威描述。
>
> **LinkerFrame 的解法**：在中间插一层 Page Spec（IR）。
> - 后端只描述「数据 + 布局 + 交互意图」，任何语言（TS / Go / Rust）都行；
> - 编译器规范化、分配稳定 id、装载设计令牌；
> - 同一份 IR + 同一套令牌 → 渲染到任意前端。
>
> 三条不变式撑起整个架构：
> **换后端 = 换输入 · 换前端 = 换渲染器 · IR 与令牌始终不变。**
>
> 仓库里有可跑的 Demo：`node demo/run.ts` 直接看到「后端逻辑 → IR → HTML」，前端零手写。把 `theme` 从 `brand` 改成 `neon`，结构不变、视觉焕新 —— 这就是令牌与结构解耦的证据。
>
> 它站在 SDUI（DivKit / Beagle）、Schema→后台（Refine）、AI 生成 UI（v0）三者的**交集**，做它们各自没做全的事。诚实的边界也写在 README 里：IR 是封闭词汇表，存在表达力天花板。但 AI 给不了的**确定性**（可复现、可版本化、多端一致），正是它的护城河。

### C. Show HN（英文，≤ 80 词开头 + 正文）

> **Show HN: LinkerFrame – Write backend page logic once, compile to any UI**
>
> Every backend gets glued to one frontend with REST, so switching stacks (Rust→Flutter) means a full rewrite, and swapping backends loses your design tokens.
>
> LinkerFrame inserts a language- and renderer-neutral IR between them: you write backend page logic, it compiles to React/Vue/Flutter, and design tokens stay backend-owned so they never drift.
>
> `node demo/run.ts` runs the whole pipeline with zero build. MIT. Would love feedback on the IR vocabulary and where the expressiveness ceiling bites.

---

## 4. 社交短文案（可直接发）

**A · X/Twitter（主推文）**

```
The frontend is a compilation target, not a rewrite.

Write backend page logic once → compile to React · Vue · Flutter.
Swap the backend? Just swap the input.
Swap the frontend? Just swap the renderer.
Design tokens stay backend-owned — they never drift.

MIT · runs with `node demo/run.ts`
→ github.com/<you>/LinkerFrame
```

**B · X/Twitter（线程第 2 条，配 anatomy 图）**

```
One page = 6 layers, each independently swappable:

01 Backend Logic   (TS · Go · Rust)
02 Compiler        (normalize · stable id)
03 Page Spec · IR  (the only source of truth)
04 Token Engine    (DTCG · backend-owned)
05 Renderer ABI    (IR → real UI)
06 Rendered UI     (React · Vue · Flutter)

Swap any layer. The IR and tokens never move.
```

**C · 小红书 / 朋友圈（中文短版 + 配 banner）**

```
受够了「换后端就重写前端」？
我做了个框架：只写后端页面逻辑，自动编译出 React/Vue/Flutter。
换栈像换插件，设计 token 一个都不丢。
Demo 一条命令就能跑 👇
```

---

## 5. 中文社区分发清单

| 平台 | 标题建议 | 备注 |
|:--|:--|:--|
| 掘金 | 写一次后端逻辑，编译出多端 UI：LinkerFrame 的 IR 架构 | 技术长文，配 anatomy + architecture 图 |
| 少数派 | 当「前端」变成一种编译目标 | 产品/理念向，弱化代码 |
| V2EX / 分享创造 | [开源] 写一次后端逻辑，编译出 React/Vue/Flutter | 标题带「开源」，正文贴 GitHub |
| 即刻 | 一条短动态 + anatomy 图 | 图优先 |
| 知乎 | 如何评价把前端当作编译目标的做法？ | 自问自答，引 README |

---

## 6. 素材清单与导出命令

README/官网已内置 6 张 SVG。发布前导出社交尺寸 PNG：

```bash
# 社交预览 1280×640（从 banner 生成，需 rsvg-convert 或 Chrome）
rsvg-convert -w 1280 -h 640 assets/banner.svg -o assets/social-preview.png

# 备用：用 Chrome headless 精确截图
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --headless=new --screenshot=assets/social-preview.png \
  --window-size=1280,640 --force-device-scale-factor=1 \
  "file://$PWD/assets/banner.svg"
```

**配图使用位置对照：**

| 图 | 用途 |
|:--|:--|
| `banner.svg` | 社交预览、主推文首图、README 顶部 |
| `anatomy.svg` | 线程第 2 条、掘金正文、官网解剖区（**旗舰图**） |
| `architecture.svg` | 技术长文、HN 正文 |
| `flow.svg` | 三步工作流说明 |
| `tokens.svg` | 「令牌不漂移」论据图 |
| `logo.svg` | 头像、favicon、页脚 |

---

## 7. 发布检查清单

- [ ] README 顶部 banner 正常渲染，GitHub 相对路径 `assets/` 生效
- [ ] `node demo/run.ts` 在干净 clone 上跑通（Node 24+）
- [ ] 所有 SVG 在 GitHub 渲染无报错（xmllint 通过）
- [ ] About 描述 + Topics + Social preview 已设置
- [ ] 置顶 Issue「Start here」已创建并 Pin
- [ ] Release `v0.1.0-preview` 已发，正文用 §3-B
- [ ] README 中 `<your-org>` 占位已替换为真实仓库地址
- [ ] License = MIT，`LICENSE` 文件存在
- [ ] 三条短文案（§4）已排期

---

## 8. 发布后 7 天跟进

- **D+1**：回复所有 Issue / 评论，把高频问题沉淀成 FAQ 段落回填 README。
- **D+3**：把最有价值的反馈转成 Roadmap issue（如「IR 需要 X 节点」），公开可见。
- **D+5**：发一条「首周复盘」短帖（star 数、最热反馈、下一步），维持热度。
- **D+7**：更新 Roadmap，勾掉社区推动的项，形成「开源共建」正循环。

> 核心心法：**别只发一次。** 开源项目的传播是「发布 → 反馈 → 迭代 → 再发布」的循环，不是一锤子买卖。

---

<div align="center">
<br/>
<img src="../assets/logo.svg" alt="LinkerFrame" width="44" />
<br/>
<sub><b>the frontend is a compilation target, not a rewrite.</b></sub>
</div>
