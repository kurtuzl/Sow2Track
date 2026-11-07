import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import 'lucide_icons.dart';

/// The app's dropdown for forms — in place of `DropdownButtonFormField`,
/// with the same settings (initialValue, items, onChanged, validator,
/// decoration). The box is drawn like the text boxes (the app's theme, its
/// error line); tapping it opens the rounded menu with ✓ on the picked one,
/// the same as the Pen filter and Web's MenuSelect. An item with
/// `enabled: false` is a heading or a choice that can't be picked.
class AppDropdownField<T> extends StatefulWidget {
  const AppDropdownField({
    super.key,
    required this.items,
    required this.onChanged,
    this.initialValue,
    this.validator,
    this.hint,
    this.decoration = const InputDecoration(),
    this.style,
    this.isExpanded = true,
    this.isDense = false,
  });

  final List<DropdownMenuItem<T>> items;

  /// Null: disabled (greyed).
  final ValueChanged<T?>? onChanged;
  final T? initialValue;
  final FormFieldValidator<T>? validator;

  /// Shown (grey) while nothing is picked.
  final Widget? hint;
  final InputDecoration decoration;
  final TextStyle? style;

  /// Kept for the same settings as DropdownButtonFormField (always full width).
  final bool isExpanded;

  /// A small box (a row in a list).
  final bool isDense;

  @override
  State<AppDropdownField<T>> createState() => _AppDropdownFieldState<T>();
}

class _AppDropdownFieldState<T> extends State<AppDropdownField<T>> {
  final _field = GlobalKey<FormFieldState<T>>();
  late T? _value = widget.initialValue;

  @override
  void didUpdateWidget(covariant AppDropdownField<T> old) {
    super.didUpdateWidget(old);
    // The screen set a new value (e.g. a reset): show it.
    if (widget.initialValue != old.initialValue && widget.initialValue != _value) {
      _value = widget.initialValue;
      _field.currentState?.didChange(_value);
    }
  }

  @override
  Widget build(BuildContext context) {
    final enabled = widget.onChanged != null;
    final items = widget.items;
    final picked = items.where((i) => i.value == _value && i.enabled).firstOrNull;
    final textStyle = (widget.style ?? const TextStyle(fontSize: 14, color: AppColors.neutral900)).copyWith(
      color: enabled ? null : AppColors.neutral400,
    );
    return FormField<T>(
      key: _field,
      initialValue: _value,
      validator: widget.validator,
      enabled: enabled,
      builder: (state) => PopupMenuButton<int>(
        enabled: enabled,
        position: PopupMenuPosition.under,
        color: AppColors.white,
        elevation: 6,
        constraints: const BoxConstraints(minWidth: 220, maxWidth: 340, maxHeight: 360),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: const BorderSide(color: AppColors.neutral200),
        ),
        onSelected: (i) {
          final v = items[i].value;
          setState(() => _value = v);
          state.didChange(v);
          widget.onChanged?.call(v);
        },
        itemBuilder: (_) => [
          for (final (i, item) in items.indexed)
            PopupMenuItem<int>(
              key: item.key,
              value: i,
              enabled: item.enabled,
              height: item.enabled ? 40 : 34,
              child: item.enabled
                  ? Row(
                      children: [
                        SizedBox(
                          width: 18,
                          child: item.value == _value
                              ? const LucideIcon(Lucide.check, size: 16, color: AppColors.emerald600)
                              : null,
                        ),
                        const SizedBox(width: 6),
                        Expanded(
                          child: DefaultTextStyle.merge(
                            style: TextStyle(
                              fontSize: 14,
                              fontWeight: item.value == _value ? FontWeight.w600 : FontWeight.w400,
                              color: item.value == _value ? AppColors.emerald800 : AppColors.neutral800,
                            ),
                            child: item.child,
                          ),
                        ),
                      ],
                    )
                  // A heading, or a choice that can't be picked (with why): greyed.
                  : Padding(
                      padding: const EdgeInsets.only(left: 24),
                      child: DefaultTextStyle.merge(
                        style: const TextStyle(fontSize: 13, color: AppColors.neutral400),
                        child: item.child,
                      ),
                    ),
            ),
        ],
        child: InputDecorator(
          isEmpty: picked == null,
          isFocused: false,
          decoration: widget.decoration
              .applyDefaults(Theme.of(context).inputDecorationTheme)
              .copyWith(
                enabled: enabled,
                errorText: state.errorText,
                isDense: widget.isDense || widget.decoration.isDense == true,
                suffixIcon: Padding(
                  padding: EdgeInsets.only(right: widget.isDense ? 6 : 12),
                  child: LucideIcon(Lucide.chevronDown, size: widget.isDense ? 14 : 16, color: AppColors.neutral400),
                ),
                suffixIconConstraints: const BoxConstraints(minWidth: 0, minHeight: 0),
              ),
          child: picked == null
              ? (widget.hint == null
                    ? null
                    : DefaultTextStyle.merge(
                        style: const TextStyle(fontSize: 14, color: AppColors.neutral400),
                        child: widget.hint!,
                      ))
              : DefaultTextStyle.merge(
                  style: textStyle,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  child: picked.child,
                ),
        ),
      ),
    );
  }
}

