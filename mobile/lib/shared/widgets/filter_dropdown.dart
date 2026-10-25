import 'package:flutter/material.dart';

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
      child: DropdownButtonHideUnderline(
        child: DropdownButton<T>(
          value: value,
          isExpanded: true,
          borderRadius: BorderRadius.circular(12),
          icon: const LucideIcon(
            Lucide.chevronDown,
            size: 20,
            color: AppColors.neutral400,
          ),
          padding: const EdgeInsets.symmetric(vertical: 12),
          style: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w500,
            color: AppColors.neutral700,
          ),
          items: [
            for (final item in items)
              DropdownMenuItem<T>(value: item.value, child: Text(item.label)),
          ],
          // `T` is always instantiated nullable at every call site (the
          // dropdown's "All Categories"/"All Events" option is `value: null`)
          // — forward every selection, including null, instead of dropping
          // it. The cast is safe: `v` is always a valid `T` at runtime here.
          onChanged: (v) => onChanged(v as T),
        ),
      ),
    );
  }
}
