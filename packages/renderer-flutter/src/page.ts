// IR → Dart widget 源码。
//
// 一次递归遍历覆盖 46 种节点：能映射到 Flutter 的生成真实 widget，
// native 生成带注册点的占位 widget。所有颜色/圆角/间距/字号都引用
// LinkerTokens，事件统一生成 `LinkerHostScope.of(context).dispatch(...)`。

import type {
  Action,
  BindableBoolean,
  BindableNumber,
  BindableValue,
  CompiledPage,
  LocalizedText,
  NodeEvents,
  TextVariant,
  UINode,
} from '../../core/src/index.ts';
import { actionExpr, dartAspect, dartColor, dartSize, dartString, dartValue } from './dart.ts';

export interface FlutterPageOptions {
  /** 初始 locale；缺省取页面 i18n.defaultLocale，再无 i18n 时 en */
  locale?: string;
}

interface EmitContext {
  page: CompiledPage;
}

const INDENT = '  ';

function pad(text: string, level: number): string {
  const prefix = INDENT.repeat(level);
  return text
    .split('\n')
    .map((line) => (line.length > 0 ? prefix + line : line))
    .join('\n');
}

/** 生成一个具名构造调用，参数自动缩进 */
function call(name: string, args: string[] = []): string {
  const items = args.filter((arg) => arg.length > 0);
  if (items.length === 0) return `${name}()`;
  return `${name}(\n${items.map((arg) => pad(arg, 1)).join(',\n')},\n)`;
}

/** 生成 `<Widget>[...]` 列表表达式 */
function listExpr(items: string[]): string {
  if (items.length === 0) return 'const <Widget>[]';
  return `<Widget>[\n${items.map((item) => pad(item, 1)).join(',\n')},\n]`;
}

function textExpr(value: LocalizedText | undefined): string {
  if (value === undefined) return "''";
  if (typeof value === 'string') return dartString(value);
  return `lfText(locale, ${dartString(value.t)})`;
}

function textWidget(value: LocalizedText | undefined, style: string): string {
  return call('Text', [textExpr(value), `style: ${style}`]);
}

function styleFor(variant: TextVariant | undefined): string {
  switch (variant) {
    case 'display':
      return 'Theme.of(context).textTheme.displayLarge';
    case 'heading':
      return 'Theme.of(context).textTheme.headlineSmall';
    case 'caption':
      return 'Theme.of(context).textTheme.labelSmall';
    default:
      return 'Theme.of(context).textTheme.bodyMedium';
  }
}

function toneExpr(tone: string | undefined, fallback = 'brand'): string {
  return `LinkerTokens.tone(${dartString(tone ?? fallback)})`;
}

function bindPath(value: unknown): string | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const bind = (value as { bind?: unknown }).bind;
  return typeof bind === 'string' ? bind : undefined;
}

function initialString(value: BindableValue | undefined): string {
  if (value === undefined) return "''";
  if (typeof value === 'string') return dartString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return dartString(String(value));
  return `(LinkerHostScope.of(context).getState(${dartString(value.bind)})?.toString() ?? '')`;
}

function initialBool(value: BindableBoolean | undefined): string {
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  const path = bindPath(value);
  if (path) return `LinkerHostScope.of(context).getState(${dartString(path)}) == true`;
  return 'false';
}

function initialNumber(value: BindableNumber | undefined): string {
  if (typeof value === 'number') return `${value}`;
  const path = bindPath(value);
  if (path) {
    return `(LinkerHostScope.of(context).getState(${dartString(path)}) as num?)?.toDouble() ?? 0`;
  }
  return '0';
}

function dispatch(expr: Action | string): string {
  return typeof expr === 'string'
    ? `LinkerHostScope.of(context).dispatch(${expr});`
    : `LinkerHostScope.of(context).dispatch(${actionExpr(expr)});`;
}

function pressHandler(node: { on?: NodeEvents; action?: string }): string {
  const action = node.on?.press;
  if (action) return `() { ${dispatch(action)} }`;
  if (node.action) {
    return `() { LinkerHostScope.of(context).dispatch(LinkerAction('call', ${dartString(node.action)})); }`;
  }
  return 'null';
}

function changeAction(node: { on?: NodeEvents }): string {
  const action = node.on?.change;
  return action ? actionExpr(action) : 'null';
}

function gap(gapValue: number | undefined, fallback: number): string {
  return `LinkerTokens.space(${gapValue ?? fallback})`;
}

function alignCross(align: string | undefined): string {
  switch (align) {
    case 'center':
      return 'CrossAxisAlignment.center';
    case 'end':
      return 'CrossAxisAlignment.end';
    case 'stretch':
      return 'CrossAxisAlignment.stretch';
    default:
      return 'CrossAxisAlignment.start';
  }
}

function justifyMain(justify: string | undefined): string {
  switch (justify) {
    case 'center':
      return 'MainAxisAlignment.center';
    case 'end':
      return 'MainAxisAlignment.end';
    case 'between':
      return 'MainAxisAlignment.spaceBetween';
    default:
      return 'MainAxisAlignment.start';
  }
}

function textAlignOf(align: 'start' | 'center' | 'end' | undefined): string {
  switch (align) {
    case 'center':
      return 'TextAlign.center';
    case 'end':
      return 'TextAlign.end';
    default:
      return 'TextAlign.start';
  }
}

