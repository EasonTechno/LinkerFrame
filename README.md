<div align="center">

<img src="assets/banner.svg" alt="LinkerFrame — write backend page logic once, compile multi-platform UI" width="100%" />

<br/>

**Write backend page logic once; compile it to React · Vue · Flutter UIs. Design tokens never drift — swap backends like swapping a plugin.** (Flutter ships as a code generator; SwiftUI is still on the roadmap.)

<p><b>English</b> · <a href="README.zh-CN.md">简体中文</a></p>

<p>
<img alt="license" src="https://img.shields.io/badge/license-MIT-7C6CF6?style=flat-square&labelColor=0B1020" />
<img alt="status" src="https://img.shields.io/badge/status-early--preview-F472B6?style=flat-square&labelColor=0B1020" />
<img alt="ir" src="https://img.shields.io/badge/IR-language--neutral-22D3EE?style=flat-square&labelColor=0B1020" />
<img alt="renderers" src="https://img.shields.io/badge/renderers-React%20%C2%B7%20Vue%20%C2%B7%20Flutter-818CF8?style=flat-square&labelColor=0B1020" />
</p>

<p>
<a href="#-what-is-linkerframe">What it is</a> ·
<a href="#-anatomy-of-a-linkerframe-page">Anatomy</a> ·
<a href="#-quick-start">Quick start</a> ·
<a href="#-core-concepts">Core concepts</a> ·
<a href="#-component-vocabulary-46-nodes-enough-for-a-real-app">Vocabulary</a> ·
<a href="#-event-protocol-from-page-to-application">Events</a> ·
<a href="#-runtime-routes-state-side-effects-lifecycle-persistence">Runtime</a> ·
<a href="#-positioning-and-alternatives">Positioning</a> ·
<a href="docs/ARCHITECTURE.md">Architecture</a>
</p>

</div>

---

## ✦ What is LinkerFrame?

> The frontend should not be a tax you pay every time you change backends.
> **LinkerFrame turns the frontend into a compilation target** — you write backend page logic, it compiles to multi-platform UI, and design tokens always stay under backend control.

In traditional development, one backend gets one frontend, glued together with REST. Change the framework (Rust → Flutter) or change the backend, and both the UI and the design tokens are thrown away.
LinkerFrame inserts a **language-neutral, renderer-neutral IR (intermediate page representation)** between the two, so backend and frontend each do their job without holding each other hostage.

<div align="center">
<img src="assets/architecture.svg" alt="Architecture overview: multi-language backends → LinkerFrame Core → multiple renderers" width="100%" />
</div>

---

## ✦ Anatomy of a LinkerFrame page

> A page is split into **6 layers**. Every layer can be replaced independently — swap the backend without touching design; swap the frontend without losing tokens.

<div align="center">
<img src="assets/anatomy.svg" alt="Exploded view of a LinkerFrame page" width="100%" />
</div>

| # | Layer | Responsibility | Replaceable? |
|:-:|:--|:--|:--|
| **01** | **Backend Logic** | Describe "data + layout + interaction intent" in TS / Go / Rust | ✅ Switch languages at zero cost |
| **02** | **Compiler** | Normalize, fill defaults, assign stable ids, validate | Core, stable |
| **03** | **Page Spec · IR** | Language-neutral / renderer-neutral page description, the single source of truth | Core contract |
| **04** | **Token Engine** | DTCG design tokens: semantic color / radius / spacing / font | ✅ Backend-controlled |
| **05** | **Renderer ABI** | Adapter interface from IR to real UI | ✅ Swap frontends at zero cost |
| **06** | **Rendered UI** | The actual interface on React / Vue / Flutter (SwiftUI planned) | Extend freely |

---

## ✦ What it solves

<table>
<tr>
<td width="50%" valign="top">

### 😩 Today
- Change the backend → rewrite the entire frontend
- Change the frontend framework → lose every design token
- Design and code drift apart, edit after edit
- One feature, two implementations that never quite match

</td>
<td width="50%" valign="top">

### ✨ With LinkerFrame
- Change the backend → swap the "input", UI stays put
- Change the frontend → swap the "renderer", tokens stay put
- Tokens are a backend first-class citizen, consistent by construction
- Page logic exists once and compiles to every target

</td>
</tr>
</table>

---

## ✦ Three-step workflow

