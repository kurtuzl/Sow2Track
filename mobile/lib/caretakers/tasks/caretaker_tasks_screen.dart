import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/errors.dart';
import '../../core/task_categories.dart';
import '../../i18n/t.dart';
import '../../models/task.dart';
import '../../shared/widgets/filter_dropdown.dart';
import '../../shared/widgets/snack.dart';
import '../../state/my_task_controller.dart';
import '../home/widgets/caretaker_app_bar.dart';
import '../home/widgets/caretaker_drawer.dart';
import 'sheets/complete_task_sheet.dart';
import 'widgets/caretaker_task_card.dart';

enum _Filter { all, missing, completed }

/// Category dropdown options — same set as Owner's `tasks_screen.dart`
/// (`All Categories` first).
List<({String labelKey, TaskCategory? value})> _categoryOptions() => [
      (labelKey: 'allCategories', value: null),
      for (final category in taskCategoryOrder)
        (labelKey: categoryConfig(category).labelKey, value: category),
    ];

/// Caretaker Tasks — Figma Make `pages/Tasks.tsx`'s caretaker branch. Real
/// data via `GET /api/tasks/mine` and its `/complete`/`reopen` actions
/// (Caretaker-only backend, rule-B visibility). No New Task / Edit / Delete —
/// those stay Owner-only. Like every Caretaker page in Figma's persistent
/// `Layout` shell, this screen carries the SAME app shell as Home
/// (`CaretakerAppBar` + `CaretakerDrawer`), not a standalone back-arrow
/// screen.
class CaretakerTasksScreen extends StatefulWidget {
  const CaretakerTasksScreen({super.key});

  @override
  State<CaretakerTasksScreen> createState() => _CaretakerTasksScreenState();
}

class _CaretakerTasksScreenState extends State<CaretakerTasksScreen> {
  _Filter _filter = _Filter.all;

