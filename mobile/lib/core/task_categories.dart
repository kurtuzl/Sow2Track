import 'package:flutter/material.dart';

import '../models/task.dart';
import 'app_colors.dart';
import '../shared/widgets/lucide_icons.dart';

/// Category → colour / icon / label config shared by the Tasks and Calendar
/// screens. Mirrors the Web `web/src/lib/taskCategories.ts` — colours and
/// labels are pinned to the Figma prototype, not invented here.
class CategoryConfig {
  const CategoryConfig({
    required this.labelKey,
    required this.icon,
    required this.glyph,
    required this.foreground,
    required this.background,
    required this.border,
    required this.dot,
    required this.activeColor,
  });

  final String labelKey;
  final IconData icon;

  /// The same icon Web shows (Lucide) — what Tasks and the Calendar draw.
  final LucideGlyph glyph;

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

// Colours by kind of work (same as Web): Heat Check yellow, Health
// Assessment green, Care pink, farm tasks blue (General), cyan (Cleaning,
// water) and orange (Feeding). Red stays for Missed / Overdue.
const Map<TaskCategory, CategoryConfig> _config = {
  TaskCategory.farrowing: CategoryConfig(
    labelKey: 'categoryFarrowing',
    icon: Icons.checklist_rounded,
    glyph: Lucide.clipboardList,
    foreground: AppColors.blue700,
    background: AppColors.blue50,
    border: AppColors.blue200,
    dot: AppColors.blue500,
    activeColor: AppColors.blue600,
  ),
  TaskCategory.feeding: CategoryConfig(
    labelKey: 'categoryFeeding',
    icon: Icons.grain_rounded,
    glyph: Lucide.clipboardList,
    foreground: AppColors.orange700,
    background: AppColors.orange50,
    border: AppColors.orange200,
    dot: AppColors.orange500,
    activeColor: AppColors.orange500,
  ),
  TaskCategory.cleaning: CategoryConfig(
    labelKey: 'categoryCleaning',
    icon: Icons.water_drop_rounded,
    glyph: Lucide.clipboardList,
    foreground: AppColors.cyan700,
    background: AppColors.cyan50,
    border: AppColors.cyan200,
    dot: AppColors.cyan500,
    activeColor: AppColors.cyan600,
  ),
  // Health Assessment: a deeper green, #047857.
  TaskCategory.healthMonitoring: CategoryConfig(
    labelKey: 'categoryHealthMonitoring',
    icon: Icons.monitor_heart_rounded,
    glyph: Lucide.activity,
    foreground: AppColors.emerald800,
    background: AppColors.emerald100,
    border: AppColors.emerald300,
    dot: AppColors.emerald700,
    activeColor: AppColors.emerald700,
  ),
  TaskCategory.vaccination: CategoryConfig(
    labelKey: 'categoryVaccination',
    icon: Icons.vaccines_rounded,
    glyph: Lucide.syringe,
    foreground: AppColors.pink700,
    background: AppColors.pink50,
    border: AppColors.pink200,
    dot: AppColors.pink500,
    activeColor: AppColors.pink600,
  ),
  TaskCategory.heatCheck: CategoryConfig(
    labelKey: 'categoryHeatCheck',
    icon: Icons.assignment_turned_in_outlined,
    glyph: Lucide.clipboardCheck,
    foreground: AppColors.amber700,
    background: AppColors.amber50,
    border: AppColors.amber200,
    dot: AppColors.amber500,
    activeColor: AppColors.amber500,
  ),
  TaskCategory.general: CategoryConfig(
    labelKey: 'categoryGeneral',
    icon: Icons.checklist_rounded,
    glyph: Lucide.clipboardList,
    foreground: AppColors.blue700,
    background: AppColors.blue50,
    border: AppColors.blue200,
    dot: AppColors.blue500,
    activeColor: AppColors.blue600,
  ),
};

/// Display config for [category]. Every everyday job — General, Cleaning
/// and the old kinds (Feeding, Farrowing) — is one kind: Farm Task (saved
/// data is unchanged; new ones are saved as General). Same as Web.
CategoryConfig categoryConfig(TaskCategory category) =>
    workKindOf(category) == TaskCategory.general ? _farmTask : _config[category] ?? _farmTask;

/// Farm Task: cleaning, repairs, pests, supplies, moving sows… one kind, cyan.
const CategoryConfig _farmTask = CategoryConfig(
  labelKey: 'kindFarmTask',
  icon: Icons.checklist_rounded,
  glyph: Lucide.clipboardList,
  foreground: AppColors.cyan700,
  background: AppColors.cyan50,
  border: AppColors.cyan200,
  dot: AppColors.cyan500,
  activeColor: AppColors.cyan600,
);

/// Which "kind of work" a task belongs to on the Tasks filter. [TaskCategory.general]
/// stands for Farm tasks — General, Cleaning and the old kinds (Feeding,
/// Farrowing).
TaskCategory workKindOf(TaskCategory c) => switch (c) {
      TaskCategory.healthMonitoring || TaskCategory.heatCheck || TaskCategory.vaccination => c,
      _ => TaskCategory.general,
    };

/// The Tasks kind filter: All · Farm tasks · Health check · Heat check ·
/// Vaccination & Care (same as Web).
const List<({String labelKey, TaskCategory? value})> taskKindFilterOptions = [
  (labelKey: 'allKinds', value: null),
  (labelKey: 'kindFarmTasks', value: TaskCategory.general),
  (labelKey: 'kindHealthCheck', value: TaskCategory.healthMonitoring),
  (labelKey: 'kindHeatCheck', value: TaskCategory.heatCheck),
  (labelKey: 'navCare', value: TaskCategory.vaccination),
];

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