<div align="center">
<img src="assets/flow.svg" alt="Three-step workflow: write backend logic → generate IR → render everywhere" width="100%" />
</div>

```ts
// ① Backend page logic (TS / Go / Rust — TS shown here)
export function dashboard(data: DashboardData): PageDefinition {
  return {
    route: 'dashboard',
    theme: 'brand',                       // token theme, decided by the backend
    i18n: {
      defaultLocale: 'en',
      locales: {
        en: { 'dashboard.title': 'Operations Overview', 'dashboard.export': 'Export report' },
        'zh-CN': { 'dashboard.title': '运营总览', 'dashboard.export': '导出报表' },
      },
    },
    root: {
      kind: 'screen',
      title: { t: 'dashboard.title' },    // text stays a key — language is chosen at render time
      children: [
        { kind: 'header', title: { t: 'dashboard.title' }, subtitle: 'Today · live data', avatar: true },
        { kind: 'card', title: 'Core metrics', children: [
          { kind: 'statGrid', columns: 3, items: toStats(data) },
        ]},
        { kind: 'button', label: { t: 'dashboard.export' }, action: 'export', intent: 'primary' },
      ],
    },
  };
}
```

```jsonc
// ② Compiled output: Page Spec (IR) — language-neutral, renderer-neutral
{
  "irVersion": 1,
  "route": "dashboard",
  "spec": {
    "kind": "screen",
    "title": { "t": "dashboard.title" },
    "children": [
      { "kind": "header", "title": { "t": "dashboard.title" }, "id": "dashboard.screen.1.header.1" },
      { "kind": "card", "title": "Core metrics", "id": "dashboard.screen.1.card.2",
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
# ③ Render to any target (same IR + same tokens)
$ linkerframe render --to web   demo/backend/pages/dashboard.ts --out demo/web/preview.html
$ linkerframe render --to react demo/backend/pages/dashboard.ts --out demo/web/react/App.ts
$ linkerframe render --to vue   demo/backend/pages/dashboard.ts --out demo/web/vue/App.ts
$ linkerframe render --to flutter demo/backend/pages/dashboard.ts --out demo/flutter
$ linkerframe package --target android demo/backend/pages/dashboard.ts --out demo/android
$ linkerframe package --target desktop demo/backend/pages/dashboard.ts --out demo/desktop

# Pick a language at render time — the IR never changes
$ linkerframe render --to web demo/backend/pages/dashboard.ts --locale zh-CN --out demo/web/zh-CN/preview.html
```

Web / React / Vue share the same IR→render-tree traversal; their node counts and `data-lf-id` values are identical. Flutter is a code generator: the same IR becomes a runnable Dart project with generated `ThemeData`, locale maps and a replaceable `LinkerHost`.
Flutter is implemented as a **code generator**: `linkerframe render --to flutter` emits a runnable Dart/Flutter project (not a runtime interpreter). SwiftUI remains on the roadmap. See [`docs/FLUTTER.md`](docs/FLUTTER.md) for node coverage and packaging details.

---

## ✦ Design tokens are first-class

<div align="center">
<img src="assets/tokens.svg" alt="One token set rendering Light / Dark / Neon themes" width="100%" />
</div>

Tokens are **owned by the backend**. Renderers only understand semantics (`brand` / `accent` / `success`…) and never hardcode color values.
Swap the backend or the renderer, and the visual semantics still don't drift — that is the mechanical guarantee behind "you never lose design tokens when you change frameworks".

---

## ✦ Stable contracts: IR schema, diagnostics, DTCG tokens

The IR and the token set are contracts, not implementation details. They are versioned, validated, and machine-readable.

### IR JSON Schema and migration

`packages/core/schema/ir.schema.json` is a JSON Schema 2020-12 **generated from the TypeScript type graph** rooted at `IRArtifact` (`packages/core/src/ir.ts`). It is never hand-copied: `npm run schema` uses the TypeScript checker to turn interfaces, unions, intersections and the recursive `UINode` into `$defs`. The same generated schema is embedded in `validateIR()`.

```ts
import { validateIR, migrateIR, IR_VERSION } from '@linkerframe/core';

const result = validateIR(ir);        // { ok, diagnostics } — never throws
if (!result.ok) console.error(result.diagnostics);

const current = migrateIR(legacyIr);  // missing irVersion = legacy v0 → v1
```

