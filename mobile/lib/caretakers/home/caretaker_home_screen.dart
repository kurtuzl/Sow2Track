import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/task_categories.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/caretaker.dart';
import '../../models/task.dart';
import '../../shared/widgets/section_header.dart';
import '../../state/my_caretaker_controller.dart';
import '../../state/my_home_controller.dart';
import '../../state/my_task_controller.dart';
import '../tasks/caretaker_tasks_screen.dart';
import '../widgets/not_joined_farm_view.dart';
import 'widgets/caretaker_app_bar.dart';
import 'widgets/caretaker_drawer.dart';
import 'widgets/caretaker_farrowing_result_sheet.dart';
import 'widgets/caretaker_gestation_card.dart';
import 'widgets/caretaker_hero.dart';

/// Caretaker Home — a personalized dashboard that visually matches the Owner
/// Flutter Home (`home/home_screen.dart`): white app bar with branding + bell
/// (Notifications), white "Welcome back!" hero with bordered pastel stat
/// cards, then Today's Summary and three sections:
///   1. Sows in Gestation — this caretaker's ASSIGNED sows only
///      (`GET /api/breedings/mine`), or a "No Sows Assigned" empty state;
///   2. Upcoming Farrowing — those assigned sows due within 7 days/overdue;
///   3. Tasks Due — their own tasks (`GET /api/tasks/mine`), independent of
///      sow assignment, so they work even with no assigned sow.
/// Sow Assignment alone makes the caretaker responsible for a sow's
/// gestation and farrowing, so "Farrowed" shows for every assigned sow; the
/// backend re-verifies the assignment on every submit. No Owner-only
/// elements (New Breeding, Awaiting Confirmation, Edit/Delete) appear here.
class CaretakerHomeScreen extends StatefulWidget {
  const CaretakerHomeScreen({super.key});

  @override
  State<CaretakerHomeScreen> createState() => _CaretakerHomeScreenState();
}

class _CaretakerHomeScreenState extends State<CaretakerHomeScreen> {
  late final Timer _clock;
  DateTime _now = nowInManila();

  @override
  void initState() {
    super.initState();
    _clock = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() => _now = nowInManila());
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      // A not-yet-active caretaker has no farm to load data for — this
      // would just 404 (see NotJoinedFarmView, shown instead below).
      final isActive =
          context.read<MyCaretakerController>().record?.status == CaretakerStatus.active;
      if (!isActive) return;
      context.read<MyHomeController>().load();
      // Tasks Due — the caretaker's own tasks, independent of sow assignment.
      context.read<MyTaskController>().load();
    });
  }

  @override
  void dispose() {
    _clock.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final myCaretaker = context.watch<MyCaretakerController>();
    final record = myCaretaker.record;
    final isActive = record?.status == CaretakerStatus.active;

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      appBar: const CaretakerAppBar(),
      drawer: const CaretakerDrawer(current: CaretakerDestination.home),
      body: isActive
          ? _ActiveHome(now: _now)
          : NotJoinedFarmView(caretakerId: record?.id),
    );
  }
}

class _ActiveHome extends StatelessWidget {
  const _ActiveHome({required this.now});

  final DateTime now;

  @override
  Widget build(BuildContext context) {
    final c = context.watch<MyHomeController>();

    return RefreshIndicator(
      onRefresh: () => Future.wait([
        c.load(silent: true),
        context.read<MyTaskController>().load(silent: true),
      ]),
      child: ListView(
        padding: EdgeInsets.zero,
        children: [
          CaretakerHero(now: now, controller: c),
          Padding(
            padding: const EdgeInsets.all(24),
            child: _Body(controller: c),
          ),
        ],
      ),
    );
  }
}

class _Body extends StatelessWidget {
  const _Body({required this.controller});

  final MyHomeController controller;

  Future<void> _openFarrowing(BuildContext context, Breeding breeding) =>
      openCaretakerFarrowingResultSheet(context, breeding);

