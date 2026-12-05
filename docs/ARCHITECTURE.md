<div align="center">

<img src="../assets/architecture.svg" alt="LinkerFrame architecture overview" width="100%" />

# LinkerFrame · Architecture and Design Decisions

**Write backend page logic once; compile it to React · Vue · Flutter UIs. Design tokens never drift.** (Flutter is a code generator; SwiftUI is still a roadmap goal.)

<p><b>English</b> · <a href="zh-CN/ARCHITECTURE.md">简体中文</a></p>

</div>

---

## 1. Problem statement

In traditional software, one backend maps to one frontend, glued together with REST. This creates two irreversible kinds of loss:

- **Changing the frontend framework (Rust → Flutter) rewrites the entire project.** Page structure, interactions, and styles are locked into one frontend stack.
- **Changing the backend loses design tokens.** Colors, radii, and spacing are hardcoded across the frontend; once the backend changes, there is no way to map the visual semantics.

Both have the same root cause: **there is no authoritative, technology-neutral description of "what the page looks like."**

LinkerFrame's answer is to insert a **language-neutral, renderer-neutral page representation (Page Spec / IR)** between backend and frontend, fully decoupling "page logic" from "page rendering".

---

## 2. Layered architecture

```
┌──────────────────────────────────────────────────────────────┐
│  Backend Logic            TypeScript · Go · Rust · …          │  ← the only layer developers write
│  data + layout + interaction intent                          │
└───────────────────────────────┬──────────────────────────────┘
                                │  PageDefinition (declarative UI tree)
┌───────────────────────────────▼──────────────────────────────┐
│  Compiler           normalize · fill defaults · stable ids    │
│                     validate structure · validate i18n        │
└───────────────────────────────┬──────────────────────────────┘
                                │
┌───────────────────────────────▼──────────────────────────────┐
│  Page Spec · IR   language-neutral / renderer-neutral · SSOT  │  ← core contract
└───────────────┬───────────────────────────────┬──────────────┘
                │                               │
┌───────────────▼─────────────┐   ┌─────────────▼──────────────┐
│  Token Engine               │   │  Renderer ABI              │
│  DTCG tokens · backend-owned│   │  IR → real UI adapter      │
└───────────────┬─────────────┘   └─────────────┬──────────────┘
                │                               │
                └───────────────┬───────────────┘
                                ▼
        ┌──────────┬──────────┬──────────┬──────────┐
        │  React   │   Vue    │ Flutter  │ SwiftUI  │   ← extend freely
        └──────────┴──────────┴──────────┴──────────┘
```

Three invariants hold the architecture together:

| Invariant | Meaning |
|:--|:--|
| **Change the backend = swap an input** | Any language that emits the same IR leaves everything downstream untouched |
| **Change the frontend = swap a renderer** | Any frontend that implements the Renderer ABI leaves everything upstream untouched |
| **IR and tokens never change** | They are the single source of truth and the most stable part of the architecture |

---

### 2.1 Package structure and build

The repository is an npm workspaces monorepo (`packages/*`). Every package is independently installable, publishes prebuilt ESM plus declarations, and keeps the source tree directly runnable on Node 24.

| Package | Responsibility | Depends on |
|:--|:--|:--|
| `@linkerframe/core` | IR types, compiler, token engine | — |
| `@linkerframe/renderer-shared` | IR → render-tree traversal, render-time i18n | core |
| `@linkerframe/runtime` | In-memory router, signal store, action reducer, capability checks | core |
| `@linkerframe/renderer-web` | render tree → HTML string | core, renderer-shared |
| `@linkerframe/renderer-react` | render tree → React elements + string SSR | core, renderer-shared |
| `@linkerframe/renderer-vue` | render tree → Vue VNodes + string SSR | core, renderer-shared |
| `@linkerframe/renderer-flutter` | IR + tokens → runnable Dart/Flutter project (code generator) | core |
| `linkerframe` (CLI) | `build` / `render` / `package`, argument parsing | core, renderer-web, renderer-react, renderer-vue, renderer-flutter |

```text
core ─┬─► renderer-shared ─┬─► renderer-web ───┐
      │                    ├─► renderer-react ─┤
      │                    └─► renderer-vue ───┤
      ├─► renderer-web ────────────────────────┤
      ├─► renderer-react ──────────────────────┤
      └─► renderer-vue ────────────────────────┤
                                               └─► cli (linkerframe) ─► core
```

