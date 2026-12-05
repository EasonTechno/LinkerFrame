# Flutter renderer, Android packaging and the desktop shell

This document covers the S4 target: turning the same Page Spec (IR) into a runnable
Flutter project, packaging that project as an Android debug APK, and wrapping the web
output in a desktop shell.

The Flutter renderer is a **code generator**, not a runtime interpreter. The generated
project does not depend on Node or on `@linkerframe/*`; it depends only on the Flutter SDK.

```bash
linkerframe render  --to flutter <page-file> --out <dir>
linkerframe package --target android <page-file> --out <dir> [--no-build] [--flutter <bin>]
linkerframe package --target desktop <page-file> --out <dir>
```

`--locale` works for both `render --to flutter` and the two `package` targets.

---

## 1. Generated project structure

```text
<dir>/
├── pubspec.yaml                     # flutter + flutter_test only (no third-party deps)
├── analysis_options.yaml
├── lib/
│   ├── main.dart                    # MaterialApp, injects DefaultLinkerHost
│   └── linkerframe/
│       ├── theme.dart               # ThemeTokens → ThemeData / TextTheme
│       ├── i18n.dart                # locale → const message map + lfText()
│       ├── host.dart                # LinkerHost interface, default host, native registry
│       ├── widgets.dart             # stateful input wrappers (TextField/Switch/...)
│       └── page.dart                # generated widget tree
└── test/
    └── widget_test.dart             # smoke test used by `flutter test`
```

Run it with:

```bash
flutter pub get
flutter analyze
flutter test
flutter run
```

---

## 2. Node coverage

All 46 IR node kinds are handled. 45 generate real Flutter widgets; `native` generates a
placeholder widget with a registration point. The table lives in
`packages/renderer-flutter/src/coverage.ts` and is enforced by the
`Record<UINode['kind'], …>` type.

| Group | Nodes | Flutter mapping |
|:--|:--|:--|
| **Skeleton** | `screen` `header` `text` `statGrid` `list` `card` `row` `button` `divider` `spacer` | `Scaffold`/`SafeArea`, `Row`, `Text` + `TextTheme`, `LayoutBuilder` + `Wrap`, list rows, `Container` cards, `FilledButton` / `OutlinedButton` / `TextButton`, `Divider`, `SizedBox` |
| **Layout** | `column` `grid` `stack` `scroll` `safeArea` `section` | `Column`/`Row` with `spacing`, `LayoutBuilder` + `Wrap` with span widths, `Stack`, `SingleChildScrollView`, `SafeArea`, `Column` |
| **Content** | `image` `icon` `badge` `avatar` `chip` `tag` | `Image.network` + `AspectRatio` + `errorBuilder`, Material `Icon`, tinted `Container`, `CircleAvatar`, `ChoiceChip`, bordered `Container` |
| **Form** | `input` `textarea` `switch` `checkbox` `radioGroup` `select` `slider` `form` | `LinkerTextField`, `LinkerSwitchTile`, `LinkerCheckboxTile`, `RadioGroup` + `RadioListTile`, `DropdownButtonFormField`, `Slider`, `Column` + submit button |
| **Feedback** | `alert` `toast` `modal` `sheet` `progress` `skeleton` `empty` | tinted alert container, toast pill, inline overlay card (open) / `SizedBox.shrink` (closed), `LinearProgressIndicator`, gradient skeleton, empty-state `Column` |
| **Navigation** | `tabs` `navBar` `listItem` `breadcrumb` `pagination` | `LinkerTabs` (`ChoiceChip`), back `IconButton` + title, list row, `Wrap` of links, prev/next `IconButton` |
| **Data** | `table` `chart` `virtualList` | `Table` with `TableBorder`, horizontal bar list from chart data, `ListView.builder` repeating `itemTemplate` |
| **Escape hatch** | `native` | `LinkerNative` placeholder + `LinkerNativeRegistry.register(name, builder)` |

Coverage summary printed by the CLI: **45 supported · 1 placeholder**.

---

## 3. Theme, i18n and events