/// Any button ([child]) that opens the app's rounded menu (✓ on the picked
/// one) — for dropdowns that keep their own look (the Tasks filter, the
/// Settings pickers). The value may be null (e.g. "All").
class AppMenuButton<T> extends StatelessWidget {
  const AppMenuButton({
    super.key,
    required this.value,
    required this.items,
    required this.onChanged,
    required this.child,
    this.enabled = true,
  });

  final T value;
  final List<({T value, String label})> items;
  final ValueChanged<T> onChanged;
  final Widget child;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    return PopupMenuButton<int>(
      enabled: enabled,
      position: PopupMenuPosition.under,
      color: AppColors.white,
      elevation: 6,
      constraints: const BoxConstraints(minWidth: 220, maxWidth: 340, maxHeight: 360),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: AppColors.neutral200),
      ),
      onSelected: (i) => onChanged(items[i].value),
      itemBuilder: (_) => [
        for (final (i, item) in items.indexed)
          PopupMenuItem<int>(
            value: i,
            height: 40,
            child: Row(
              children: [
                SizedBox(
                  width: 18,
                  child: item.value == value
                      ? const LucideIcon(Lucide.check, size: 16, color: AppColors.emerald600)
                      : null,
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    item.label,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: item.value == value ? FontWeight.w600 : FontWeight.w400,
                      color: item.value == value ? AppColors.emerald800 : AppColors.neutral800,
                    ),
                  ),
                ),
              ],
            ),
          ),
      ],
      child: child,
    );
  }
}

/// One choice of a [MenuSelect].
class MenuOption {
  const MenuOption({
    required this.value,
    required this.label,
    this.icon,
    this.iconColor,
    this.count,
    this.muted = false,
    this.dividerBefore = false,
  });

  final String value;
  final String label;
  final LucideGlyph? icon;
  final Color? iconColor;

  /// A number on the right (e.g. how many sows).
  final int? count;

  /// Greyed (e.g. "Keep her pen").
  final bool muted;

  /// A thin line above this choice.
  final bool dividerBefore;
}

/// The app's dropdown: a bordered button and a rounded menu (✓ on the
/// picked one, counts on the right) — instead of the plain list. Same as
/// Web's `MenuSelect`.
class MenuSelect extends StatelessWidget {
  const MenuSelect({
    super.key,
    required this.value,
    required this.options,
    required this.onChanged,
    this.highlight = false,
  });

  final String value;
  final List<MenuOption> options;
  final ValueChanged<String> onChanged;

  /// Green button (something picked changes what's shown).
  final bool highlight;

  @override
  Widget build(BuildContext context) {
    final picked = options.where((o) => o.value == value).firstOrNull ?? options.first;
    return PopupMenuButton<String>(
      onSelected: onChanged,
      position: PopupMenuPosition.under,
      color: AppColors.white,
      elevation: 6,
      constraints: const BoxConstraints(minWidth: 220, maxWidth: 320),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: AppColors.neutral200),
      ),
      itemBuilder: (_) => [
        for (final o in options) ...[
          if (o.dividerBefore) const PopupMenuDivider(height: 8),
          PopupMenuItem<String>(
            key: Key('menuOption-${o.value.isEmpty ? 'empty' : o.value}'),
            value: o.value,
            height: 40,
            child: Row(
              children: [
                SizedBox(
                  width: 18,
                  child: o.value == value
                      ? const LucideIcon(Lucide.check, size: 16, color: AppColors.emerald600)
                      : null,
                ),
                const SizedBox(width: 6),
                if (o.icon != null) ...[
                  LucideIcon(o.icon!, size: 16, color: o.iconColor ?? AppColors.neutral400),
                  const SizedBox(width: 8),
                ],
                Expanded(
                  child: Text(
                    o.label,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: o.value == value ? FontWeight.w600 : FontWeight.w400,
                      color: o.value == value
                          ? AppColors.emerald800
                          : o.muted
                          ? AppColors.neutral500
                          : AppColors.neutral800,
                    ),
                  ),
                ),
                if (o.count != null) ...[
                  const SizedBox(width: 8),
                  Text('${o.count}', style: const TextStyle(fontSize: 12, color: AppColors.neutral400)),
                ],
              ],
            ),
          ),
        ],
      ],
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
        decoration: BoxDecoration(
          color: highlight ? AppColors.emerald50 : AppColors.white,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: highlight ? AppColors.emerald500 : AppColors.neutral300),
        ),
        child: Row(
          children: [
            if (picked.icon != null) ...[
              LucideIcon(picked.icon!, size: 16, color: picked.iconColor ?? AppColors.neutral400),
              const SizedBox(width: 8),
            ],
            Expanded(
              child: Text(
                picked.label,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: highlight ? FontWeight.w600 : FontWeight.w400,
                  color: highlight ? AppColors.emerald800 : AppColors.neutral900,
                ),
              ),
            ),
            const SizedBox(width: 8),
            const LucideIcon(Lucide.chevronDown, size: 16, color: AppColors.neutral400),
          ],
        ),
      ),
    );
  }
}
