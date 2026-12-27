<p align="center">
  <img src="assets/hero.png" alt="LinkerFrame — 写一次后端逻辑，编译多端 UI" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/EasonTechno/LinkerFrame"><b>GitHub 仓库</b></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/EasonTechno/LinkerFrame/blob/main/docs/ARCHITECTURE.md">架构文档</a>
  &nbsp;·&nbsp;
  <a href="https://imnzak.cn">imnzak.cn</a>
</p>

<p align="center">
  <img src="assets/demo.png" alt="LinkerFrame 真实截图：后端逻辑编译生成的 Dashboard 页面" width="100%" />
</p>

<p align="center"><sub>真实页面示例 · 由后端页面逻辑编译生成（demo/backend → web / react / vue / flutter）</sub></p>

<p align="center"><sub><b>产品矩阵</b> · <a href="https://github.com/EasonTechno/ZakChat">ZakChat</a> · <a href="https://github.com/EasonTechno/ZakMusic">ZakMusic</a> · <a href="https://github.com/EasonTechno/ZakTodo">ZakTodo</a> · <b>LinkerFrame</b> · <a href="https://github.com/EasonTechno/USACO-AKer">USACO AKer</a> · <a href="https://github.com/EasonTechno/USACO-Cert">USACO Cert</a></sub></p>

---

<details>
<summary><b>快速开始 · 技术栈 · 文档 · License</b></summary>

写一次后端页面逻辑，编译到 React / Vue / Flutter 多端 UI；设计令牌（DTCG）永不丢失。早期预览（Early Preview）。

```bash
git clone https://github.com/EasonTechno/LinkerFrame.git
cd LinkerFrame

node demo/run.ts       # Node 24+ 直接运行 TypeScript，零依赖
npm test               # 内置测试（node:test）

# CLI
linkerframe build demo/backend/pages/dashboard.ts
linkerframe render --to web   demo/backend/pages/dashboard.ts --out demo/web/preview.html
linkerframe render --to react demo/backend/pages/dashboard.ts --out demo/web/react/App.ts
linkerframe render --to vue   demo/backend/pages/dashboard.ts --out demo/web/vue/App.ts
linkerframe render --to flutter demo/backend/pages/dashboard.ts --out demo/flutter
```

- **核心**：TypeScript · 语言无关 IR（Page Spec）· Compiler · DTCG Token Engine · Runtime
- **渲染器**：Web · React · Vue · Flutter（代码生成）；SwiftUI 在路线图
- **文档**：[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/zh-CN/ARCHITECTURE.md](docs/zh-CN/ARCHITECTURE.md) · [docs/FLUTTER.md](docs/FLUTTER.md)
- **完整 README**：[English](docs/README-full-en.md) · [简体中文](docs/README-full-zh-CN.md)
- **License**：MIT © LinkerFrame Contributors
</details>
