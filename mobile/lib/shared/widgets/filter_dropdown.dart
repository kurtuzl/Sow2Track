import 'package:flutter/material.dart';
import 'menu_select.dart';

import '../../core/app_colors.dart';
import 'lucide_icons.dart';

/// A rounded, full-width dropdown that mirrors the Figma `<select>` used by the
/// Calendar (event filter) and Tasks (category filter):
/// `appearance-none px-4 py-3 pr-10 rounded-xl border border-neutral-200
/// text-sm text-neutral-700 font-medium` with a chevron on the right.
class FilterDropdown<T> extends StatelessWidget {
  const FilterDropdown({
    super.key,
    required this.value,
    required this.items,
    required this.onChanged,
  });

  final T value;
  final List<({T value, String label})> items;
  final ValueChanged<T> onChanged;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral200),
      ),
      padding: const EdgeInsets.symmetric(horizontal: 16),
      // The app's rounded menu (✓ on the picked one). "All …" is `null`.
      child: AppMenuButton<T>(
        value: value,
        items: items,
        onChanged: onChanged,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  items.where((i) => i.value == value).firstOrNull?.label ?? '',
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: AppColors.neutral700),
                ),
              ),
              const LucideIcon(Lucide.chevronDown, size: 20, color: AppColors.neutral400),
            ],
          ),
        ),
      ),
    );
  }
}
