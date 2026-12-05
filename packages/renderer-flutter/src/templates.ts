// 生成的 Flutter 工程里随页面一起产出的运行时文件。
//
// host.dart：LinkerHost 接口 + 默认空实现 + LinkerHostScope + native 注册点。
// widgets.dart：输入类控件的有状态包装，统一把 onChanged 转成 LinkerAction。
//
// 这些模板不包含任何页面专属内容，也不硬编码视觉值（颜色/圆角/间距都读 LinkerTokens）。

export const HOST_DART = `// 由 linkerframe render --to flutter 生成，请勿手改。
// LinkerHost：渲染器依赖的唯一宿主接口；默认实现可整体替换。

import 'dart:async';

import 'package:flutter/material.dart';

/// 语义动作：与 IR 的 Action 一一对应。
class LinkerAction {
  const LinkerAction(this.type, this.target, [this.payload]);

  final String type;
  final String target;
  final Map<String, Object?>? payload;

  /// 合并额外 payload（表单字段 / 输入值）；空值不写入。
  LinkerAction withPayload(Map<String, Object?> extra) {
    final Map<String, Object?> merged = <String, Object?>{...?payload};
    extra.forEach((String key, Object? value) {
      if (value != null) {
        merged[key] = value;
      }
    });
    return LinkerAction(type, target, merged.isEmpty ? null : merged);
  }

  Map<String, Object?> toJson() => <String, Object?>{
        'type': type,
        'target': target,
        if (payload != null) 'payload': payload,
      };

  @override
  String toString() => 'LinkerAction(' + type + ', ' + target + ')';
}

/// 渲染器依赖的唯一宿主接口；默认实现可整体替换。
abstract class LinkerHost {
  FutureOr<void> dispatch(LinkerAction action);

  Object? getState(String path) => null;

  void setState(String path, Object? value) {}
}

/// 默认空实现：记录动作、内存状态；真实项目可替换成自己的 host。
class DefaultLinkerHost implements LinkerHost {
  final List<LinkerAction> dispatched = <LinkerAction>[];
  final Map<String, Object?> _state = <String, Object?>{};

  @override
  FutureOr<void> dispatch(LinkerAction action) {
    dispatched.add(action);
  }

  @override
  Object? getState(String path) => _state[path];

  @override
  void setState(String path, Object? value) {
    _state[path] = value;
  }
}

class _NoopLinkerHost implements LinkerHost {
  const _NoopLinkerHost();

  @override
  FutureOr<void> dispatch(LinkerAction action) {}

  @override
  Object? getState(String path) => null;

  @override
  void setState(String path, Object? value) {}
}

/// 通过 InheritedWidget 把 host 注入整棵 widget 树。
class LinkerHostScope extends InheritedWidget {
  const LinkerHostScope({super.key, required this.host, required super.child});

  final LinkerHost host;

  static LinkerHost of(BuildContext context) {
    final LinkerHostScope? scope =
        context.dependOnInheritedWidgetOfExactType<LinkerHostScope>();
    return scope?.host ?? const _NoopLinkerHost();
  }

  @override
  bool updateShouldNotify(LinkerHostScope oldWidget) => oldWidget.host != host;
}

/// native 逃生口的注册点：宿主注册同名 builder 即可接管生成的占位 widget。
typedef LinkerNativeBuilder = Widget Function(
  BuildContext context,
  Map<String, Object?> props,
);

class LinkerNativeRegistry {
  LinkerNativeRegistry._();

  static final Map<String, LinkerNativeBuilder> _builders =
      <String, LinkerNativeBuilder>{};

  static void register(String name, LinkerNativeBuilder builder) {
    _builders[name] = builder;
  }

  static LinkerNativeBuilder? lookup(String name) => _builders[name];
}
`;

