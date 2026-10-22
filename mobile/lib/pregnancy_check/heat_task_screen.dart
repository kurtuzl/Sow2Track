import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../caretakers/home/widgets/caretaker_pregnancy_check_card.dart';
import '../core/app_colors.dart';
import '../core/date_utils.dart';
import '../core/home_focus.dart';
import '../core/pregnancy_check.dart';
import '../home/widgets/awaiting_confirmation_card.dart';
import '../i18n/t.dart';
import '../models/breeding.dart';
import '../models/notification.dart';
import '../models/task.dart';
import '../shared/widgets/app_scaffold.dart';
import '../shared/widgets/task_banner.dart';
import '../state/breeding_controller.dart';
import '../state/my_home_controller.dart';
import '../state/pregnancy_check_controller.dart';

/// Opened from a Heat Check task — or the Owner's own heat check on Tasks —
/// the same flow as a Health check task: ONLY that sow's card, the green
/// banner on top ("Recording a heat check completes this task"), and "View
/// all sows ›", which goes to Awaiting Check itself with her card outlined.
/// ← (top-left) goes back where you came from. After her check is recorded
/// the banner says "✓ Task done".
class HeatTaskScreen extends StatefulWidget {
  const HeatTaskScreen({
    super.key,
    required this.sowId,
    required this.title,
    required this.when,
    required this.caretaker,
    this.taskId,
    this.round,
    this.dueDate,
  });

  /// From a Heat Check task.
  factory HeatTaskScreen.forTask({Key? key, required Task task, required bool caretaker}) => HeatTaskScreen(
        key: key,
        sowId: task.sowId!,
        title: task.title,
        when: [
          formatDate(task.dueDate),
          if (task.dueTime.isNotEmpty) formatTimeString12h(task.dueTime),
        ].join(' · '),
        taskId: task.id,
        dueDate: task.dueDate,
        caretaker: caretaker,
      );

  final String sowId;
  final String title;

  /// The task's due day — tells a 2nd check's task from a 1st's.
  final String? dueDate;

  /// "Nov 1, 2026 · 6:00 AM" (a task) or "Nov 1 – Nov 7" (a window).
  final String when;

  /// The caretaker's side (their own cards and /mine data).
  final bool caretaker;

  /// The Heat Check task it's for: done once that task is gone.
  final String? taskId;

  /// The Owner's own heat check (no task): which window (1st / 2nd) — done
  /// once that window's check is recorded.
  final int? round;

  @override
  State<HeatTaskScreen> createState() => _HeatTaskScreenState();
}