- `IR_VERSION` is carried by every compiled artifact.
- `migrateIR()` applies ordered migrations. An unsupported newer version throws `IRMigrationError` with a stable `code` (LF3103) and `supportedVersions`.
- The schema is shipped inside the published `@linkerframe/core` package.

### Diagnostics

Every compiler, schema, DTCG and contrast problem uses the same shape:

```ts
interface Diagnostic {
  code: string;        // stable, e.g. LF2001
  severity: 'error' | 'warning' | 'info';
  path: string;        // node path, e.g. dashboard.children[0].title
  message: string;
}
```

Compilation **aggregates every problem** and throws once (`CompileError.diagnostics`). The CLI prints human-readable text by default and machine-readable JSON with `--format json`.

| Code | Meaning |
|:--|:--|
| `LF1001` | missing `page.root` |
| `LF1002` | root node is not `screen` |
| `LF1003` | `i18n.defaultLocale` is not in `locales` |
| `LF1004` | unknown node `kind` |
| `LF1005` | text field is neither a string nor `{ t: key }` |
| `LF2001` | unknown i18n key |
| `LF2002` | `{ t: key }` used without an i18n table |
| `LF3001`–`LF3005` | schema: required / type / enum / additional property / anyOf |
| `LF3101`–`LF3103` | IR version invalid / too old / too new |
| `LF4001` | contrast below target (warning only, never blocks) |
| `LF5001`–`LF5006` | DTCG: alias cycle / unknown alias / invalid value / missing token / unknown extends / invalid document |
| `LF9001` | CLI page load failure |

```bash
$ linkerframe build page.ts --format json
{
  "ok": false,
  "diagnostics": [
    { "code": "LF2001", "severity": "error", "path": "dashboard.children[0].title", "message": "…" }
  ]
}
```

### DTCG tokens, aliases and contrast

```ts
import { exportDTCG, importDTCG, checkContrast, contrastRatio } from '@linkerframe/core';

const doc = exportDTCG(theme);      // W3C DTCG: $value / $type, nested groups
const back = importDTCG(doc);       // round-trips exactly (including theme name)

const custom = importDTCG({         // extends + override
  $extensions: { 'com.linkerframe.theme': { name: 'custom', extends: 'light' } },
  color: {
    brand: { $value: '{color.scale.500}' },
    scale: { 500: { $value: '#4F46E5' } },
  },
});

contrastRatio('#000000', '#FFFFFF');                   // 21
const issues = checkContrast(custom, { level: 'AA' }); // Diagnostic[] (LF4001, warning)
```

Aliases use whole-value references (`{color.brand.500}`), resolve recursively, and detect cycles (`LF5001`) and unknown targets (`LF5002`). `checkContrast()` reports insufficient semantic pairs (token + ratio) as **warnings**; compilation and rendering still succeed.

---

## ✦ Component vocabulary: 46 nodes, enough for a real app

`irVersion` stays `1`; every addition is optional and backward compatible. The union lives in [`packages/core/src/spec.ts`](packages/core/src/spec.ts), and the JSON Schema is regenerated from it (`npm run schema`).

| Group | Nodes |
|:--|:--|
| **Skeleton** (original 10) | `screen` `header` `text` `statGrid` `list` `card` `row` `button` `divider` `spacer` |
| **Layout** | `column` `grid` (columns / span) `stack` `scroll` `safeArea` `section` |
| **Content** | `image` (src / alt / aspect) `icon` (name / size / tone) `badge` `avatar` `chip` `tag` |
| **Form** | `input` (text / password / number / email) `textarea` `switch` `checkbox` `radioGroup` `select` `slider` `form` |
| **Feedback** | `alert` `toast` `modal` `sheet` `progress` `skeleton` `empty` |
| **Navigation** | `tabs` `navBar` `listItem` `breadcrumb` `pagination` |
| **Data** | `table` (columns / rows) `chart` (bar / line / pie, data only) `virtualList` (itemTemplate + data) |
| **Escape hatch** | `native` (name / props) |

```ts
{ kind: 'input', name: 'email', type: 'email', label: { t: 'form.email' }, value: { bind: 'form.email' } }
{ kind: 'switch', name: 'notify', label: 'Notify me', checked: { bind: 'form.notify' } }
{ kind: 'grid', columns: 2, children: [
  { kind: 'statGrid', columns: 2, items: stats, span: 2 },
  { kind: 'chart', chart: 'line', data: points },
] }
```

