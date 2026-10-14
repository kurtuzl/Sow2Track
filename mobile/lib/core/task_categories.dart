import 'package:flutter/material.dart';

import '../models/task.dart';
import 'app_colors.dart';

/// Category → colour / icon / label config shared by the Tasks and Calendar
/// screens. Mirrors the Web `web/src/lib/taskCategories.ts` — colours and
/// labels are pinned to the Figma prototype, not invented here.
class CategoryConfig {
  const CategoryConfig({
    required this.labelKey,
    required this.icon,
    required this.foreground,
    required this.background,
    required this.border,
    required this.dot,
    required this.activeColor,
  });

  final String labelKey;
  final IconData icon;

  /// Icon / text colour on chips and the sidebar.
  final Color foreground;

  /// Background for chips, sidebar rows, and the detail header.
  final Color background;

  /// Chip border colour (Figma `categoryUtils.ts` `border-*-200`).
  final Color border;

  /// Legend / calendar-day-dot colour.
  final Color dot;

  /// Fill for an *active* Calendar filter chip (Figma `Calendar.tsx`
  /// `chipActive`). Chip text is white when active.
  final Color activeColor;
}

const Map<TaskCategory, CategoryConfig> _config = {
  TaskCategory.farrowing: CategoryConfig(
    labelKey: 'categoryFarrowing',
    icon: Icons.savings_rounded,
    foreground: AppColors.emerald700,
    background: AppColors.emerald50,
    border: AppColors.emerald200,
    dot: AppColors.emerald500,
    activeColor: AppColors.emerald600,
  ),
  TaskCategory.feeding: CategoryConfig(
    labelKey: 'categoryFeeding',
    // Matches Web's Wheat (lucide-react) — a grain icon, not lawn grass.
    icon: Icons.grain_rounded,
    foreground: AppColors.blue700,
    background: AppColors.blue50,
    border: AppColors.blue200,
    dot: AppColors.blue500,
    activeColor: AppColors.blue600,
  ),
  TaskCategory.cleaning: CategoryConfig(
    labelKey: 'categoryCleaning',
    icon: Icons.water_drop_rounded,
    foreground: AppColors.purple700,
    background: AppColors.purple50,
    border: AppColors.purple200,
    dot: AppColors.purple500,
    activeColor: AppColors.purple600,
  ),
  TaskCategory.healthMonitoring: CategoryConfig(
    labelKey: 'categoryHealthMonitoring',
    icon: Icons.thermostat,
    foreground: AppColors.amber700,
    background: AppColors.amber50,
    border: AppColors.amber200,
    dot: AppColors.amber500,
    activeColor: AppColors.amber500,
  ),
  TaskCategory.vaccination: CategoryConfig(
    labelKey: 'categoryVaccination',
    icon: Icons.vaccines_rounded,
    foreground: AppColors.teal700,
    background: AppColors.teal50,
    border: AppColors.teal200,
    dot: AppColors.teal500,
    activeColor: AppColors.teal600,
  ),
  // Indigo, its own calm colour (same as Web).
  TaskCategory.heatCheck: CategoryConfig(
    labelKey: 'categoryHeatCheck',
    icon: Icons.assignment_turned_in_outlined,
    foreground: AppColors.indigo700,
    background: AppColors.indigo50,
    border: AppColors.indigo200,
    dot: AppColors.indigo500,
    activeColor: AppColors.indigo600,
  ),
  TaskCategory.general: CategoryConfig(
    labelKey: 'categoryGeneral',
    icon: Icons.checklist_rounded,
    foreground: AppColors.neutral600,
    background: AppColors.neutral100,
    border: AppColors.neutral200,
    dot: AppColors.neutral400,
    activeColor: AppColors.neutral600,
  ),
};

/// Display config for [category], falling back to "General".
CategoryConfig categoryConfig(TaskCategory category) =>
    _config[category] ?? _config[TaskCategory.general]!;

/// Category dropdown order for the Create / Edit Task forms ("General" first).
const List<TaskCategory> taskCategoryOrder = [
  TaskCategory.general,
  TaskCategory.feeding,
  TaskCategory.cleaning,
  TaskCategory.healthMonitoring,
  TaskCategory.farrowing,
  TaskCategory.vaccination,
  TaskCategory.heatCheck,
];

/// Every category except Vaccination, Medication & Practice — that one is
/// only for a task made for a plan (Owner, from Create Task).
final List<TaskCategory> ordinaryTaskCategories = [
  for (final c in taskCategoryOrder)
    if (c != TaskCategory.vaccination) c,
];