Each package has its own `package.json` (`type: module`, `exports` with `types` + `import`, `files: ["dist"]`) and `tsconfig.json`. `npm run build` compiles every package to `dist/*.js` + `dist/*.d.ts`.

Two constraints shape the build:

- **Source stays directly executable.** Packages import each other through repo-relative `.ts` paths, so `node demo/run.ts` and `node --test` run the sources on Node 24 with no build step.
- **Published output must be self-contained.** A tarball ships only `dist/`, where cross-package imports must be npm package names. The build compiles a staged copy of each package in dependency order, rewriting cross-package imports to `@linkerframe/*`; TypeScript's `rewriteRelativeImportExtensions` turns intra-package `.ts` specifiers into `.js`, and a post-build pass fixes declaration files (which keep `.ts` specifiers) and verifies that no source path survives.

Engines are split by entry point: the repository (source path) requires Node `>=24`, while the published packages declare Node `>=20` because `dist/*.js` is plain ESM. CI runs typecheck/lint/test/build on Node 24 and repacks every package, installs the tarballs into an empty Node 22 project, and runs the CLI from `dist` (the `test` and `pack-install` jobs in `.github/workflows/ci.yml`). Releases use Changesets: `npx changeset` records a release note, `npm run version-packages` bumps versions, and `npm run release` publishes with an npm token.

---

## 3. Page Spec (IR): the vocabulary of a page

The IR is a declarative UI tree defined in [`packages/core/src/spec.ts`](../packages/core/src/spec.ts). It is the complete vocabulary of a "page"; anything beyond this vocabulary is outside the current version's capability boundary.

The node union (simplified; text fields are `LocalizedText = string | { t: string }`):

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

Every node may carry three generic fields:

- `id?` — a stable id (assigned by the compiler; see §4);
- `tone?` — a **semantic tone** (`brand` / `accent` / `success` / `warn` / `danger` / `neutral`) resolved to a concrete color by the token engine; nodes never hardcode colors;
- `gap?` — a spacing multiplier (multiplied by `token.space.unit`).

A backend "page logic" function returns a `PageDefinition`:

```ts
export interface PageDefinition {
  route: string;                    // e.g. "dashboard"
  theme?: string;                   // which token theme (backend-controlled)
  root: UINode;                     // root node, must be a screen
  data?: Record<string, unknown>;   // backend data snapshot for audit / replay
  i18n?: {                          // optional: locale-independent message table
    defaultLocale: string;
    locales: Record<string, Record<string, string>>;
  };
}
```

> **Why a declarative tree instead of template strings?** A tree can be programmatically validated, diffed, patched incrementally, and serialized across languages; template strings cannot. The structure of the IR is the prerequisite for every later capability (stable ids, remote hot updates, multi-renderer consistency).

---

## 4. Compiler: from logic to normalized IR

Implementation: [`packages/core/src/compile.ts`](../packages/core/src/compile.ts). It outputs a `CompiledPage`:

```ts
export interface CompiledPage {
  irVersion: 1;        // IR contract version, carried by every compiled artifact
  route: string;
  theme: ThemeTokens;
  spec: UINode;        // normalized (stable ids assigned)
  nodeCount: number;
  createdAt: string;
  i18n?: I18nConfig;   // key + message table; never resolved into one language
}
```

1. **Validate structure**: `page.root` must exist and have `kind === 'screen'`, otherwise throw. The root of the IR is always a whole page.
2. **Validate i18n**: `defaultLocale` must exist in `locales`; every `{ t: 'key' }` reference must exist in the default locale. Errors include the node path (e.g. `root.children[0] (header).title`) and never silently degrade.
3. **Normalize**: recursively assign a **stable id** to nodes without one, in the form `${parentId}.${kind}.${index}`, e.g. `dashboard.screen.1.card.3.statGrid.4`.
4. **Load tokens**: resolve `ThemeTokens` from `page.theme` (falling back to `brand`).
5. **Audit**: record `nodeCount` and `createdAt`, making every compiled artifact reproducible, versionable, and auditable.

**Why stable ids matter**: they are the anchors for incremental updates and remote patches. As long as the page structure does not change, node ids do not change; clients can replace only the changed subtree instead of repainting the whole page. This is the foundation for future SDUI hot updates.

> **Determinism**: given the same input and compile order, `compile()` produces the same IR structure. This is LinkerFrame's moat against "AI-generated UI" — reproducible, not different every time.

---

## 5. Token Engine: design tokens as first-class citizens

Implementation: [`packages/core/src/tokens.ts`](../packages/core/src/tokens.ts). Tokens have four groups:

```ts
export interface ThemeTokens {
  name: string;
  color: { bg; surface; surfaceAlt; border; text; textMuted;
           brand; accent; success; warn; danger; onBrand };
  radius: { sm; md; lg; pill };
  space: { unit: number };          // spacing base unit (currently 4)
  font:   { display; body; mono };
  shadow: { card };
}
```

Four themes ship built in: `brand` (the default dark brand theme), `light`, `dark`, and `neon`. Renderers **only understand semantics** and dereference through two functions:

```ts
toneColor(theme, 'success')  // semantic → concrete color
sp(theme, 4)                 // spacing multiplier → "16px"
```

**This is the mechanical guarantee that "changing the backend never loses design tokens"**: tokens are part of the backend's output and travel with the IR; renderers have no hardcoded colors to lose. Swap in a backend that emits the same semantic tokens and the visual semantics do not drift at all.

---

## 6. i18n: language is chosen at render time

Implementation: [`packages/renderer-shared/src/i18n.ts`](../packages/renderer-shared/src/i18n.ts).

The IR stays language-neutral. Text fields may be plain strings or references:

```ts
{ kind: 'button', label: { t: 'dashboard.export' }, action: 'export' }
```

The compiled IR keeps **the key plus the message table**; it never resolves text into a concrete language:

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

### 6.1 Resolution rules

`resolveText(value, page, locale)`:

1. A plain string is returned unchanged (backward compatible).
2. A `{ t: 'key' }` reference resolves through `requested locale → defaultLocale`.
3. If neither locale has the key, it **throws** — never returns an empty string. Errors name the key, the requested locale, and the fallback locale.

If no locale is supplied, renderers use `ir.i18n.defaultLocale`; if the page has no `i18n`, they use `en`.

### 6.2 Validation at compile time, errors at render time

- `compile()` rejects a `defaultLocale` that is not in `locales`, a key missing from the default locale, and key references on a page without an `i18n` table. Error messages include the node path.
- Renderers reject a missing key for the requested locale and its default fallback. This is deliberate: a missing translation is a bug that must surface, not a blank line in production.

### 6.3 One IR, many languages

The locale is a render-time option:

```ts
renderPage(page, { locale: 'zh-CN' });            // Web
renderToStaticMarkup(page, { locale: 'zh-CN' });  // React
renderToString(page, { locale: 'zh-CN' });        // Vue
```

The CLI exposes the same switch: `linkerframe build|render … --locale <tag>`. Unknown locales fail with exit code 2 and list the available locales (`en | zh-CN`). The same IR, rendered with the same locale, produces identical text in all three renderers (covered by parity tests).

---

## 7. Renderer ABI: IR → render tree → target format

A "renderer" is an adapter that turns `(IR, ThemeTokens)` into real UI. To avoid writing traversal and style computation three times, the ABI is split into two layers:

```
IR node ──renderer-shared──► render tree RElement ──each renderer──► HTML / React Element / Vue VNode
```

### 7.1 Shared layer: IR → render tree

Implementation: [`packages/renderer-shared/src/tree.ts`](../packages/renderer-shared/src/tree.ts). It performs one exhaustive traversal and emits framework-agnostic plain data:

```ts
interface RElement {
  tag: string;                        // 'div' | 'button' | 'span' …
  attrs: Record<string, string>;      // data-lf-id / data-lf-action / data-lf-route …
  style: Record<string, string>;      // inline styles computed from ThemeTokens
  children: (RElement | string)[];
}

buildElement(node, theme, context?)   // one node (context carries page + locale)
buildPage(page, options?)             // whole page (route/theme metadata)
collectIds(tree)                      // tests / debugging
```

Invariants:

- **Colors only from semantics**: every color is resolved through `toneColor(theme, tone)` and every gap through `sp(theme, n)`; the shared layer contains no hardcoded colors.
- **Ids pass through**: every IR node's `id` becomes `data-lf-id`, preserved in React / Vue too, so incremental updates can locate nodes.
- **Text resolves once**: `LocalizedText` fields go through the shared `resolveText()` using the page's `i18n` table and the render-time locale. Renderers themselves never know about locales.
- **Exhaustive switch**: an unknown `kind` throws (`const _exhaustive: never`); adding a node type forces a compile-time update.

### 7.2 The three renderers only serialize