---

## ✦ Event protocol: from "page" to "application"

A node attaches semantic actions through `on`:

```ts
interface Action {
  type: 'submit' | 'navigate' | 'call' | 'set' | 'open';
  target: string;                      // route, handler name, or state path
  payload?: Record<string, unknown>;
}

{ kind: 'button', label: 'Details', action: 'details',
  on: { press: { type: 'navigate', target: '/detail/A-1001' } } }

{ kind: 'form', name: 'order', children: [/* … */],
  on: { submit: { type: 'submit', target: 'orders.create' } } }
```

Renderers no longer emit only a static `data-lf-action`:

- **Web** — emits `data-lf-on-press="<Action JSON>"` and injects a small delegation script (`renderDocument`) that parses the action, merges form fields, and calls `window.__linkerframeHost.dispatch(action)` (falling back to hash routing for a bare preview).
- **React** — emits a real `onClick` / `onChange` / `onSubmit` prop that calls `dispatch(action)`.
- **Vue** — emits the equivalent `onClick` / `onSubmit` props (Vue's `@click` / `@submit`).

All three share the same `Action` payload, so SSR output stays byte-identical.

### The host interface

```ts
interface LinkerHost {
  dispatch(action: Action): unknown;
  navigate(route: string, params?: Record<string, string>): unknown;
  call(name: string, payload?: Record<string, unknown>): unknown;
  set(path: string, value: unknown): void;
  getState(): Record<string, unknown>;
}
```

Renderers depend only on this interface. `@linkerframe/runtime` ships a default implementation you can replace wholesale:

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
  storage: createMemoryStorage(),     // injected; the framework never touches localStorage
  capabilities: { network: { hosts: ['api.example.com'] }, storage: true },
});

