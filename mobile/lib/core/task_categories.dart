import 'package:flutter/material.dart';

import '../models/task.dart';
import 'app_colors.dart';

/// Category → colour / icon / label config shared by the Tasks and Calendar
/// screens. Mirrors the Web `web/src/lib/taskCategories.ts` — colours and
/// labels are pinned to the Figma prototype, not invented here.
class CategoryConfig {
  const CategoryConfig({
    required this.label,
    required this.icon,
    required this.foreground,
    required this.background,
    required this.dot,
  });

  final String label;
  final IconData icon;

  /// Icon / text colour on chips and the sidebar.
  final Color foreground;

  /// Background for chips, sidebar rows, and the detail header.
  final Color background;

  /// Legend / filter-dot colour.
  final Color dot;
}

const Map<TaskCategory, CategoryConfig> _config = {
  TaskCategory.farrowing: CategoryConfig(
    label: 'Farrowing',
    icon: Icons.savings_outlined,
    foreground: AppColors.emerald700,
    background: AppColors.emerald50,
    dot: AppColors.emerald500,
  ),
  TaskCategory.feeding: CategoryConfig(
    label: 'Feeding',
    icon: Icons.restaurant_outlined,
    foreground: AppColors.blue700,
    background: AppColors.blue50,
    dot: AppColors.blue500,
  ),
  TaskCategory.cleaning: CategoryConfig(
    label: 'Cleaning',
    icon: Icons.water_drop_outlined,
    foreground: AppColors.purple700,
    background: AppColors.purple50,
    dot: AppColors.purple500,
  ),
  TaskCategory.healthMonitoring: CategoryConfig(
    label: 'Health Monitoring',
    icon: Icons.thermostat,
    foreground: AppColors.amber700,
    background: AppColors.amber50,
    dot: AppColors.amber500,
  ),
  TaskCategory.assistedFarrowing: CategoryConfig(
    label: 'Assisted Farrowing',
    icon: Icons.medical_services_outlined,
    foreground: AppColors.teal700,
    background: AppColors.teal50,
    dot: AppColors.teal500,
  ),
  TaskCategory.general: CategoryConfig(
    label: 'General',
    icon: Icons.circle_outlined,
    foreground: AppColors.neutral600,
    background: AppColors.neutral100,
    dot: AppColors.neutral400,
  ),
};

/// Display config for [category], falling back to "General".
CategoryConfig categoryConfig(TaskCategory category) =>
    _config[category] ?? _config[TaskCategory.general]!;

/// Dropdown / filter-tab order used by the Web forms and Calendar
/// ("General" first).
const List<TaskCategory> taskCategoryOrder = [
  TaskCategory.general,
  TaskCategory.feeding,
  TaskCategory.cleaning,
  TaskCategory.healthMonitoring,
  TaskCategory.farrowing,
  TaskCategory.assistedFarrowing,
];

/// Calendar legend, in Figma's order (`CALENDAR_LEGEND` on Web).
const List<({String label, Color dot})> calendarLegend = [
  (label: 'Farrowing (Due)', dot: AppColors.emerald500),
  (label: 'Feeding', dot: AppColors.blue500),
  (label: 'Cleaning', dot: AppColors.purple500),
  (label: 'Health Monitoring', dot: AppColors.amber500),
  (label: 'Assisted Farrowing', dot: AppColors.teal500),
  (label: 'General', dot: AppColors.neutral400),
];
