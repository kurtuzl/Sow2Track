import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../models/task.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Full-width category picker under the status filters on the Owner and
/// Caretaker Tasks screens: a rounded white field with a subtle border, a
/// leading filter icon and a chevron. A chosen category (anything but
/// "All Categories", `null`) gets a soft emerald border + icon so an active
/// filter is visible at a glance.
class TaskCategoryDropdown extends StatelessWidget {
  const TaskCategoryDropdown({
    super.key,
    required this.value,
    required this.items,
    required this.onChanged,
  });

  final TaskCategory? value;
  final List<({TaskCategory? value, String label})> items;
  final ValueChanged<TaskCategory?> onChanged;

  @override
  Widget build(BuildContext context) {
    final active = value != null;
    return Container(
      key: const Key('taskCategoryDropdown'),
      height: 44,
      padding: const EdgeInsets.only(left: 12, right: 8),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: active ? AppColors.emerald200 : AppColors.neutral200),
        boxShadow: const [
          BoxShadow(color: Color(0x08000000), blurRadius: 2, offset: Offset(0, 1)),
        ],
      ),
      child: Row(
        children: [
          LucideIcon(
            Lucide.listFilter,
            size: 18,
            color: active ? AppColors.emerald600 : AppColors.neutral400,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: DropdownButtonHideUnderline(
              child: DropdownButton<TaskCategory?>(
                value: value,
                isExpanded: true,
                isDense: true,
                borderRadius: BorderRadius.circular(12),
                dropdownColor: AppColors.white,
                icon: const LucideIcon(Lucide.chevronDown, size: 22, color: AppColors.neutral500),
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w500,
                  color: AppColors.neutral800,
                ),
                items: [
                  for (final item in items)
                    DropdownMenuItem<TaskCategory?>(
                      value: item.value,
                      child: Text(item.label, maxLines: 1, overflow: TextOverflow.ellipsis),
                    ),
                ],
                onChanged: onChanged,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