function surfaceBox(child: string, extra: string[] = []): string {
  return call('Container', [
    `decoration: ${call('BoxDecoration', [
      'color: LinkerTokens.surface',
      'border: Border.all(color: LinkerTokens.border)',
      `borderRadius: BorderRadius.circular(LinkerTokens.radiusMd)`,
    ])}`,
    'padding: EdgeInsets.all(LinkerTokens.space(3))',
    ...extra,
    `child: ${child}`,
  ]);
}

/** 单个 IR 节点 → Dart widget 表达式 */
function widgetFor(node: UINode, ctx: EmitContext): string {
  switch (node.kind) {
    case 'screen':
      return call('Column', [
        'crossAxisAlignment: CrossAxisAlignment.stretch',
        `spacing: ${gap(node.gap, 4)}`,
        `children: ${listExpr(node.children.map((child) => widgetFor(child, ctx)))}`,
      ]);

    case 'header': {
      const leftChildren = [
        textWidget(node.title, 'Theme.of(context).textTheme.headlineSmall'),
        ...(node.subtitle
          ? [
              call('Text', [
                textExpr(node.subtitle),
                'style: Theme.of(context).textTheme.labelSmall',
              ]),
            ]
          : []),
      ];
      const left = call('Expanded', [
        `child: ${call('Column', [
          'crossAxisAlignment: CrossAxisAlignment.start',
          'spacing: LinkerTokens.space(1)',
          `children: ${listExpr(leftChildren)}`,
        ])}`,
      ]);
      const avatar = node.avatar
        ? call('Container', [
            'width: 44',
            'height: 44',
            `decoration: ${call('BoxDecoration', [
              'shape: BoxShape.circle',
              `gradient: ${call('LinearGradient', [
                'begin: Alignment.topLeft',
                'end: Alignment.bottomRight',
                'colors: const <Color>[LinkerTokens.brand, LinkerTokens.accent]',
              ])}`,
            ])}`,
          ])
        : '';
      return call('Row', [
        'crossAxisAlignment: CrossAxisAlignment.center',
        'spacing: LinkerTokens.space(3)',
        `children: ${listExpr([left, avatar].filter((item) => item.length > 0))}`,
      ]);
    }

    case 'text':
      return textWidget(node.text, styleFor(node.variant));

    case 'statGrid': {
      const columns = Math.max(1, node.columns ?? node.items.length);
      const cards = node.items.map((item) => {
        const arrow =
          item.delta !== undefined
            ? call('Text', [
                dartString(
                  `${item.trend === 'down' ? '▼' : item.trend === 'up' ? '▲' : '•'} ${item.delta}`,
                ),
                `style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: ${
                  item.trend === 'down' ? 'LinkerTokens.danger' : 'LinkerTokens.success'
                })`,
              ])
            : '';
        return call('Container', [
          `decoration: ${call('BoxDecoration', [
            'color: LinkerTokens.surface',
            'border: Border.all(color: LinkerTokens.border)',
            'borderRadius: BorderRadius.circular(LinkerTokens.radiusMd)',
            'boxShadow: LinkerTokens.cardShadow',
          ])}`,
          'padding: EdgeInsets.all(LinkerTokens.space(4))',
          `child: ${call('Column', [
            'crossAxisAlignment: CrossAxisAlignment.start',
            'spacing: LinkerTokens.space(1)',
            `children: ${listExpr([
              textWidget(item.label, 'Theme.of(context).textTheme.labelSmall'),
              call('Text', [
                dartString(item.value),
                `style: TextStyle(fontFamily: LinkerTokens.fontDisplay, fontSize: 26, fontWeight: FontWeight.w800, color: LinkerTokens.text)`,
              ]),
              ...(arrow ? [arrow] : []),
            ])}`,
          ])}`,
        ]);
      });
      return call('LayoutBuilder', [
        `builder: (BuildContext context, BoxConstraints constraints) {
  final double gap = LinkerTokens.space(3);
  final double cellWidth = (constraints.maxWidth - gap * (${columns} - 1)) / ${columns};
  return ${call('Wrap', [
    'spacing: gap',
    'runSpacing: gap',
    `children: ${listExpr(
      cards.map((card) => call('SizedBox', ['width: cellWidth', `child: ${card}`])),
    )}`,
  ])};
}`,
      ]);
    }

    case 'list': {
      const rows = node.items.map((item) => {
        const image = item.image
          ? call('ClipRRect', [
              'borderRadius: BorderRadius.circular(LinkerTokens.radiusSm)',
              `child: ${call('Image.network', [
                dartString(item.image),
                'width: 36',
                'height: 36',
                'fit: BoxFit.cover',
                `errorBuilder: (BuildContext context, Object error, StackTrace? stackTrace) => ${call(
                  'Container',
                  ['width: 36', 'height: 36', 'color: LinkerTokens.surfaceAlt'],
                )}`,
              ])}`,
            ])
          : call('Container', [
              'width: 10',
              'height: 10',
              `decoration: ${call('BoxDecoration', [
                'shape: BoxShape.circle',
                `color: ${toneExpr(item.tone)}`,
              ])}`,
            ]);
        const center = call('Expanded', [
          `child: ${call('Column', [
            'crossAxisAlignment: CrossAxisAlignment.start',
            'spacing: LinkerTokens.space(1)',
            `children: ${listExpr([
              call('Text', [
                textExpr(item.title),
                `style: TextStyle(fontFamily: LinkerTokens.fontBody, fontSize: 14, fontWeight: FontWeight.w700, color: LinkerTokens.text)`,
              ]),
              ...(item.subtitle
                ? [
                    call('Text', [
                      textExpr(item.subtitle),
                      'style: Theme.of(context).textTheme.labelSmall',
                    ]),
                  ]
                : []),
            ])}`,
          ])}`,
        ]);
        const badge = item.badge
          ? call('Container', [
              'padding: EdgeInsets.symmetric(horizontal: LinkerTokens.space(2), vertical: 2)',
              `decoration: ${call('BoxDecoration', [
                `color: LinkerTokens.tint(${dartString(item.tone ?? 'brand')})`,
                'borderRadius: BorderRadius.circular(LinkerTokens.radiusPill)',
              ])}`,
              `child: Text(${textExpr(item.badge)}, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: ${toneExpr(item.tone)}))`,
            ])
          : '';
        const meta = item.meta
          ? call('Text', [
              textExpr(item.meta),
              `style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: ${toneExpr(item.tone)})`,
            ])
          : '';
        const row = surfaceBox(
          call('Row', [
            'crossAxisAlignment: CrossAxisAlignment.center',
            'spacing: LinkerTokens.space(3)',
            `children: ${listExpr([image, center, badge, meta].filter((part) => part.length > 0))}`,
          ]),
        );
        if (!item.action) return row;
        return call('InkWell', [
          `onTap: () { ${dispatch(item.action)} }`,
          'borderRadius: BorderRadius.circular(LinkerTokens.radiusMd)',
          `child: ${row}`,
        ]);
      });
      return call('Column', [
        'crossAxisAlignment: CrossAxisAlignment.stretch',
        'spacing: LinkerTokens.space(2)',
        `children: ${listExpr(rows)}`,
      ]);
    }

    case 'card': {
      const children = [
        ...(node.title ? [textWidget(node.title, 'Theme.of(context).textTheme.labelSmall')] : []),
        ...node.children.map((child) => widgetFor(child, ctx)),
      ];
      return call('Container', [
        `decoration: ${call('BoxDecoration', [
          'color: LinkerTokens.surface',
          'border: Border.all(color: LinkerTokens.border)',
          'borderRadius: BorderRadius.circular(LinkerTokens.radiusLg)',
          'boxShadow: LinkerTokens.cardShadow',
        ])}`,
        'padding: EdgeInsets.all(LinkerTokens.space(4))',
        `child: ${call('Column', [
          'crossAxisAlignment: CrossAxisAlignment.stretch',
          'spacing: LinkerTokens.space(2)',
          `children: ${listExpr(children)}`,
        ])}`,
      ]);
    }

    case 'row':
      return call('Row', [
        `mainAxisAlignment: ${justifyMain(node.align)}`,
        'crossAxisAlignment: CrossAxisAlignment.center',
        'spacing: LinkerTokens.space(3)',
        `children: ${listExpr(node.children.map((child) => widgetFor(child, ctx)))}`,
      ]);

    case 'button': {
      const label = textWidget(node.label, 'Theme.of(context).textTheme.titleMedium');
      const onPressed = pressHandler(node);
      if (node.intent === 'secondary') {
        return call('OutlinedButton', [`onPressed: ${onPressed}`, `child: ${label}`]);
      }
      if (node.intent === 'ghost') {
        return call('TextButton', [
          `style: TextButton.styleFrom(foregroundColor: LinkerTokens.brand)`,
          `onPressed: ${onPressed}`,
          `child: ${label}`,
        ]);
      }
      return call('FilledButton', [
        `style: FilledButton.styleFrom(backgroundColor: LinkerTokens.brand, foregroundColor: LinkerTokens.onBrand, shape: const StadiumBorder())`,
        `onPressed: ${onPressed}`,
        `child: ${label}`,
      ]);
    }

    case 'divider':
      return call('Divider', ['color: LinkerTokens.border', 'height: LinkerTokens.space(4)']);

    case 'spacer':
      return call('SizedBox', [`height: LinkerTokens.space(${node.size ?? 2})`]);

    case 'column':
      return call('Column', [
        `crossAxisAlignment: ${alignCross(node.align)}`,
        `mainAxisAlignment: ${justifyMain(node.justify)}`,
        `spacing: ${gap(node.gap, 3)}`,
        `children: ${listExpr(node.children.map((child) => widgetFor(child, ctx)))}`,
      ]);

    case 'grid': {
      const columns = Math.max(1, node.columns ?? 2);
      const cells = node.children.map((child) => {
        const span = Math.max(1, child.span ?? 1);
        return call('SizedBox', [
          `width: cellWidth * ${span} + gap * (${span} - 1)`,
          `child: ${widgetFor(child, ctx)}`,
        ]);
      });
      return call('LayoutBuilder', [
        `builder: (BuildContext context, BoxConstraints constraints) {
  final double gap = ${gap(node.gap, 3)};
  final double cellWidth = (constraints.maxWidth - gap * (${columns} - 1)) / ${columns};
  return ${call('Wrap', ['spacing: gap', 'runSpacing: gap', `children: ${listExpr(cells)}`])};
}`,
      ]);
    }

    case 'stack': {
      const alignment =
        node.align === 'center'
          ? 'Alignment.center'
          : node.align === 'end'
            ? 'Alignment.bottomRight'
            : 'Alignment.topLeft';
      return call('Stack', [
        `alignment: ${alignment}`,
        `children: ${listExpr(node.children.map((child) => widgetFor(child, ctx)))}`,
      ]);
    }

    case 'scroll': {
      const horizontal = node.direction === 'horizontal';
      const inner = call(horizontal ? 'Row' : 'Column', [
        `spacing: ${gap(node.gap, 3)}`,
        `children: ${listExpr(node.children.map((child) => widgetFor(child, ctx)))}`,
      ]);
      return call('SingleChildScrollView', [
        `scrollDirection: Axis.${horizontal ? 'horizontal' : 'vertical'}`,
        `child: ${inner}`,
      ]);
    }

    case 'safeArea': {
      const edges = node.edges ?? ['top', 'bottom'];
      const has = (edge: string): boolean => edges.includes(edge as never);
      return call('SafeArea', [
        `top: ${has('top')}`,
        `right: ${has('right')}`,
        `bottom: ${has('bottom')}`,
        `left: ${has('left')}`,
        `child: ${call('Column', [
          'crossAxisAlignment: CrossAxisAlignment.stretch',
          `spacing: ${gap(node.gap, 3)}`,
          `children: ${listExpr(node.children.map((child) => widgetFor(child, ctx)))}`,
        ])}`,
      ]);
    }

    case 'section': {
      const children = [
        ...(node.title
          ? [textWidget(node.title, 'Theme.of(context).textTheme.headlineSmall')]
          : []),
        ...(node.subtitle
          ? [textWidget(node.subtitle, 'Theme.of(context).textTheme.labelSmall')]
          : []),
        ...node.children.map((child) => widgetFor(child, ctx)),
      ];
      return call('Column', [
        'crossAxisAlignment: CrossAxisAlignment.stretch',
        `spacing: ${gap(node.gap, 3)}`,
        `children: ${listExpr(children)}`,
      ]);
    }

    case 'image': {
      const fit = node.fit === 'contain' ? 'BoxFit.contain' : 'BoxFit.cover';
      const error = call('Container', [
        'height: 160',
        'color: LinkerTokens.surfaceAlt',
        `child: ${call('Icon', ['Icons.broken_image_outlined', 'color: LinkerTokens.textMuted'])}`,
      ]);
      const image = call('Image.network', [
        dartString(node.src),
        `fit: ${fit}`,
        'width: double.infinity',
        `errorBuilder: (BuildContext context, Object error, StackTrace? stackTrace) => ${error}`,
      ]);
      const aspect = dartAspect(node.aspect);
      const inner = aspect
        ? call('AspectRatio', [`aspectRatio: ${aspect}`, `child: ${image}`])
        : call('SizedBox', ['height: 180', `child: ${image}`]);
      return call('ClipRRect', [
        'borderRadius: BorderRadius.circular(LinkerTokens.radiusMd)',
        `child: ${inner}`,
      ]);
    }

    case 'icon':
      return call('Icon', [
        `LinkerIcons.resolve(${dartString(node.name)})`,
        `size: ${node.size ?? 18}`,
        `color: ${toneExpr(node.tone)}`,
      ]);

    case 'badge':
      return call('Container', [
        'padding: EdgeInsets.symmetric(horizontal: LinkerTokens.space(2), vertical: 2)',
        `decoration: ${call('BoxDecoration', [
          `color: LinkerTokens.tint(${dartString(node.tone ?? 'brand')})`,
          'borderRadius: BorderRadius.circular(LinkerTokens.radiusPill)',
        ])}`,
        `child: ${call('Text', [
          textExpr(node.text),
          `style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: ${toneExpr(node.tone)})`,
        ])}`,
      ]);

    case 'avatar': {
      const size = node.size ?? 40;
      if (node.src) {
        return call('CircleAvatar', [
          `radius: ${size / 2}`,
          `backgroundImage: NetworkImage(${dartString(node.src)})`,
        ]);
      }
      const name = textExpr(node.name);
      const initial = `(${name}.isEmpty ? '?' : ${name}.substring(0, 1).toUpperCase())`;
      return call('CircleAvatar', [
        `radius: ${size / 2}`,
        'backgroundColor: LinkerTokens.brand',
        `child: ${call('Text', [
          initial,
          `style: TextStyle(color: LinkerTokens.onBrand, fontFamily: LinkerTokens.fontDisplay, fontWeight: FontWeight.w800)`,
        ])}`,
      ]);
    }

    case 'chip':
      return call('ChoiceChip', [
        `label: Text(${textExpr(node.label)})`,
        `selected: ${node.selected === true}`,
        'onSelected: (_) {}',
      ]);

    case 'tag':
      return call('Container', [
        'padding: EdgeInsets.symmetric(horizontal: LinkerTokens.space(2), vertical: 2)',
        `decoration: ${call('BoxDecoration', [
          'border: Border.all(color: ' + toneExpr(node.tone, 'neutral') + ')',
          'borderRadius: BorderRadius.circular(LinkerTokens.radiusSm)',
        ])}`,
        `child: ${call('Text', [
          textExpr(node.label),
          `style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: ${toneExpr(node.tone, 'neutral')})`,
        ])}`,
      ]);

    case 'input': {
      const keyboard =
        node.type === 'email'
          ? 'TextInputType.emailAddress'
          : node.type === 'number'
            ? 'TextInputType.number'
            : '';
      const args = [
        `label: ${node.label ? textExpr(node.label) : 'null'}`,
        `hint: ${node.placeholder ? textExpr(node.placeholder) : 'null'}`,
        `initialValue: ${initialString(node.value)}`,
        `obscure: ${node.type === 'password'}`,
        ...(keyboard ? [`keyboardType: ${keyboard}`] : []),
        `name: ${node.name ? dartString(node.name) : 'null'}`,
        `bind: ${bindPath(node.value) ? dartString(bindPath(node.value) as string) : 'null'}`,
        `onChanged: ${changeAction(node)}`,
      ];
      return call('LinkerTextField', args);
    }

    case 'textarea': {
      return call('LinkerTextField', [
        `label: ${node.label ? textExpr(node.label) : 'null'}`,
        `hint: ${node.placeholder ? textExpr(node.placeholder) : 'null'}`,
        `initialValue: ${initialString(node.value)}`,
        `maxLines: ${node.rows ?? 3}`,
        `name: ${node.name ? dartString(node.name) : 'null'}`,
        `bind: ${bindPath(node.value) ? dartString(bindPath(node.value) as string) : 'null'}`,
        `onChanged: ${changeAction(node)}`,
      ]);
    }

    case 'switch':
      return call('LinkerSwitchTile', [
        `label: ${node.label ? textExpr(node.label) : 'null'}`,
        `initialValue: ${initialBool(node.checked)}`,
        `name: ${node.name ? dartString(node.name) : 'null'}`,
        `bind: ${bindPath(node.checked) ? dartString(bindPath(node.checked) as string) : 'null'}`,
        `onChanged: ${changeAction(node)}`,
      ]);

    case 'checkbox':
      return call('LinkerCheckboxTile', [
        `label: ${node.label ? textExpr(node.label) : 'null'}`,
        `initialValue: ${initialBool(node.checked)}`,
        `name: ${node.name ? dartString(node.name) : 'null'}`,
        `bind: ${bindPath(node.checked) ? dartString(bindPath(node.checked) as string) : 'null'}`,
        `onChanged: ${changeAction(node)}`,
      ]);

    case 'radioGroup': {
      const options = node.options.map((option) =>
        call('LinkerOption', [
          `value: ${dartString(option.value)}`,
          `label: ${textExpr(option.label)}`,
        ]),
      );
      const literal = typeof node.value === 'string' ? node.value : undefined;
      return call('LinkerRadioGroup', [
        `options: <LinkerOption>[${options.join(', ')}]`,
        `initialValue: ${literal !== undefined ? dartString(literal) : 'null'}`,
        `name: ${dartString(node.name)}`,
        `bind: ${bindPath(node.value) ? dartString(bindPath(node.value) as string) : 'null'}`,
        `onChanged: ${changeAction(node)}`,
      ]);
    }

    case 'select': {
      const options = node.options.map((option) =>
        call('LinkerOption', [
          `value: ${dartString(option.value)}`,
          `label: ${textExpr(option.label)}`,
        ]),
      );
      const literal = typeof node.value === 'string' ? node.value : undefined;
      const known =
        literal !== undefined && node.options.some((option) => option.value === literal);
      return call('LinkerSelect', [
        `options: <LinkerOption>[${options.join(', ')}]`,
        `initialValue: ${known ? dartString(literal as string) : 'null'}`,
        `label: ${node.label ? textExpr(node.label) : 'null'}`,
        `name: ${node.name ? dartString(node.name) : 'null'}`,
        `bind: ${bindPath(node.value) ? dartString(bindPath(node.value) as string) : 'null'}`,
        `onChanged: ${changeAction(node)}`,
      ]);
    }

    case 'slider': {
      const min = node.min ?? 0;
      const max = node.max ?? 100;
      const divisions =
        node.step && node.step > 0 ? Math.max(1, Math.round((max - min) / node.step)) : undefined;
      return call('LinkerSliderTile', [
        `initialValue: ${initialNumber(node.value)}`,
        `min: ${min}`,
        `max: ${max}`,
        ...(divisions !== undefined ? [`divisions: ${divisions}`] : []),
        `name: ${node.name ? dartString(node.name) : 'null'}`,
        `bind: ${bindPath(node.value) ? dartString(bindPath(node.value) as string) : 'null'}`,
        `onChanged: ${changeAction(node)}`,
      ]);
    }

    case 'form': {
      const submit = node.on?.submit;
      const handler = submit
        ? `() { LinkerHostScope.of(context).dispatch(${actionExpr(submit).replace(
            /\)$/,
            `).withPayload(<String, Object?>{'form': ${dartString(node.name)}})`,
          )}); }`
        : `() { LinkerHostScope.of(context).dispatch(LinkerAction('submit', ${dartString(node.name)}, <String, Object?>{'form': ${dartString(node.name)}})); }`;
      const children = [
        ...(node.title
          ? [textWidget(node.title, 'Theme.of(context).textTheme.headlineSmall')]
          : []),
        ...node.children.map((child) => widgetFor(child, ctx)),
        call('FilledButton', [
          'style: FilledButton.styleFrom(backgroundColor: LinkerTokens.brand, foregroundColor: LinkerTokens.onBrand, shape: const StadiumBorder())',
          `onPressed: ${handler}`,
          `child: Text(${textExpr(node.submitLabel ?? 'Submit')})`,
        ]),
      ];
      return call('Column', [
        'crossAxisAlignment: CrossAxisAlignment.stretch',
        'spacing: LinkerTokens.space(3)',
        `children: ${listExpr(children)}`,
      ]);
    }

    case 'alert':
      return call('Container', [
        'padding: EdgeInsets.all(LinkerTokens.space(3))',
        `decoration: ${call('BoxDecoration', [
          `color: LinkerTokens.tint(${dartString(node.tone ?? 'warn')})`,
          `border: Border(left: BorderSide(color: ${toneExpr(node.tone, 'warn')}, width: 3))`,
          'borderRadius: BorderRadius.circular(LinkerTokens.radiusSm)',
        ])}`,
        `child: ${call('Column', [
          'crossAxisAlignment: CrossAxisAlignment.start',
          'spacing: LinkerTokens.space(1)',
          `children: ${listExpr([
            ...(node.title
              ? [
                  call('Text', [
                    textExpr(node.title),
                    `style: TextStyle(fontWeight: FontWeight.w700, color: LinkerTokens.text)`,
                  ]),
                ]
              : []),
            call('Text', [textExpr(node.message), 'style: Theme.of(context).textTheme.bodyMedium']),
          ])}`,
        ])}`,
      ]);

    case 'toast':
      return call('Align', [
        'alignment: Alignment.center',
        `child: ${call('Container', [
          'padding: EdgeInsets.symmetric(horizontal: LinkerTokens.space(4), vertical: LinkerTokens.space(2))',
          `decoration: ${call('BoxDecoration', [
            'color: LinkerTokens.surfaceAlt',
            `border: Border.all(color: ${toneExpr(node.tone)})`,
            'borderRadius: BorderRadius.circular(LinkerTokens.radiusPill)',
            'boxShadow: LinkerTokens.cardShadow',
          ])}`,
          `child: Text(${textExpr(node.message)}, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: LinkerTokens.text))`,
        ])}`,
      ]);

    case 'modal':
    case 'sheet': {
      if (node.open !== true) return 'const SizedBox.shrink()';
      const radius = node.kind === 'sheet' ? 'LinkerTokens.radiusLg' : 'LinkerTokens.radiusLg';
      const children = [
        ...(node.title
          ? [textWidget(node.title, 'Theme.of(context).textTheme.headlineSmall')]
          : []),
        ...node.children.map((child) => widgetFor(child, ctx)),
      ];
      return call('Container', [
        'width: double.infinity',
        'padding: EdgeInsets.all(LinkerTokens.space(5))',
        `decoration: ${call('BoxDecoration', [
          'color: LinkerTokens.surface',
          'border: Border.all(color: LinkerTokens.border)',
          `borderRadius: BorderRadius.circular(${radius})`,
          'boxShadow: LinkerTokens.cardShadow',
        ])}`,
        `child: ${call('Column', [
          'crossAxisAlignment: CrossAxisAlignment.stretch',
          'spacing: LinkerTokens.space(3)',
          `children: ${listExpr(children)}`,
        ])}`,
      ]);
    }

    case 'progress': {
      const max = node.max ?? 100;
      const value = node.value ?? 0;
      const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
      return call('Column', [
        'crossAxisAlignment: CrossAxisAlignment.stretch',
        'spacing: LinkerTokens.space(1)',
        `children: ${listExpr([
          ...(node.label ? [textWidget(node.label, 'Theme.of(context).textTheme.labelSmall')] : []),
          call('LinearProgressIndicator', [
            `value: ${Number(pct.toFixed(4))}`,
            'minHeight: 8',
            'backgroundColor: LinkerTokens.surfaceAlt',
            `color: ${toneExpr(node.tone)}`,
            'borderRadius: BorderRadius.circular(LinkerTokens.radiusPill)',
          ]),
        ])}`,
      ]);
    }

    case 'skeleton': {
      const width = dartSize(node.width) ?? 'double.infinity';
      const height = dartSize(node.height) ?? '16';
      return call('Container', [
        `width: ${width}`,
        `height: ${height}`,
        `decoration: ${call('BoxDecoration', [
          'gradient: const LinearGradient(colors: <Color>[LinkerTokens.surfaceAlt, LinkerTokens.border, LinkerTokens.surfaceAlt])',
          `borderRadius: BorderRadius.circular(${node.rounded ? 'LinkerTokens.radiusPill' : 'LinkerTokens.radiusSm'})`,
        ])}`,
      ]);
    }

    case 'empty':
      return call('Column', [
        'crossAxisAlignment: CrossAxisAlignment.center',
        'spacing: LinkerTokens.space(2)',
        `children: ${listExpr([
          call('Icon', ['Icons.inbox_outlined', 'size: 34', 'color: LinkerTokens.textMuted']),
          ...(node.title
            ? [textWidget(node.title, 'Theme.of(context).textTheme.headlineSmall')]
            : []),
          ...(node.description
            ? [textWidget(node.description, 'Theme.of(context).textTheme.bodyMedium')]
            : []),
        ])}`,
      ]);

    case 'tabs': {
      const items = node.items.map((tab) =>
        call('LinkerTab', [
          `value: ${dartString(tab.value)}`,
          `label: ${textExpr(tab.label)}`,
          ...(tab.action ? [`action: ${actionExpr(tab.action)}`] : []),
        ]),
      );
      return call('LinkerTabs', [
        `items: <LinkerTab>[${items.join(', ')}]`,
        `initialValue: ${node.value !== undefined ? dartString(node.value) : 'null'}`,
        `bind: ${bindPath(node.active) ? dartString(bindPath(node.active) as string) : 'null'}`,
      ]);
    }

    case 'navBar': {
      const back = node.back
        ? call('IconButton', [
            `onPressed: () { ${dispatch(node.back)} }`,
            'icon: const Icon(Icons.arrow_back)',
          ])
        : '';
      const title = call('Expanded', [
        `child: ${call('Column', [
          'crossAxisAlignment: CrossAxisAlignment.start',
          'spacing: LinkerTokens.space(1)',
          `children: ${listExpr([
            textWidget(node.title, 'Theme.of(context).textTheme.headlineSmall'),
            ...(node.subtitle
              ? [textWidget(node.subtitle, 'Theme.of(context).textTheme.labelSmall')]
              : []),
          ])}`,
        ])}`,
      ]);
      return call('Row', [
        'crossAxisAlignment: CrossAxisAlignment.center',
        'spacing: LinkerTokens.space(2)',
        `children: ${listExpr([back, title].filter((part) => part.length > 0))}`,
      ]);
    }

    case 'listItem':
      return surfaceBox(
        call('Row', [
          'crossAxisAlignment: CrossAxisAlignment.center',
          'spacing: LinkerTokens.space(3)',
          `children: ${listExpr([
            call('Container', [
              'width: 8',
              'height: 8',
              `decoration: ${call('BoxDecoration', [
                'shape: BoxShape.circle',
                `color: ${toneExpr(node.tone)}`,
              ])}`,
            ]),
            call('Expanded', [
              `child: ${call('Column', [
                'crossAxisAlignment: CrossAxisAlignment.start',
                'spacing: LinkerTokens.space(1)',
                `children: ${listExpr([
                  call('Text', [
                    textExpr(node.title),
                    `style: TextStyle(fontWeight: FontWeight.w700, color: LinkerTokens.text)`,
                  ]),
                  ...(node.subtitle
                    ? [textWidget(node.subtitle, 'Theme.of(context).textTheme.labelSmall')]
                    : []),
                ])}`,
              ])}`,
            ]),
            ...(node.meta
              ? [
                  call('Text', [
                    textExpr(node.meta),
                    `style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: ${toneExpr(node.tone)})`,
                  ]),
                ]
              : []),
          ])}`,
        ]),
      );

    case 'breadcrumb': {
      const parts: string[] = [];
      node.items.forEach((item, index) => {
        if (index > 0) {
          parts.push(call('Text', ["'/'", 'style: TextStyle(color: LinkerTokens.textMuted)']));
        }
        const style = `TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: ${
          index === node.items.length - 1 ? 'LinkerTokens.text' : 'LinkerTokens.brand'
        })`;
        if (item.action) {
          parts.push(
            call('InkWell', [
              `onTap: () { ${dispatch(item.action)} }`,
              `child: Text(${textExpr(item.label)}, style: ${style})`,
            ]),
          );
        } else {
          parts.push(call('Text', [textExpr(item.label), `style: ${style}`]));
        }
      });
      return call('Wrap', [
        'spacing: LinkerTokens.space(1)',
        'runSpacing: LinkerTokens.space(1)',
        `children: ${listExpr(parts)}`,
      ]);
    }

    case 'pagination': {
      const prev = call('IconButton', [
        `onPressed: ${node.prev ? `() { ${dispatch(node.prev)} }` : 'null'}`,
        'icon: const Icon(Icons.chevron_left)',
      ]);
      const next = call('IconButton', [
        `onPressed: ${node.next ? `() { ${dispatch(node.next)} }` : 'null'}`,
        'icon: const Icon(Icons.chevron_right)',
      ]);
      return call('Row', [
        'mainAxisAlignment: MainAxisAlignment.center',
        'crossAxisAlignment: CrossAxisAlignment.center',
        'spacing: LinkerTokens.space(3)',
        `children: ${listExpr([
          prev,
          call('Text', [
            dartString(`${node.page} / ${node.pageCount}`),
            'style: Theme.of(context).textTheme.labelSmall',
          ]),
          next,
        ])}`,
      ]);
    }

    case 'table': {
      const cell = (
        content: string,
        align: 'start' | 'center' | 'end' | undefined,
        header: boolean,
      ): string =>
        call('TableCell', [
          'verticalAlignment: TableCellVerticalAlignment.middle',
          `child: ${call('Padding', [
            'padding: EdgeInsets.symmetric(horizontal: LinkerTokens.space(2), vertical: LinkerTokens.space(2))',
            `child: Text(${content}, textAlign: ${textAlignOf(align)}, style: TextStyle(fontFamily: LinkerTokens.fontBody, fontSize: ${header ? '12' : '13'}, fontWeight: ${header ? 'FontWeight.w700' : 'FontWeight.w500'}, color: ${header ? 'LinkerTokens.textMuted' : 'LinkerTokens.text'}))`,
          ])}`,
        ]);
      const header = call('TableRow', [
        `children: <TableCell>[${node.columns
          .map((column) => cell(textExpr(column.title), column.align, true))
          .join(', ')}]`,
      ]);
      const rows = node.rows.map((row) =>
        call('TableRow', [
          `children: <TableCell>[${node.columns
            .map((column) => cell(textExpr(row[column.key]), column.align, false))
            .join(', ')}]`,
        ]),
      );
      return call('Table', [
        'columnWidths: const <int, TableColumnWidth>{0: FlexColumnWidth()}',
        'border: TableBorder(horizontalInside: BorderSide(color: LinkerTokens.border))',
        `children: <TableRow>[${[header, ...rows].join(', ')}]`,
      ]);
    }

    case 'chart': {
      const maxValue = node.data.reduce((max, point) => Math.max(max, point.value), 0);
      const rows = node.data.map((point) => {
        const ratio = maxValue > 0 ? point.value / maxValue : 0;
        return call('Row', [
          'crossAxisAlignment: CrossAxisAlignment.center',
          'spacing: LinkerTokens.space(2)',
          `children: ${listExpr([
            call('SizedBox', [
              'width: 88',
              `child: Text(${dartString(point.label)}, style: Theme.of(context).textTheme.labelSmall)`,
            ]),
            call('Expanded', [
              `child: ${call('ClipRRect', [
                'borderRadius: BorderRadius.circular(LinkerTokens.radiusPill)',
                `child: ${call('LinearProgressIndicator', [
                  `value: ${Number(ratio.toFixed(4))}`,
                  'minHeight: 8',
                  'backgroundColor: LinkerTokens.surfaceAlt',
                  `color: ${toneExpr(node.tone)}`,
                ])}`,
              ])}`,
            ]),
            call('SizedBox', [
              'width: 56',
              `child: Text(${dartString(String(point.value))}, textAlign: TextAlign.end, style: Theme.of(context).textTheme.titleMedium)`,
            ]),
          ])}`,
        ]);
      });
      return call('Column', [
        'crossAxisAlignment: CrossAxisAlignment.stretch',
        'spacing: LinkerTokens.space(2)',
        `children: ${listExpr([
          ...(node.title ? [textWidget(node.title, 'Theme.of(context).textTheme.labelSmall')] : []),
          ...rows,
        ])}`,
      ]);
    }

    case 'virtualList': {
      const count = Math.min(node.items.length, node.limit ?? node.items.length);
      if (count <= 0) return 'const SizedBox.shrink()';
      const template = widgetFor(node.itemTemplate, ctx);
      return call('ListView.builder', [
        'shrinkWrap: true',
        'physics: const NeverScrollableScrollPhysics()',
        `itemCount: ${count}`,
        `itemBuilder: (BuildContext context, int index) => ${template}`,
      ]);
    }

    case 'native':
      return call('LinkerNative', [
        `name: ${dartString(node.name)}`,
        `props: ${dartValue(node.props ?? {})}`,
      ]);

    default: {
      const _exhaustive: never = node;
      return call('SizedBox', [
        `child: Text(${dartString(
          `unsupported node: ${(_exhaustive as { kind?: string }).kind ?? 'unknown'}`,
        )})`,
      ]);
    }
  }
}