- **Theme** — `ThemeTokens` are emitted as `LinkerTokens` constants (colors, radii,
  `space.unit`, font families, parsed `BoxShadow`) and assembled into `ThemeData` and
  `TextTheme`. Generated widgets only reference `LinkerTokens`; no visual value is
  hardcoded in the page generator.
- **i18n** — the IR keeps keys plus the message table. `i18n.dart` emits a
  `const Map<String, Map<String, String>>` and `lfText(locale, key)` resolves
  `requested locale → defaultLocale → key`. The locale is a `LinkerPage` constructor
  parameter, so the same generated app can switch language at runtime.
- **Events** — `on.press`, `on.change`, `on.submit`, list/tab/breadcrumb actions become
  `LinkerHostScope.of(context).dispatch(LinkerAction(...))`. Input widgets also write to
  the host state path from `{ bind: '…' }`. `LinkerHost` is an interface with a default
  in-memory implementation; replace it wholesale for real networking/routing.
- **Native** — `native` nodes render `LinkerNative(name, props)`; hosts register a builder
  with `LinkerNativeRegistry.register('DeliveryMap', (context, props) => …)`.

---

## 4. Android packaging

`linkerframe package --target android`:

1. runs `flutter create --platforms=android` to add the Android platform directory;
2. overwrites `pubspec.yaml`, `lib/` and `test/` with the generated project;
3. runs `flutter pub get` and `flutter build apk --debug`;
4. prints the APK path (`build/app/outputs/flutter-apk/app-debug.apk`).

`--no-build` stops after step 2. If the Flutter SDK is missing, the Dart sources are still
written and the command prints the exact `flutter create` / `flutter build` commands to run.

Verified on this machine (Flutter 3.47.9, Android SDK 36, JDK 17):

```text
Running Gradle task 'assembleDebug'...                             24.4s
✓ Built build/app/outputs/flutter-apk/app-debug.apk
✅ APK：…/build/app/outputs/flutter-apk/app-debug.apk
```

---

## 5. Desktop shell

`linkerframe package --target desktop` writes:

```text
<dir>/
├── web/index.html     # the existing web renderer output (single file)
├── main.cjs           # Electron main process
├── package.json       # "start": "electron ."
└── README.md
```

Run it with `npm run start`. The window loads `web/index.html`; `LF_SMOKE=1` logs
`[linkerframe] window ready` after `did-finish-load` and quits, which is what the
acceptance smoke test uses.

### Why Electron instead of Tauri

Tauri produces a much smaller binary and is the preferred option, but it requires a Rust
toolchain. This machine has no `cargo`/`rustc` installed, and adding Rust would violate the
"only one new devDependency" constraint. Electron is already a Node package, so the only
new devDependency is `electron` (45.6.1), and the generated shell can resolve it from the
repository's `node_modules` when generated inside the repo. Tauri can be added later behind
the same `package --target desktop` command without changing the IR or the renderer.

The desktop target does not sign or create installers; it is a development shell that
proves the web output can be hosted natively.

---

## 6. Tests and CI

- `tests/flutter.test.ts` checks the generated file set, 46-node coverage, theme/i18n/event
  output, CLI generation, and — when a Flutter SDK is available — real
  `flutter pub get`, `flutter analyze` and `flutter test` on a page containing all 46 nodes.
- `tests/package.test.ts` checks the desktop shell files, and with
  `LINKERFRAME_DESKTOP_SMOKE=1` actually launches Electron and asserts the ready log.
- Without a Flutter SDK the two SDK-dependent tests call `t.skip(...)` with an explanation,
  so CI stays green on a plain Node runner. Set `FLUTTER_BIN=/path/to/flutter` to enable
  them locally.

---

## 7. Known boundaries

- Flutter is a code generator, so changes to the IR require re-running the CLI (this is the
  intended determinism property).
- `modal` / `sheet` render as inline overlay cards rather than imperatively opened routes;
  wire real `showDialog` / `showModalBottomSheet` through the host if needed.
- `chart` renders a data-only horizontal bar list, matching the IR contract (no chart
  library dependency).
- `virtualList` repeats the template; per-item data binding is left to the host.
- Fonts named by tokens are not bundled; Flutter falls back to platform fonts when the
  family is unavailable.