  @override
  Widget build(BuildContext context) {
    final c = controller;

    if (!c.initialised && c.status == MyHomeLoadStatus.loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 48),
        child: Center(child: CircularProgressIndicator()),
      );
    }

    final confirmed = c.confirmedBreedings;
    final sowsFailed = !c.initialised && c.status == MyHomeLoadStatus.error;

    // Personalized dashboard, top to bottom: Sows in Gestation → Upcoming
    // Farrowing → Tasks Due. Everything sow-related is already scoped
    // server-side to this caretaker's own ASSIGNED sows (`/api/*/mine`);
    // Tasks Due comes from their own tasks (`/api/tasks/mine`), which never
    // depend on having an assigned sow — so a caretaker with no assigned sow
    // still gets a full, working Home (Tasks + the app bar's Notifications).
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (sowsFailed)
          _ErrorBox(
            message: c.error ?? context.t('couldNotLoadMyHome'),
            onRetry: c.load,
          )
        else ...[
          _TodaySummary(controller: c),
          const SizedBox(height: 20),
          // 1. Sows in Gestation — only this caretaker's assigned sows.
          SectionHeader(context.t('sowsInGestation')),
          const SizedBox(height: 12),
          if (confirmed.isEmpty)
            const _EmptyAssignedSows()
          else
            for (final breeding in confirmed) ...[
              CaretakerGestationCard(
                breeding: breeding,
                daysRemaining: c.daysRemaining(breeding),
                gestationDay: c.gestationDay(breeding),
                progressPercent: c.progressPercent(breeding),
                latestAssessment: c.latestAssessment(breeding.id),
                onFarrowed: () => _openFarrowing(context, breeding),
              ),
              const SizedBox(height: 12),
            ],
          // 2. Upcoming Farrowing — assigned sows approaching farrowing.
          // Hidden when no sow is assigned (the empty state above says so).
          if (confirmed.isNotEmpty) ...[
            const SizedBox(height: 12),
            SectionHeader(context.t('upcomingFarrowingTitle')),
            const SizedBox(height: 12),
            _UpcomingFarrowing(
              controller: c,
              onFarrowed: (b) => _openFarrowing(context, b),
            ),
          ],
        ],
        // 3. Tasks Due — independent of sow assignment.
        const SizedBox(height: 24),
        SectionHeader(context.t('tasksDueTitle')),
        const SizedBox(height: 2),
        Text(
          context.t('tasksDueSubtitle'),
          style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
        ),
        const SizedBox(height: 12),
        const _TasksDue(),
      ],
    );
  }
}

/// Upcoming Farrowing — the caretaker's assigned, confirmed gestations due
/// within the next 7 days (or already past their expected date), soonest
/// first, as compact rows with a countdown and the existing "Farrowed"
/// action (same Farrowing Result sheet as the cards above).
class _UpcomingFarrowing extends StatelessWidget {
  const _UpcomingFarrowing({required this.controller, required this.onFarrowed});

  static const int windowDays = 7;

  final MyHomeController controller;
  final ValueChanged<Breeding> onFarrowed;

  @override
  Widget build(BuildContext context) {
    final c = controller;
    final upcoming = [
      for (final b in c.confirmedBreedings)
        if (c.daysRemaining(b) <= windowDays) b,
    ]..sort((a, b) => c.daysRemaining(a).compareTo(c.daysRemaining(b)));

    if (upcoming.isEmpty) {
      return _QuietBox(
        icon: Icons.event_available_rounded,
        message: context.t('upcomingFarrowingEmpty'),
      );
    }

    return _ListCard(
      children: [
        for (final b in upcoming) _UpcomingFarrowingRow(
          breeding: b,
          daysRemaining: c.daysRemaining(b),
          onFarrowed: () => onFarrowed(b),
        ),
      ],
    );
  }
}

class _UpcomingFarrowingRow extends StatelessWidget {
  const _UpcomingFarrowingRow({
    required this.breeding,
    required this.daysRemaining,
    required this.onFarrowed,
  });

