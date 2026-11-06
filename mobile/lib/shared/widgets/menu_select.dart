import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import 'lucide_icons.dart';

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