| Renderer | Implementation | Public API | Output |
|:--|:--|:--|:--|
| Web | [`renderer-web`](../packages/renderer-web/src/index.ts) | `renderNode` / `renderPage` / `renderDocument` | HTML string |
| React | [`renderer-react`](../packages/renderer-react/src/index.ts) | `createNodeView(createElement?, options?)` / `renderPage` / `renderToStaticMarkup` | React elements / HTML |
| Vue | [`renderer-vue`](../packages/renderer-vue/src/index.ts) | `createNodeView(h?, options?)` / `renderPage` / `renderToString` | Vue VNodes / HTML |
| Flutter | [`renderer-flutter`](../packages/renderer-flutter/src/index.ts) | `generateFlutterProject(page)` / `emitPage(page)` | Runnable Dart project |

- The React renderer converts kebab-case styles to camelCase; `createNodeView` uses a built-in `createElement` shaped like React's, and real projects can inject `React.createElement`. `renderToStaticMarkup()` is a zero-dependency string SSR.
- The Vue renderer hands the render tree to `h()`; the default `h()` produces plain `{ type, props, children }` objects, and real projects can inject Vue's `h`. `renderToString()` is a minimal SSR serializer for tests.
- The Web renderer serializes the render tree directly to HTML with `serialize()`.

**Consistency is testable**: all three renderers consume the same IR and produce identical element counts, `data-lf-id` sequences, and even HTML text (see `tests/renderers.test.ts` and `tests/i18n.test.ts`). That is the value of the ABI — renderers do not know about each other; the IR and the render tree are their only shared language.

### 7.3 Safety and business boundaries

- **XSS safety**: all text and attribute values pass through the shared `escapeHtml()` (`& < > "`).
- **Zero business logic**: renderers do not know the words "revenue" or "users"; they only know `statGrid` / `list` / `button`. All business semantics stay in the IR.

---

## 8. End-to-end data flow

Using `node demo/run.ts` as an example ([`demo/run.ts`](../demo/run.ts)):

```
demo/backend/pages/dashboard.ts   ← backend page logic (logic only, no UI)
        │  dashboard() → PageDefinition (with en / zh-CN message tables)
        ▼
compile(page)                     ← normalize + deterministic stable ids + tokens + i18n validation
        │  → CompiledPage { irVersion, spec, theme, nodeCount, i18n }
        ├──────────────► demo/web/page.ir.json    （IR audit snapshot, language-neutral）
        │
        ├─ buildPage(page, { locale }) ─► render tree (renderer-shared, one traversal)
        │        │
        │        ├─ renderer-web  ─► demo/web/preview.html
        │        ├─ renderer-react ─► demo/web/react/preview.html   (+ App.ts component source)
        │        └─ renderer-vue  ─► demo/web/vue/preview.html     (+ App.ts component source)
        │
        └─ repeat for locale zh-CN ─► demo/web/zh-CN/…
        ▼
   parity check: for each locale, node counts and data-lf-id sequences must match across renderers;
                 across locales, node counts must be identical.
```

For the example page: `route = dashboard`, `theme = brand`, `nodes = 10`, `locales = en (default) · zh-CN`. Change `theme: 'brand'` in `dashboard.ts` to `'light'` / `'dark'` / `'neon'` and rerun: the IR structure is unchanged and the visuals are completely different — a direct demonstration of structure/token decoupling. Change `--locale` and the text changes while the structure and ids stay identical — a direct demonstration of IR/language decoupling.

The `linkerframe` CLI reuses the same pipeline: `build` emits IR JSON; `render --to web|react|vue|flutter [--locale <tag>]` emits HTML, runnable component sources, or a Flutter project; `package --target android|desktop` builds an APK or an Electron shell (see [`packages/cli/src/index.ts`](../packages/cli/src/index.ts) and [`docs/FLUTTER.md`](FLUTTER.md)).

---

## 9. Design decisions and trade-offs

| Decision | Choice | Rationale / trade-off |
|:--|:--|:--|
| IR shape | Declarative JSON tree | Validatable, patchable, cross-language serializable; the cost is expressiveness limited by the vocabulary |
| Token ownership | Backend first-class citizen | Guarantees cross-target consistency and no drift when backends change; the cost is that the backend must understand design semantics |
| Node ids | Stable, assigned at compile time | Enables incremental updates and remote hot updates; depends on the "stable structure" constraint |
| Renderer contract | Exhaustive switch + `never` fallback | Forces compile-time coverage of every node type, preventing silent missing renders |
| i18n storage | Keys + message tables in the IR; resolution at render time | One IR renders in any language; the cost is that missing keys must be handled explicitly |
| Demo runtime | Native TypeScript on Node 24 | Zero build, zero dependencies for the whole pipeline; lowers the barrier to entry |
| Text output | Full `esc()` escaping | Eliminates XSS at the rendering boundary; business code does not need to care |