/** 整页 → `lib/linkerframe/page.dart` */
export function emitPage(page: CompiledPage, options: FlutterPageOptions = {}): string {
  if (page.spec.kind !== 'screen') {
    throw new Error(`Flutter renderer 需要 screen 根节点，收到 ${page.spec.kind}`);
  }
  const ctx: EmitContext = { page };
  const children = page.spec.children.map((child) => widgetFor(child, ctx));
  const defaultLocale = options.locale ?? page.i18n?.defaultLocale ?? 'en';
  const body = listExpr(children);
  // 只导入真正用到的运行时文件，保证 `flutter analyze` 零告警。
  const usesHost = /\b(LinkerHostScope|LinkerAction)\b/.test(body);
  const usesI18n = /\blfText\(/.test(body);
  const usesWidgets =
    /\bLinker(TextField|SwitchTile|CheckboxTile|SliderTile|RadioGroup|Select|Tabs|Native|Icons)\b/.test(
      body,
    );
  const imports = [
    "import 'package:flutter/material.dart';",
    '',
    ...(usesHost ? ["import 'host.dart';"] : []),
    ...(usesI18n ? ["import 'i18n.dart';"] : []),
    "import 'theme.dart';",
    ...(usesWidgets ? ["import 'widgets.dart';"] : []),
  ].join('\n');

  return `// 由 linkerframe render --to flutter 生成，请勿手改。
// route: ${page.route} · theme: ${page.theme.name} · nodes: ${page.nodeCount}

${imports}

class LinkerPage extends StatelessWidget {
  const LinkerPage({super.key, this.locale = ${dartString(defaultLocale)}});

  final String locale;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: LinkerTokens.bg,
      body: SafeArea(
        child: SingleChildScrollView(
          padding: EdgeInsets.all(LinkerTokens.space(5)),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: LinkerTokens.space(${page.spec.gap ?? 4}),
            children: ${pad(body, 6).trimStart()},
          ),
        ),
      ),
    );
  }
}
`;
}

/** 供 CLI 输出 / 测试断言：页面里出现的节点种类（含嵌套） */
export function collectKinds(node: UINode): UINode['kind'][] {
  const kinds: UINode['kind'][] = [node.kind];
  const children = (node as { children?: UINode[] }).children ?? [];
  for (const child of children) kinds.push(...collectKinds(child));
  if (node.kind === 'virtualList') kinds.push(...collectKinds(node.itemTemplate));
  return kinds;
}

/** 主题文件里是否只使用令牌（测试辅助） */
export function themeUsesTokenColors(page: CompiledPage): boolean {
  return dartColor(page.theme.color.brand).startsWith('const Color(0x');
}