class _HeatTaskScreenState extends State<HeatTaskScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _refresh());
  }

  /// Fresh: her checks, and whether the task is still open (on open, and
  /// when pulled down).
  Future<void> _refresh() async {
    if (!mounted) return;
    await Future.wait([
      _checks(listen: false)?.ensureLoaded(force: true) ?? Future<void>.value(),
      if (widget.caretaker)
        context.read<MyHomeController?>()?.load(silent: true) ?? Future<void>.value()
      else
        context.read<BreedingController?>()?.load(silent: true) ?? Future<void>.value(),
    ]);
  }

  PregnancyCheckController? _checks({bool listen = true}) {
    try {
      if (widget.caretaker) {
        return listen ? context.watch<MyPregnancyCheckController>() : context.read<MyPregnancyCheckController>();
      }
      return listen ? context.watch<PregnancyCheckController>() : context.read<PregnancyCheckController>();
    } on ProviderNotFoundException {
      return null;
    }
  }

  /// Awaiting Check itself (Home), with her card outlined.
  void _viewAll() {
    if (widget.caretaker) {
      Navigator.of(context).popUntil((route) => route.isFirst);
      caretakerHomeFocus.value = HomeFocusRequest(widget.sowId);
    } else {
      context.go('/', extra: AwaitingNotificationLaunch(highlightSowId: widget.sowId));
    }
  }

  @override
  Widget build(BuildContext context) {
    final checks = _checks();
    final waiting = widget.caretaker
        ? (context.watch<MyHomeController?>()?.waitingBreedings ?? const <Breeding>[])
        : (context.watch<BreedingController?>()?.pendingBreedings ?? const <Breeding>[])
            .where((b) => b.pregnancyStatus == Breeding.statusPending)
            .toList();
    final hers = waiting.where((b) => b.sowId == widget.sowId).firstOrNull;

    final status = hers == null || checks == null
        ? null
        : statusOfChecks(
            hers.breedingDate,
            attemptChecks(checks.checks, hers.id, hers.breedingDate),
            todayString(),
          );
    final bool done;
    if (checks == null || !checks.initialised) {
      done = false;
    } else if (widget.taskId != null) {
      done = checks.openTaskFor(widget.sowId)?.taskId != widget.taskId;
    } else {
      final rows = status == null ? const <CheckRow>[] : checkRowsOf(status, attemptChecks(checks.checks, hers!.id, hers.breedingDate));
      final i = (widget.round ?? 1) - 1;
      done = hers == null || (i < rows.length && rows[i].kind == 'done');
    }
    // Before her first window: say from when she can be checked.
    String? extra;
    if (!done && status != null) {
      final block = recordBlockOf(status);
      if (block != null && block.key == 'recordAvailableFrom' && block.date != null) {
        // A 2nd check's task before her 1st window: say the 1st comes first
        // (not just "from Nov 3", which reads like the 2nd's day).
        final secondRound = (widget.round ?? 1) > 1 ||
            (widget.dueDate != null &&
                hers != null &&
                checkDayOf(hers.breedingDate, widget.dueDate!) >= secondWindowFrom);
        extra = secondRound
            ? context.t('heatTaskFirstComesFirst', {
                'from': context.fmtDate(block.date),
                'to': context.fmtDate(addCheckDays(block.date!, firstWindowTo - firstWindowFrom)),
              })
            : context.t('heatTaskBannerFrom', {'date': context.fmtDate(block.date)});
      }
    }

    final body = RefreshIndicator(
      onRefresh: _refresh,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.zero,
        children: [
          // The page header — same as Health and Vaccination & Care.
          Container(
            key: const Key('heatTaskHeader'),
            width: double.infinity,
            decoration: const BoxDecoration(
              color: AppColors.white,
              border: Border(bottom: BorderSide(color: AppColors.neutral200)),
            ),
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  context.t('awaitingCheckGroup'),
                  style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w700, color: AppColors.neutral900),
                ),
                const SizedBox(height: 4),
                Text(
                  context.t('awaitingCheckCaption'),
                  style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
          TaskBanner(
            onViewAll: _viewAll,
            viewAllKey: const Key('heatTaskViewAll'),
            title: widget.title,
            when: widget.when,
            hint: context.t(widget.taskId != null ? 'heatTaskBannerHint' : 'heatWorkBannerHint'),
            extra: extra,
            done: done,
          ),
          const SizedBox(height: 12),
          if (hers == null)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 24),
              child: Text(
                context.t('awaitingGroupEmpty'),
                key: const Key('heatTaskEmpty'),
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
              ),
            )
          else
            widget.caretaker
                ? CaretakerPregnancyCheckCard(key: ValueKey('heatTaskCard-${hers.id}'), breeding: hers)
                : AwaitingConfirmationCard(key: ValueKey('heatTaskCard-${hers.id}'), breeding: hers),
              ],
            ),
          ),
        ],
      ),
    );
    // The Owner: the app's own bar (logo, bell, ←) like Health and
    // Vaccination & Care. A caretaker keeps their plain bar.
    if (!widget.caretaker) {
      return AppScaffold(currentRoute: '/', showBack: true, body: body);
    }
    return Scaffold(
      backgroundColor: AppColors.neutral50,
      appBar: AppBar(
        backgroundColor: AppColors.white,
        foregroundColor: AppColors.neutral900,
        elevation: 0,
        scrolledUnderElevation: 0,
      ),
      body: body,
    );
  }
}