  final Breeding breeding;
  final int daysRemaining;
  final VoidCallback onFarrowed;

  @override
  Widget build(BuildContext context) {
    final overdue = daysRemaining < 0;
    final (label, fg, bg) = overdue
        ? (context.t('farrowingOverdueDaysLabel', {'n': -daysRemaining}), AppColors.red700, AppColors.red50)
        : daysRemaining == 0
            ? (context.t('farrowsTodayLabel'), AppColors.amber700, AppColors.amber50)
            : daysRemaining == 1
                ? (context.t('farrowsTomorrowLabel'), AppColors.amber700, AppColors.amber50)
                : (context.t('farrowsInDaysLabel', {'n': daysRemaining}), AppColors.orange600, AppColors.orange50);

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      child: Row(
        children: [
          Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(color: bg, shape: BoxShape.circle),
            child: Icon(Icons.child_friendly_rounded, size: 18, color: fg),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  breeding.sowNumber,
                  style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: AppColors.neutral900),
                ),
                const SizedBox(height: 2),
                Text(
                  formatDate(breeding.expectedFarrowingDate),
                  style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
                ),
              ],
            ),
          ),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
            decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(999)),
            child: Text(label, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: fg)),
          ),
          const SizedBox(width: 6),
          TextButton(
            onPressed: onFarrowed,
            style: TextButton.styleFrom(
              foregroundColor: AppColors.blue700,
              minimumSize: const Size(0, 40),
              padding: const EdgeInsets.symmetric(horizontal: 10),
              textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
            ),
            child: Text(context.t('farrowed')),
          ),
        ],
      ),
    );
  }
}

/// Tasks Due — the caretaker's own incomplete tasks that are overdue or due
/// within the next 7 days, soonest first (max 5), each tappable into the
/// Tasks screen, plus a "View all tasks" link. Reuses [MyTaskController]
/// (`GET /api/tasks/mine`) — tasks assigned to this caretaker whether or not
/// they're tied to a sow; never filtered by sow assignment here.
class _TasksDue extends StatelessWidget {
  const _TasksDue();

  static const int windowDays = 7;
  static const int maxRows = 5;

  void _openTasks(BuildContext context) =>
      Navigator.of(context).push(MaterialPageRoute(builder: (_) => const CaretakerTasksScreen()));

  @override
  Widget build(BuildContext context) {
    final t = context.watch<MyTaskController>();

    if (!t.initialised) {
      if (t.status == MyTaskLoadStatus.error) {
        return _ErrorBox(message: t.error ?? context.t('couldNotLoadTasks'), onRetry: t.load);
      }
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 24),
        child: Center(child: CircularProgressIndicator()),
      );
    }

    final today = parseDate(todayString())!;
    final due = [
      for (final task in t.activeTasks)
        if (() {
          final d = parseDate(task.dueDate);
          return d != null && calendarDaysBetween(today, d) <= windowDays;
        }())
          task,
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (due.isEmpty)
          _QuietBox(icon: Icons.task_alt_rounded, message: context.t('tasksDueEmpty'))
        else
          _ListCard(
            children: [
              for (final task in due.take(maxRows))
                _TaskDueRow(
                  task: task,
                  sowTag: t.sowById(task.sowId)?.tagId,
                  overdue: t.isOverdue(task),
                  onTap: () => _openTasks(context),
                ),
            ],
          ),
        if (t.activeTasks.isNotEmpty) ...[
          const SizedBox(height: 8),
          Align(
            alignment: Alignment.centerRight,
            child: TextButton.icon(
              onPressed: () => _openTasks(context),
              icon: const Icon(Icons.chevron_right_rounded, size: 18),
              iconAlignment: IconAlignment.end,
              label: Text(context.t('viewAllTasksButton', {'n': t.activeTasks.length})),
              style: TextButton.styleFrom(foregroundColor: AppColors.emerald700),
            ),
          ),
        ],
      ],
    );
  }
}