host.register('orders.create', async (ctx) => {
  // ctx.signal is cancelled when a newer call to the same handler starts
  return { id: 'A-2001' };
});
```

---

## ✦ Runtime: routes, state, side effects, lifecycle, persistence

| Concern | API | Notes |
|:--|:--|:--|
| **Routing** | `createRouter({ routes, initial })` → `navigate` / `back` / `current` / `depth` / `subscribe` | `:param` segments, query strings, back stack, deep links |
| **State** | `createStore(initial)` → `get` / `set` / `update` / `subscribe` / `snapshot` | signal-style, path syntax `a.b[0].c`, auto-creates intermediate levels |
| **Side effects** | `host.register(name, handler)` + `call` action | async, cancellable (`ctx.signal`), loading / success / error / cancelled states via `onCall` |
| **Lifecycle** | `PageDefinition.lifecycle = { onMount, onUnmount, onFocus }` + `host.mountLifecycle()` | fired on route changes |
| **Persistence** | `storage: StorageAdapter` + `persistPaths` | injected adapter; `persist()` / `hydrate()` round-trip |

`set` writes by path (`host.set('profile.name', 'Ada')`); `call` runs a registered handler and enforces capabilities.

---

## ✦ Escape hatch and capability manifest

**Custom nodes.** Any node may be `{ kind: 'native', name, props }`. Web renders a dashed placeholder and warns once; React / Vue accept a component registry:

```ts
const NodeView = createNodeView(React.createElement, {
  components: { DeliveryMap: MyMapComponent },
});
```

**Capabilities.** An app declares what `call` may touch; the runtime rejects anything undeclared (`LF6001`) or any host outside the network allow-list (`LF6002`):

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

Only `call` targets whose namespace is a declared capability (`network.*`, `storage.*`, `camera.*`, …) are checked, so ordinary handlers like `orders.create` are unaffected.

### Registering a third-party node

1. Add the kind to the `UINode` union in `packages/core/src/spec.ts` and run `npm run schema`.
2. Add a `case` to `renderKind()` in `packages/renderer-shared/src/tree.ts` (the exhaustive `never` check forces this).
3. For framework-specific behaviour, register a component through `components` instead of extending the IR.

---

## ✦ Install and use from npm

The published packages ship prebuilt ESM (`dist/*.js`) plus type declarations (`dist/*.d.ts`), so the CLI and every renderer run on **Node 20+** without a TypeScript loader. The repository itself still runs TypeScript natively on Node 24.

```bash
# once published (the CLI depends on the six @linkerframe/* packages)
npm install linkerframe

# a page file exports a PageDefinition; the consumer package must be ESM
# ("type": "module" in package.json, or use a .mts page file)
npx linkerframe build page.ts
npx linkerframe render --to react --locale zh-CN page.ts --out ./out
npx linkerframe render --to web   --locale zh-CN page.ts --out ./out/preview.html
npx linkerframe render --to flutter page.ts --out ./out/flutter
npx linkerframe package --target android page.ts --out ./out/android
npx linkerframe package --target desktop page.ts --out ./out/desktop
npx linkerframe validate page.ts           # diagnostics only, no files written
npx linkerframe dev page.ts --port 5173    # minimal preview server
```

`--out` accepts a file or a directory (the CLI writes `preview.html` / `App.ts`). For Flutter it is a project directory; `package --target android` also needs the Flutter SDK and an Android toolchain. To verify the packed packages without a registry, build the tarballs in this repository and install them into an empty project:

```bash
npm pack -w linkerframe -w @linkerframe/core -w @linkerframe/renderer-shared \
  -w @linkerframe/runtime -w @linkerframe/renderer-web \
  -w @linkerframe/renderer-react -w @linkerframe/renderer-vue -w @linkerframe/renderer-flutter \
  --pack-destination ./packs

mkdir -p /tmp/consumer && cd /tmp/consumer
npm init -y && npm pkg set type=module
npm install /path/to/LinkerFrame/packs/*.tgz
npx linkerframe build page.ts
```

### Development commands (Node 24+)

```bash
npm ci              # install the pinned toolchain (TypeScript, Biome, Changesets)
npm run typecheck   # tsc --noEmit
npm run lint        # biome check
npm test            # node --test (92 tests)
npm run build       # every package → dist/*.js + dist/*.d.ts
npm run format      # biome format --write
node demo/run.ts    # run sources directly, no build step
```

### Release flow (Changesets)

```bash
npx changeset             # record a release note and choose semver bumps
npm run version-packages  # apply version bumps + changelogs
npm run build && npm test
npm run release           # changeset publish (requires npm login or NPM_TOKEN)
```

The repository never publishes automatically; `npm run release` is the only publishing step and requires registry credentials.

---

## ✦ Quick start

```bash
git clone https://github.com/EasonTechno/LinkerFrame.git
cd LinkerFrame

# Node 24+ runs TypeScript natively: zero dependencies, no build step
node demo/run.ts

# Built-in tests (node:test)
npm test

# CLI: npm link for global use, or run node bin/linkerframe.mjs directly
linkerframe --help
linkerframe build demo/backend/pages/dashboard.ts
linkerframe render --to web   demo/backend/pages/dashboard.ts --out demo/web/preview.html
linkerframe render --to react demo/backend/pages/dashboard.ts --out demo/web/react/App.ts
linkerframe render --to vue   demo/backend/pages/dashboard.ts --out demo/web/vue/App.ts
linkerframe render --to flutter demo/backend/pages/dashboard.ts --out demo/flutter
linkerframe package --target android demo/backend/pages/dashboard.ts --out demo/android
linkerframe package --target desktop demo/backend/pages/dashboard.ts --out demo/desktop

# Same page in Chinese; unknown locales fail loudly and list what is available
linkerframe render --to web demo/backend/pages/dashboard.ts --locale zh-CN --out demo/web/zh-CN/preview.html
```

Output:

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

Open `demo/web/preview.html` and you get an interface **generated entirely from backend logic** — no handwritten frontend.
`demo/web/app/` holds the multi-page demo (home / form / detail), rendered by the same three renderers through a real router and runtime host.
`demo/web/react/App.ts` and `demo/web/vue/App.ts` are component sources you can run directly with `node` (they print SSR HTML), or mount in a real React / Vue project by injecting the framework's own `createElement` / `h`. Chinese previews live under `demo/web/zh-CN/`.

> 💡 Want a different theme? Change `theme: 'brand'` in the backend logic to `'light'` / `'dark'` / `'neon'` and rerun. The UI structure stays the same; the visuals change completely.

---

## ✦ Core concepts

<table>
<tr><td width="180"><b>Page Spec (IR)</b></td><td>The intermediate page representation. A declarative UI tree and the complete vocabulary of a "page". Language-neutral and renderer-neutral.</td></tr>
<tr><td><b>Compiler</b></td><td>Normalizes backend page logic into IR: fills defaults, assigns stable ids, validates structure, loads tokens, validates i18n keys.</td></tr>
<tr><td><b>Token Engine</b></td><td>DTCG-style design-token resolution and theme management. Semantic tones map to concrete colors; renderers never touch hardcoded values.</td></tr>
<tr><td><b>i18n</b></td><td>Text fields may be written as <code>{ t: 'key' }</code>. The IR keeps the key plus its message table; the locale is chosen at render time. The same IR renders in any language.</td></tr>
<tr><td><b>Renderer ABI</b></td><td>Web / React / Vue share one IR→render-tree traversal. Flutter is a code generator that emits a runnable Dart project with a replaceable <code>LinkerHost</code>. SwiftUI is not implemented.</td></tr>
<tr><td><b>Stable id</b></td><td>The compiler assigns every node a stable id, enabling incremental updates and remote patches (SDUI hot updates).</td></tr>
</table>

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for details (also available in [简体中文](docs/zh-CN/ARCHITECTURE.md)).

---

## ✦ Positioning and alternatives

LinkerFrame sits at the **intersection** of three mature categories, doing what each of them leaves unfinished:

| Category | Examples | What they do | What they don't (LinkerFrame's difference) |
|:--|:--|:--|:--|
| **Server-Driven UI** | DivKit, Beagle, Hyperview | Backend JSON → native UI on many platforms | Rigid JSON rules, mobile-only, no token system |
| **Schema → Admin** | Refine, React-Admin, AdminJS | API shape → automatic CRUD | Locked to React/MUI, admin-only |
| **Automatic APIs** | Hasura | Database → GraphQL automatically | Stops at the API, no UI |
| **AI-generated UI** | v0, Lovable, Bolt | Natural language → a whole app | Hard to control, hard to maintain, tokens drift easily |

> **The difference**: language-agnostic backends + one logic compiling to multiple renderers + design tokens as a backend first-class citizen. Nobody currently covers all three at once.

**Honest boundaries**: SDUI trades flexibility for control and has a ceiling on expressiveness; AI generation keeps lowering the barrier. LinkerFrame's moat is the **determinism** AI cannot provide: reproducible, versionable, pixel-consistent across targets, with tokens that never drift.

---

## ✦ Repository layout

```text
LinkerFrame/
├── package.json              # private root: workspaces + shared scripts
├── tsconfig.base.json        # shared compiler options (.ts imports → .js)
├── tsconfig.json             # typecheck program (packages + demo + tests)
├── biome.json                # lint + format
├── .changeset/               # versioning / release config (Changesets)
├── .github/workflows/ci.yml  # test (Node 24) + pack-install (Node 22)
├── scripts/build.mjs         # per-package build (staged cross-package imports)
├── packages/
│   ├── core/                 # @linkerframe/core — IR · Compiler · Token Engine · Host contract
│   │   ├── package.json      # exports → dist/index.js + dist/index.d.ts
│   │   ├── tsconfig.json
│   │   ├── schema/ir.schema.json     # generated from the type source
│   │   ├── scripts/generate-schema.mjs
│   │   └── src/{spec,host,compile,tokens,ir,dtcg,diagnostics,contrast,index}.ts
│   ├── renderer-shared/      # @linkerframe/renderer-shared — IR → render tree
│   ├── runtime/              # @linkerframe/runtime — router · store · host · capabilities
│   ├── renderer-web/         # @linkerframe/renderer-web
│   ├── renderer-react/       # @linkerframe/renderer-react
│   ├── renderer-vue/         # @linkerframe/renderer-vue
│   ├── renderer-flutter/     # @linkerframe/renderer-flutter — IR → runnable Dart project
│   └── cli/                  # linkerframe — build / render / validate / dev / package
├── bin/linkerframe.mjs       # dev-time forwarder (runs directly with node)
├── demo/
│   ├── backend/app.ts        # Multi-page app: routes + runtime host + handlers
│   ├── backend/pages/        # home / form / detail / dashboard (logic only, no UI)
│   ├── run.ts                # One command: compile → IR → previews + parity
│   └── web/                  # Artifacts: IR, preview.html, react|vue previews
├── tests/                    # node:test: core / i18n / nodes / events / runtime / app / CLI
├── types/node-runtime.d.ts   # minimal Node typings (no @types/node dependency)
├── assets/                   # README illustrations (SVG)
├── docs/
│   ├── ARCHITECTURE.md       # English architecture and design decisions
│   └── zh-CN/ARCHITECTURE.md # 简体中文架构文档
├── README.zh-CN.md
└── README.md
```

---

## ✦ Roadmap

- [x] Page Spec (IR) type system + deterministic stable ids
- [x] Compiler (normalization / validation)
- [x] Token Engine (multiple themes)
- [x] Web renderer + runnable demo
- [x] React / Vue renderer adapters (shared IR→render-tree traversal)
- [x] CLI (`linkerframe build` / `linkerframe render --to web|react|vue`)
- [x] Built-in tests (`node --test`: stable ids / tokens / renderer parity / CLI)
- [x] Framework-level i18n (`{ t: 'key' }` refs, render-time locale resolution, `--locale`)
- [x] Installable npm packages (workspaces, `dist/*.js` + `dist/*.d.ts`) and CI (`test` + `pack-install`)
- [x] Changesets release workflow (publishing requires an npm token)
- [x] IR JSON Schema (generated) + `validateIR` / `migrateIR`
- [x] Aggregated diagnostics with stable codes + CLI `--format json`
- [x] DTCG import/export, aliases, theme `extends`, contrast checks
- [x] Component vocabulary: 46 nodes (layout / content / form / feedback / navigation / data)
- [x] Event protocol (`Action` + `on`), real handlers in Web / React / Vue
- [x] `@linkerframe/runtime`: router, signal store, cancellable `call`, lifecycle, injected storage
- [x] `native` escape hatch + capability manifest with `call` authorization
- [x] CLI `validate` / `dev` and a three-page demo app (home / form / detail)
- [x] Flutter renderer (IR → runnable Dart project), Android APK packaging and Electron desktop shell
- [ ] SwiftUI renderer — roadmap item
- [ ] Go / Rust backend SDKs (emitting the same IR)
- [ ] Remote patches / SDUI hot updates

---

## ✦ Part of Zak Matrix · 产品矩阵

<p align="center"><img src="assets/matrix-overview.svg" alt="Zak Matrix overview" width="100%" /></p>

| Level | Product | One-liner | Release |
| --- | --- | --- | --- |
| User apps | [ZakChat](https://github.com/EasonTechno/ZakChat) | Independent IM client (Android + Rust server) | [Releases](https://github.com/EasonTechno/ZakChat/releases) |
| User apps | [ZakMusic](https://github.com/EasonTechno/ZakMusic) | Personal music app | [Releases](https://github.com/EasonTechno/ZakMusic/releases) |
| User apps | [ZakTodo](https://github.com/EasonTechno/ZakTodo) | Cross-platform todo & calendar (Android / iOS / Web + server) | [Releases](https://github.com/EasonTechno/ZakTodo/releases) |
| Developer tools | **[LinkerFrame](https://github.com/EasonTechno/LinkerFrame)** | Write backend page logic once; compile to React / Vue / Flutter UI | [Releases](https://github.com/EasonTechno/LinkerFrame/releases) |
| Contest ecosystem | [USACO AKer](https://github.com/EasonTechno/USACO-AKer) | USACO contest prep desktop workbench | [Releases](https://github.com/EasonTechno/USACO-AKer/releases) |
| Contest ecosystem | [USACO Cert](https://github.com/EasonTechno/USACO-Cert) | Commemorative USACO certificates (unofficial) | [Releases](https://github.com/EasonTechno/USACO-Cert/releases) |

> **Archived**: InstaBox · ZakAgent — archived, no longer maintained.
> **Release channel**: all Zak Matrix projects ship on GitHub (source + Releases). Gitee keeps private archives only and is no longer auto-synced.
> 🌐 Homepage: [imnzak.cn](https://imnzak.cn) · Author: [Eason Zhao (@EasonTechno)](https://github.com/EasonTechno)

---

## ✦ Contributing

Issues and PRs are welcome. The project is in **early preview**: its direction and boundaries are still being shaped. If you are also tired of "rewrite the frontend every time the backend changes", come build it with us.

## ✦ License

MIT © LinkerFrame Contributors

<div align="center">
<br/>
<img src="assets/logo.svg" alt="LinkerFrame" width="56" />
<br/>
<sub><b>the frontend is a compilation target, not a rewrite.</b></sub>
</div>