export const WIDGETS_DART = `// 由 linkerframe render --to flutter 生成，请勿手改。
// 输入类控件的有状态包装：本地状态 + 写回 bind + 分发语义 Action。

import 'package:flutter/material.dart';

import 'host.dart';
import 'theme.dart';

class LinkerOption {
  const LinkerOption({required this.value, required this.label});

  final String value;
  final String label;
}

class LinkerTab {
  const LinkerTab({required this.value, required this.label, this.action});

  final String value;
  final String label;
  final LinkerAction? action;
}

class LinkerTextField extends StatefulWidget {
  const LinkerTextField({
    super.key,
    this.label,
    this.hint,
    this.initialValue = '',
    this.obscure = false,
    this.keyboardType,
    this.maxLines = 1,
    this.name,
    this.bind,
    this.onChanged,
  });

  final String? label;
  final String? hint;
  final String initialValue;
  final bool obscure;
  final TextInputType? keyboardType;
  final int maxLines;
  final String? name;
  final String? bind;
  final LinkerAction? onChanged;

  @override
  State<LinkerTextField> createState() => _LinkerTextFieldState();
}

class _LinkerTextFieldState extends State<LinkerTextField> {
  late final TextEditingController _controller =
      TextEditingController(text: widget.initialValue);

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _handle(String value) {
    final LinkerHost host = LinkerHostScope.of(context);
    final String? bindPath = widget.bind;
    if (bindPath != null) {
      host.setState(bindPath, value);
    }
    final LinkerAction? action = widget.onChanged;
    if (action != null) {
      host.dispatch(action.withPayload(<String, Object?>{
        'field': widget.name,
        'value': value,
      }));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(bottom: LinkerTokens.space(2)),
      child: TextField(
        controller: _controller,
        obscureText: widget.obscure,
        keyboardType: widget.keyboardType,
        maxLines: widget.maxLines,
        style: TextStyle(
          color: LinkerTokens.text,
          fontFamily: LinkerTokens.fontBody,
          fontSize: 14,
        ),
        decoration: InputDecoration(
          labelText: widget.label,
          hintText: widget.hint,
        ),
        onChanged: _handle,
      ),
    );
  }
}

class LinkerSwitchTile extends StatefulWidget {
  const LinkerSwitchTile({
    super.key,
    this.label,
    this.initialValue = false,
    this.name,
    this.bind,
    this.onChanged,
  });

  final String? label;
  final bool initialValue;
  final String? name;
  final String? bind;
  final LinkerAction? onChanged;

  @override
  State<LinkerSwitchTile> createState() => _LinkerSwitchTileState();
}

class _LinkerSwitchTileState extends State<LinkerSwitchTile> {
  late bool _value = widget.initialValue;

  void _handle(bool value) {
    setState(() {
      _value = value;
    });
    final LinkerHost host = LinkerHostScope.of(context);
    final String? bindPath = widget.bind;
    if (bindPath != null) {
      host.setState(bindPath, value);
    }
    final LinkerAction? action = widget.onChanged;
    if (action != null) {
      host.dispatch(action.withPayload(<String, Object?>{
        'field': widget.name,
        'value': value,
      }));
    }
  }

  @override
  Widget build(BuildContext context) {
    return SwitchListTile.adaptive(
      value: _value,
      onChanged: _handle,
      title: widget.label == null ? null : Text(widget.label!),
      contentPadding: EdgeInsets.zero,
    );
  }
}

class LinkerCheckboxTile extends StatefulWidget {
  const LinkerCheckboxTile({
    super.key,
    this.label,
    this.initialValue = false,
    this.name,
    this.bind,
    this.onChanged,
  });

  final String? label;
  final bool initialValue;
  final String? name;
  final String? bind;
  final LinkerAction? onChanged;

  @override
  State<LinkerCheckboxTile> createState() => _LinkerCheckboxTileState();
}

class _LinkerCheckboxTileState extends State<LinkerCheckboxTile> {
  late bool _value = widget.initialValue;

  void _handle(bool value) {
    setState(() {
      _value = value;
    });
    final LinkerHost host = LinkerHostScope.of(context);
    final String? bindPath = widget.bind;
    if (bindPath != null) {
      host.setState(bindPath, value);
    }
    final LinkerAction? action = widget.onChanged;
    if (action != null) {
      host.dispatch(action.withPayload(<String, Object?>{
        'field': widget.name,
        'value': value,
      }));
    }
  }

  @override
  Widget build(BuildContext context) {
    return CheckboxListTile(
      value: _value,
      onChanged: (bool? value) {
        if (value != null) {
          _handle(value);
        }
      },
      title: widget.label == null ? null : Text(widget.label!),
      contentPadding: EdgeInsets.zero,
    );
  }
}

class LinkerSliderTile extends StatefulWidget {
  const LinkerSliderTile({
    super.key,
    this.label,
    this.initialValue = 0,
    this.min = 0,
    this.max = 100,
    this.divisions,
    this.name,
    this.bind,
    this.onChanged,
  });

  final String? label;
  final double initialValue;
  final double min;
  final double max;
  final int? divisions;
  final String? name;
  final String? bind;
  final LinkerAction? onChanged;

  @override
  State<LinkerSliderTile> createState() => _LinkerSliderTileState();
}

class _LinkerSliderTileState extends State<LinkerSliderTile> {
  late double _value = widget.initialValue.clamp(widget.min, widget.max).toDouble();

  void _handle(double value) {
    setState(() {
      _value = value;
    });
    final LinkerHost host = LinkerHostScope.of(context);
    final String? bindPath = widget.bind;
    if (bindPath != null) {
      host.setState(bindPath, value);
    }
    final LinkerAction? action = widget.onChanged;
    if (action != null) {
      host.dispatch(action.withPayload(<String, Object?>{
        'field': widget.name,
        'value': value,
      }));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        if (widget.label != null)
          Text(widget.label!, style: Theme.of(context).textTheme.labelSmall),
        Slider(
          value: _value,
          min: widget.min,
          max: widget.max,
          divisions: widget.divisions,
          onChanged: _handle,
        ),
      ],
    );
  }
}

class LinkerRadioGroup extends StatefulWidget {
  const LinkerRadioGroup({
    super.key,
    required this.options,
    this.initialValue,
    this.name,
    this.bind,
    this.onChanged,
  });

  final List<LinkerOption> options;
  final String? initialValue;
  final String? name;
  final String? bind;
  final LinkerAction? onChanged;

  @override
  State<LinkerRadioGroup> createState() => _LinkerRadioGroupState();
}

class _LinkerRadioGroupState extends State<LinkerRadioGroup> {
  late String? _value = widget.initialValue;

  void _handle(String? value) {
    if (value == null) {
      return;
    }
    setState(() {
      _value = value;
    });
    final LinkerHost host = LinkerHostScope.of(context);
    final String? bindPath = widget.bind;
    if (bindPath != null) {
      host.setState(bindPath, value);
    }
    final LinkerAction? action = widget.onChanged;
    if (action != null) {
      host.dispatch(action.withPayload(<String, Object?>{
        'field': widget.name,
        'value': value,
      }));
    }
  }

  @override
  Widget build(BuildContext context) {
    return RadioGroup<String>(
      groupValue: _value,
      onChanged: _handle,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: widget.options.map((LinkerOption option) {
          return RadioListTile<String>(
            value: option.value,
            title: Text(option.label),
            contentPadding: EdgeInsets.zero,
          );
        }).toList(),
      ),
    );
  }
}

class LinkerSelect extends StatelessWidget {
  const LinkerSelect({
    super.key,
    required this.options,
    this.initialValue,
    this.label,
    this.name,
    this.bind,
    this.onChanged,
  });

  final List<LinkerOption> options;
  final String? initialValue;
  final String? label;
  final String? name;
  final String? bind;
  final LinkerAction? onChanged;

  @override
  Widget build(BuildContext context) {
    final LinkerHost host = LinkerHostScope.of(context);
    final LinkerAction? change = onChanged;
    return Padding(
      padding: EdgeInsets.only(bottom: LinkerTokens.space(2)),
      child: DropdownButtonFormField<String>(
        initialValue: initialValue,
        isExpanded: true,
        decoration: InputDecoration(labelText: label),
        items: options.map((LinkerOption option) {
          return DropdownMenuItem<String>(
            value: option.value,
            child: Text(option.label),
          );
        }).toList(),
        onChanged: (String? value) {
          if (value == null) {
            return;
          }
          final String? bindPath = bind;
          if (bindPath != null) {
            host.setState(bindPath, value);
          }
          if (change != null) {
            host.dispatch(change.withPayload(<String, Object?>{
              'field': name,
              'value': value,
            }));
          }
        },
      ),
    );
  }
}

class LinkerTabs extends StatefulWidget {
  const LinkerTabs({
    super.key,
    required this.items,
    this.initialValue,
    this.bind,
  });

  final List<LinkerTab> items;
  final String? initialValue;
  final String? bind;

  @override
  State<LinkerTabs> createState() => _LinkerTabsState();
}

class _LinkerTabsState extends State<LinkerTabs> {
  late String? _value = widget.initialValue;

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: LinkerTokens.space(2),
      runSpacing: LinkerTokens.space(2),
      children: widget.items.map((LinkerTab tab) {
        return ChoiceChip(
          label: Text(tab.label),
          selected: _value == tab.value,
          onSelected: (_) {
            setState(() {
              _value = tab.value;
            });
            final LinkerHost host = LinkerHostScope.of(context);
            final String? bindPath = widget.bind;
            if (bindPath != null) {
              host.setState(bindPath, tab.value);
            }
            final LinkerAction? action = tab.action;
            if (action != null) {
              host.dispatch(action);
            }
          },
        );
      }).toList(),
    );
  }
}

/// native 逃生口：注册了同名 builder 就交给宿主，否则渲染虚线风格占位。
class LinkerNative extends StatelessWidget {
  const LinkerNative({
    super.key,
    required this.name,
    this.props = const <String, Object?>{},
  });

  final String name;
  final Map<String, Object?> props;

  @override
  Widget build(BuildContext context) {
    final LinkerNativeBuilder? builder = LinkerNativeRegistry.lookup(name);
    if (builder != null) {
      return builder(context, props);
    }
    return Container(
      padding: EdgeInsets.all(LinkerTokens.space(4)),
      decoration: BoxDecoration(
        color: LinkerTokens.tint('warn', 0.08),
        border: Border.all(color: LinkerTokens.warn),
        borderRadius: BorderRadius.circular(LinkerTokens.radiusMd),
      ),
      child: Text(
        'native: ' + name,
        textAlign: TextAlign.center,
        style: TextStyle(
          color: LinkerTokens.textMuted,
          fontFamily: LinkerTokens.fontMono,
          fontSize: 12,
        ),
      ),
    );
  }
}

/// 语义图标名 → Material Icons；未知名称回退到通用 widget 图标。
class LinkerIcons {
  LinkerIcons._();

  static const Map<String, IconData> _icons = <String, IconData>{
    'check': Icons.check,
    'close': Icons.close,
    'arrow-left': Icons.arrow_back,
    'arrow-right': Icons.arrow_forward,
    'plus': Icons.add,
    'search': Icons.search,
    'home': Icons.home_outlined,
    'user': Icons.person_outline,
    'settings': Icons.settings_outlined,
    'bell': Icons.notifications_outlined,
    'star': Icons.star_outline,
    'heart': Icons.favorite_border,
    'download': Icons.download,
    'upload': Icons.upload,
    'menu': Icons.menu,
    'more': Icons.more_horiz,
    'empty': Icons.inbox_outlined,
  };

  static IconData resolve(String name) =>
      _icons[name] ?? Icons.widgets_outlined;
}
`;