class _TaskDueRow extends StatelessWidget {
  const _TaskDueRow({
    required this.task,
    required this.sowTag,
    required this.overdue,
    required this.onTap,
  });

  final Task task;
  final String? sowTag;
  final bool overdue;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final cfg = categoryConfig(task.category);
    final isToday = task.dueDate == todayString();
    final time = task.dueTime.isNotEmpty ? ' · ${formatTimeString12h(task.dueTime)}' : '';
    final when = overdue
        ? '${context.t('overdue')} · ${formatDate(task.dueDate)}$time'
        : isToday
            ? '${context.t('taskDueTodayLabel')}$time'
            : '${formatDate(task.dueDate)}$time';

    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        child: Row(
          children: [
            Container(
              width: 36,
              height: 36,
              decoration: BoxDecoration(color: cfg.background, borderRadius: BorderRadius.circular(10)),
              child: Icon(cfg.icon, size: 18, color: cfg.foreground),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    task.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.neutral900),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    [when, ?sowTag].join(' · '),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: overdue || isToday ? FontWeight.w600 : FontWeight.w400,
                      color: overdue
                          ? AppColors.red600
                          : isToday
                              ? AppColors.amber700
                              : AppColors.neutral500,
                    ),
                  ),
                ],
              ),
            ),
            const Icon(Icons.chevron_right_rounded, size: 20, color: AppColors.neutral300),
          ],
        ),
      ),
    );
  }
}

/// White rounded card holding divided rows (Upcoming Farrowing, Tasks Due).
class _ListCard extends StatelessWidget {
  const _ListCard({required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Column(
        children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i != 0) const Divider(height: 1, color: AppColors.neutral100),
            children[i],
          ],
        ],
      ),
    );
  }
}

/// Compact "nothing here" message for a dashboard section.
class _QuietBox extends StatelessWidget {
  const _QuietBox({required this.icon, required this.message});

  final IconData icon;
  final String message;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Row(
        children: [
          Icon(icon, size: 20, color: AppColors.emerald500),
          const SizedBox(width: 10),
          Expanded(
            child: Text(message, style: const TextStyle(fontSize: 13, color: AppColors.neutral600)),
          ),
        ],
      ),
    );
  }
}

class _TodaySummary extends StatelessWidget {
  const _TodaySummary({required this.controller});

  final MyHomeController controller;

  @override
  Widget build(BuildContext context) {
    final highRisk = controller.highRiskCount;
    final needsAssessment = controller.notYetAssessedCount;

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [AppColors.amber50, AppColors.orange50],
        ),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.amber200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.error_rounded, size: 20, color: AppColors.amber700),
              const SizedBox(width: 8),
              Text(
                context.t('todaysSummaryTitle'),
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w600,
                  color: AppColors.amber900,
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            highRisk > 0
                ? context.t('sowsNeedAttentionMessage', {'n': highRisk})
                : context.t('allSowsStableMessage'),
            style: TextStyle(
              fontSize: 14,
              fontWeight: highRisk > 0 ? FontWeight.w500 : FontWeight.w400,
              color: highRisk > 0 ? AppColors.red700 : AppColors.emerald700,
            ),
          ),
          if (needsAssessment > 0) ...[
            const SizedBox(height: 2),
            Text(
              context.t('sowsNotYetAssessedMessage', {'n': needsAssessment}),
              style: const TextStyle(fontSize: 14, color: AppColors.amber700),
            ),
          ],
        ],
      ),
    );
  }
}

class _EmptyAssignedSows extends StatelessWidget {
  const _EmptyAssignedSows();

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(vertical: 48, horizontal: 16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Column(
        children: [
          const Icon(Icons.savings_rounded, size: 64, color: AppColors.neutral300),
          const SizedBox(height: 16),
          Text(
            context.t('noSowsAssignedTitle'),
            style: const TextStyle(
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            context.t('noSowsAssignedDesc'),
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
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
    return Padding(
      padding: const EdgeInsets.all(24),
      child: Container(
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
      ),
    );
  }
}