  /// `null` == "All Categories".
  TaskCategory? _categoryFilter;
  final Set<String> _busy = {};

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final c = context.read<MyTaskController>();
      if (!c.initialised) c.load();
    });
  }

  /// Completing opens the notes sheet (Figma's modal); reopening an
  /// already-completed task is a direct toggle, matching Figma's own
  /// fall-through behavior for un-completing.
  Future<void> _toggle(MyTaskController c, Task task) async {
    if (task.completed) {
      setState(() => _busy.add(task.id));
      try {
        await c.reopen(task.id);
        if (mounted) showSnack(context, context.tRead('taskMarkedIncomplete'));
      } catch (error) {
        if (mounted) showSnack(context, describeError(error), isError: true);
      } finally {
        if (mounted) setState(() => _busy.remove(task.id));
      }
      return;
    }

    final notes = await openCompleteTaskSheet(context);
    if (notes == null || !mounted) return; // sheet cancelled

    setState(() => _busy.add(task.id));
    try {
      await c.complete(task.id, completionNotes: notes.isEmpty ? null : notes);
      if (mounted) showSnack(context, context.tRead('taskCompletedMessage'));
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy.remove(task.id));
    }
  }

  List<Task> _visible(MyTaskController c) {
    final byStatus = switch (_filter) {
      _Filter.all => c.activeTasks,
      _Filter.missing => c.missingTasks,
      _Filter.completed => c.completedTasks,
    };
    if (_categoryFilter == null) return byStatus;
    return [
      for (final t in byStatus)
        if (t.category == _categoryFilter) t,
    ];
  }

  @override
  Widget build(BuildContext context) {
    final c = context.watch<MyTaskController>();

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      appBar: const CaretakerAppBar(),
      drawer: const CaretakerDrawer(current: CaretakerDestination.tasks),
      body: RefreshIndicator(
        onRefresh: () => c.load(silent: true),
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            _Header(
              controller: c,
              filter: _filter,
              onFilter: (f) => setState(() => _filter = f),
              categoryFilter: _categoryFilter,
              onCategory: (v) => setState(() => _categoryFilter = v),
            ),
            _body(c),
          ],
        ),
      ),
    );
  }

  Widget _body(MyTaskController c) {
    if (!c.initialised && c.status == MyTaskLoadStatus.loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 64),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    if (!c.initialised && c.status == MyTaskLoadStatus.error) {
      return Padding(
        padding: const EdgeInsets.all(24),
        child: _ErrorBox(
          message: c.error ?? context.t('couldNotLoadTasks'),
          onRetry: c.load,
        ),
      );
    }

    final tasks = _visible(c);
    if (tasks.isEmpty) return _EmptyState(filter: _filter);

    return Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final task in tasks) ...[
            CaretakerTaskCard(
              task: task,
              sow: c.sowById(task.sowId),
              overdue: c.isOverdue(task),
              busy: _busy.contains(task.id),
              onToggle: () => _toggle(c, task),
            ),
            const SizedBox(height: 12),
          ],
        ],
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({
    required this.controller,
    required this.filter,
    required this.onFilter,
    required this.categoryFilter,
    required this.onCategory,
  });

  final MyTaskController controller;
  final _Filter filter;
  final ValueChanged<_Filter> onFilter;
  final TaskCategory? categoryFilter;
  final ValueChanged<TaskCategory?> onCategory;

  @override
  Widget build(BuildContext context) {
    final c = controller;
    final subtitle = c.initialised
        ? context.t('tasksSubtitle', {
            'active': c.activeTasks.length,
            'completed': c.completedTasks.length,
          })
        : ' ';

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(24, 48, 24, 24),
      decoration: const BoxDecoration(
        color: AppColors.white,
        border: Border(bottom: BorderSide(color: AppColors.neutral200)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.t('navTasks'),
            style: const TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w700,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            subtitle,
            style: const TextStyle(fontSize: 14, color: AppColors.neutral600),
          ),
          const SizedBox(height: 24),
          Row(
            children: [
              for (final option in [
                (_Filter.all, context.t('filterAll')),
                (_Filter.missing, context.t('filterMissing')),
                (_Filter.completed, context.t('filterCompleted')),
              ]) ...[
                _FilterTab(
                  label: option.$2,
                  active: filter == option.$1,
                  onTap: () => onFilter(option.$1),
                ),
                const SizedBox(width: 8),
              ],
            ],
          ),
          const SizedBox(height: 12),
          FilterDropdown<TaskCategory?>(
            value: categoryFilter,
            items: _categoryOptions()
                .map((o) => (value: o.value, label: context.t(o.labelKey)))
                .toList(),
            onChanged: onCategory,
          ),
        ],
      ),
    );
  }
}

class _FilterTab extends StatelessWidget {
  const _FilterTab({
    required this.label,
    required this.active,
    required this.onTap,
  });

  final String label;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        decoration: BoxDecoration(
          color: active ? AppColors.emerald600 : AppColors.white,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: active ? AppColors.emerald600 : AppColors.neutral200,
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w500,
            color: active ? AppColors.white : AppColors.neutral600,
          ),
        ),
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState({required this.filter});

  final _Filter filter;

  @override
  Widget build(BuildContext context) {
    final (title, subtitle) = switch (filter) {
      _Filter.completed => (
          context.t('noCompletedTasks'),
          context.t('completedTasksAppearHere'),
        ),
      _Filter.missing => (
          context.t('noMissingTasks'),
          context.t('onTrackMissingTasks'),
        ),
      _Filter.all => (
          context.t('noTasksFoundTitle'),
          context.t('caretakerNoTasksDesc'),
        ),
    };

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(vertical: 48),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Column(
        children: [
          const Icon(Icons.check_circle_outline, size: 64, color: AppColors.neutral300),
          const SizedBox(height: 16),
          Text(
            title,
            style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.neutral900),
          ),
          const SizedBox(height: 8),
          Text(
            subtitle,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
          ),
        ],
      ),
    );
  }
}

class _ErrorBox extends StatelessWidget {
  const _ErrorBox({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.red50,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.red200),
      ),
      child: Column(
        children: [
          Text(
            message,
            textAlign: TextAlign.center,
            style: const TextStyle(color: AppColors.red700),
          ),
          const SizedBox(height: 12),
          OutlinedButton(onPressed: onRetry, child: Text(context.t('tryAgain'))),
        ],
      ),
    );
  }
}