**Known boundaries (stated honestly)**:

- **Expressiveness ceiling**: the IR is a closed vocabulary; complex custom interactions require extending node types or providing an escape hatch.
- **Cross-target consistency ≠ pixel-perfect equality**: font metrics and system controls differ by platform. LinkerFrame guarantees **consistent tokens and layout semantics**, not identical pixels.
- **Performance**: traversing structured IR needs sensible diff / caching strategies; very large pages are a future optimization target.
- **i18n runtime cost**: text is resolved per render. This is negligible today; caching the resolved tree per locale is the obvious next step.

---

## 10. Contracts and versioning

IR and tokens are contracts: every artifact carries a version, every failure is a typed diagnostic, and the schema is generated rather than maintained by hand.

### 10.1 Generated JSON Schema

`packages/core/schema/ir.schema.json` is JSON Schema 2020-12 generated by `packages/core/scripts/generate-schema.mjs`. Its root is the `IRArtifact` interface (`packages/core/src/ir.ts`); the script uses the TypeScript type checker, so imported types (`ThemeTokens`, `I18nConfig`), unions (`LocalizedText`, `Tone`), intersections (`NodeBase & {…}`) and the recursive `UINode` all become `$defs`/`$ref` automatically. The generated schema is also emitted as `src/ir-schema.generated.ts`, which `validateIR()` interprets at runtime — one source of truth for design time and runtime.

`validateIR(ir)` returns `{ ok, diagnostics }` and never throws. `npm run schema:check` fails when the committed schema is stale.

### 10.2 Versioning and migration

`IR_VERSION` (currently `1`) is copied into every compiled artifact. `migrateIR(ir)` runs an ordered migration registry:

- artifacts without `irVersion` are treated as legacy v0 and upgraded to v1;
- an older version without a migration path fails with `IRMigrationError` / `LF3102`;
- a newer-than-supported version fails with `IRMigrationError` / `LF3103`, and the error carries `supportedVersions`.

Migrated output is validated again, so a migration can never silently produce an invalid IR.

### 10.3 Diagnostics as the error contract

`Diagnostic { code, severity, path, message }` is shared by the compiler, schema validation, DTCG import and contrast checks. `code` is stable API; `path` identifies a node (`dashboard.children[0].title`) rather than a log line. The compiler collects all errors and throws one `CompileError` with the full list; the CLI prints them or emits JSON with `--format json`. Contrast failures are `warning` severity and never block compilation.

### 10.4 DTCG and accessibility

`importDTCG()` / `exportDTCG()` implement the W3C DTCG shape (`$value`, `$type`, nested groups, `$description`, `$extensions`). Aliases are whole-value references resolved recursively with cycle detection. `$extensions["com.linkerframe.theme"]` carries `name` and `extends`, so a DTCG document can inherit a built-in theme and override only what changes. `contrastRatio()` / `checkContrast()` use the WCAG 2.x formula (black-on-white = 21:1) and expose insufficient semantic pairs as `LF4001` warnings.

---

## 11. Events and runtime

A page becomes an application when a node can *do* something. The IR expresses intent, never behaviour:

```ts
interface Action {
  type: 'submit' | 'navigate' | 'call' | 'set' | 'open';
  target: string;
  payload?: Record<string, unknown>;
}

interface NodeEvents {
  press?: Action; change?: Action; submit?: Action; focus?: Action; blur?: Action;
}

{ kind: 'button', label: 'Details', action: 'details',
  on: { press: { type: 'navigate', target: '/detail/A-1001' } } }
```

### 11.1 Renderers bind real handlers

The shared render tree keeps two parallel representations of every event: a `data-lf-on-<event>` attribute carrying the Action as JSON (so static HTML can delegate) and an `actions` map (so framework renderers can bind natively). Because both derive from the same Action, all three renderers still produce identical SSR markup.

| Renderer | Binding | Host call |
|:--|:--|:--|
| Web | delegation script injected by `renderDocument` | `window.__linkerframeHost.dispatch(action)` (hash routing fallback) |
| React | real `onClick` / `onChange` / `onSubmit` props | `dispatch(action)` |
| Vue | `onClick` / `onSubmit` props (= `@click` / `@submit`) | `dispatch(action)` |

Form submission merges the DOM field values into `payload.fields` before dispatch, so a `submit` action always carries the form's data.

### 11.2 The LinkerHost contract

Renderers depend on one interface and nothing else:

```ts
interface LinkerHost {
  dispatch(action: Action): unknown;
  navigate(route: string, params?: Record<string, string>): unknown;
  call(name: string, payload?: Record<string, unknown>): unknown;
  set(path: string, value: unknown): void;
  getState(): Record<string, unknown>;
}
```

`@linkerframe/runtime` is the default implementation and can be replaced wholesale (Redux, Vuex, a real history router) without touching any renderer.

### 11.3 Router, store, side effects, lifecycle, persistence

- **Router** — `createRouter({ routes, initial })`. Routes are `path → page factory`; `:param` segments and query strings become `RouteContext`; `navigate` pushes a back stack, `back()` pops it.
- **Store** — `createStore(initial)` exposes `get` / `set` / `update` / `subscribe` / `snapshot` with path syntax `a.b[0].c`. `set` auto-creates intermediate levels; `subscribe` filters by path ancestry.
- **Side effects** — `call` looks up a handler registered via `host.register(name, handler)`. Calls are async and cancellable: starting a new call to the same handler aborts the previous `ctx.signal`. State transitions (`loading → success | error | cancelled`) are observable through `host.onCall`.
- **Lifecycle** — `PageDefinition.lifecycle = { onMount, onUnmount, onFocus }`; the host fires `onUnmount` then `onFocus` on route changes.
- **Persistence** — the host receives an injected `StorageAdapter`; it never touches `localStorage` directly. `persist()` / `hydrate()` round-trip the state tree (optionally limited by `persistPaths`).

---

## 12. Extension mechanism

### 12.1 Native escape hatch

Any node may be `{ kind: 'native', name, props }`. The shared layer renders a dashed placeholder carrying `data-lf-native` and `data-lf-props`; the Web renderer logs a one-time warning. React and Vue accept a component registry:

```ts
const NodeView = createNodeView(React.createElement, {
  components: { DeliveryMap: MyMapComponent },
});
```

### 12.2 Capability manifest

An app declares what `call` may touch. The runtime rejects undeclared capabilities (`LF6001`) and network targets outside the allow-list (`LF6002`). Only `call` targets whose namespace is a declared capability (`network.*`, `storage.*`, `camera.*`, …) are checked, so ordinary handlers such as `orders.create` are unaffected.

```ts
capabilities: {
  network: { hosts: ['api.example.com'] },
  storage: true, notifications: false, clipboard: false, camera: false, webview: false,
}
```

### 12.3 Registering a third-party node

1. Add the kind to the `UINode` union in `packages/core/src/spec.ts`; run `npm run schema`.
2. Add a `case` in `renderKind()` (`packages/renderer-shared/src/tree.ts`); the exhaustive `never` check forces it.
3. Prefer the `components` registry over new IR nodes for framework-specific rendering.

---

## 13. Roadmap

- [x] Page Spec (IR) type system + stable ids
- [x] Compiler (normalization / validation / token loading / i18n validation)
- [x] Token Engine (four themes)
- [x] Web renderer + runnable demo
- [x] React / Vue renderer adapters
- [x] CLI (`linkerframe build` / `render --to <target>` / `--locale`)
- [x] Framework-level i18n (render-time locale resolution)
- [x] Installable npm packages (workspaces, `dist/*.js` + `dist/*.d.ts`) and CI (`test` + `pack-install`)
- [x] Changesets release workflow (publishing requires an npm token)
- [x] IR JSON Schema (generated) + `validateIR` / `migrateIR`
- [x] Aggregated diagnostics with stable codes + CLI `--format json`
- [x] DTCG import/export, aliases, theme `extends`, contrast checks
- [x] Component vocabulary (46 nodes) + event protocol + `@linkerframe/runtime`
- [x] Native escape hatch, capability manifest, CLI `validate` / `dev`, multi-page demo
- [x] Flutter renderer (IR → runnable Dart project), Android APK packaging, Electron desktop shell
- [ ] SwiftUI renderer — roadmap item
- [ ] Go / Rust backend SDKs (emitting the same IR)
- [ ] Remote patches / SDUI hot updates

---

<div align="center">
<br/>
<img src="../assets/logo.svg" alt="LinkerFrame" width="48" />
<br/>
<sub><b>the frontend is a compilation target, not a rewrite.</b></sub>
</div>
