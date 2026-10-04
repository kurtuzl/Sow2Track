import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/api_exception.dart';
import '../../core/app_colors.dart';
import '../../core/assessment.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/health_assessment.dart';
import '../../models/sow.dart';
import '../../models/task.dart';
import '../../shared/widgets/pill.dart';
import '../../state/caretaker_sows_controller.dart';
import '../../state/my_caretaker_controller.dart';
import '../../state/my_home_controller.dart';
import '../../state/my_task_controller.dart';
import '../home/widgets/caretaker_farrowing_result_sheet.dart';
import '../sow_condition/sheets/caretaker_assessment_history_sheet.dart';
import '../sow_condition/sheets/caretaker_health_assessment_sheet.dart';

/// Phase 4 (Caretaker Access redesign) — the Caretaker's own single-sow
/// detail screen. Previously entirely absent (the architecture audit
/// confirmed every sow-related Caretaker notification had to fall back to
/// the generic Sow Condition list for exactly this reason). READ-ONLY by
/// construction: this file contains no Owner-management call of any kind
/// (no edit/delete/archive/register/breeding-mutation) — only the existing,
/// already-authorized Caretaker actions (Health Assessment, Record
/// Farrowing) ever appear, and only when the backend's own rules actually
/// permit them for THIS sow.
///
/// Data availability is honest about what the backend actually supports for
/// a Caretaker: BASIC INFO + ASSIGNMENT come from the farm-wide
/// `GET /api/sows/farm-visible/:id` (Phase 1) for ANY visible sow.
/// GESTATION/HEALTH/FARROWING are only ever populated for the caretaker's
/// OWN assigned sow — there is no farm-wide breeding/health-assessment read
/// endpoint for Caretakers, so those sections honestly say so rather than
/// inventing data for an unassigned or another caretaker's sow. TASKS uses
/// whatever [MyTaskController] already correctly authorizes (Phase 1's task
/// visibility fix), independent of this sow's own assignment.
class CaretakerSowDetailScreen extends StatefulWidget {
  const CaretakerSowDetailScreen({super.key, required this.sowId});

  final String sowId;

  @override
  State<CaretakerSowDetailScreen> createState() => _CaretakerSowDetailScreenState();
}

enum _DetailLoad { loading, ready, error, notFound }

class _CaretakerSowDetailScreenState extends State<CaretakerSowDetailScreen> {
  _DetailLoad _status = _DetailLoad.loading;
  Sow? _sow;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _status = _DetailLoad.loading);
    try {
      final sow = await context.read<CaretakerSowsController>().fetchDetail(widget.sowId);
      if (!mounted) return;
      setState(() {
        _sow = sow;
        _status = _DetailLoad.ready;
      });
    } catch (error) {
      if (!mounted) return;
      // A 404 means the sow is gone, archived, or in a different farm — the
      // backend already refuses to distinguish those (no information leak);
      // this screen shows the same "not available" state for all of them,
      // never a different message that could hint at which case it was.
      final is404 = error is ApiException && error.statusCode == 404;
      setState(() {
        _status = is404 ? _DetailLoad.notFound : _DetailLoad.error;
        _error = describeError(error);
      });
    }
  }

  /// Re-fetches this sow after a farrowing attempt (success or failure) so
  /// the screen reflects whatever the backend's canonical state now is —
  /// e.g. if assignment/permission changed since the screen first loaded,
  /// this picks that up rather than leaving a stale view on screen.
  Future<void> _refreshAfterFarrowingAttempt() async {
    await context.read<MyHomeController>().load(silent: true);
    if (!mounted) return;
    await _load();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.neutral50,
      appBar: AppBar(title: Text(_sow?.tagId ?? context.t('sowDetailsTitle'))),
      body: switch (_status) {
        _DetailLoad.loading => const Center(child: CircularProgressIndicator()),
        _DetailLoad.notFound => _MessageBox(message: context.t('sowNotAvailableMessage')),
        _DetailLoad.error => _MessageBox(
            message: _error ?? context.t('couldNotLoadSow'),
            onRetry: _load,
          ),
        _DetailLoad.ready => _DetailBody(
            sow: _sow!,
            onFarrowingAttempt: _refreshAfterFarrowingAttempt,
          ),
      },
    );
  }
}

class _MessageBox extends StatelessWidget {
  const _MessageBox({required this.message, this.onRetry});

  final String message;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(message, textAlign: TextAlign.center, style: const TextStyle(color: AppColors.neutral600)),
            if (onRetry != null) ...[
              const SizedBox(height: 12),
              OutlinedButton(onPressed: onRetry, child: Text(context.t('tryAgain'))),
            ],
          ],
        ),
      ),
    );
  }
}

class _DetailBody extends StatelessWidget {
  const _DetailBody({required this.sow, required this.onFarrowingAttempt});

  final Sow sow;
  final Future<void> Function() onFarrowingAttempt;

  @override
  Widget build(BuildContext context) {
    final home = context.watch<MyHomeController>();
    final myCaretaker = context.watch<MyCaretakerController>().record;
    final tasks = context.watch<MyTaskController>().tasks.where((t) => t.sowId == sow.id).toList();

    final isMine = sow.assignmentStatus == Sow.assignmentMine;
    Breeding? breeding;
    if (isMine) {
      for (final b in home.breedings) {
        if (b.sowId == sow.id && !b.completed) {
          breeding = b;
          break;
        }
      }
    }
    final latestAssessment = breeding != null ? home.latestAssessment(breeding.id) : null;
    final canRecordFarrowing = myCaretaker?.canRecordFarrowing ?? false;

    return RefreshIndicator(
      onRefresh: onFarrowingAttempt,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          _BasicInfoCard(sow: sow),
          const SizedBox(height: 16),
          _GestationCard(breeding: breeding, home: home, isMine: isMine),
          const SizedBox(height: 16),
          _ConditionCard(latestAssessment: latestAssessment, isMine: isMine, hasBreeding: breeding != null),
          if (isMine && breeding != null) ...[
            const SizedBox(height: 16),
            _AssessActionCard(breeding: breeding, sow: sow),
          ],
          const SizedBox(height: 16),
          _TasksCard(tasks: tasks),
          const SizedBox(height: 16),
          _FarrowingCard(
            isMine: isMine,
            breeding: breeding,
            canRecordFarrowing: canRecordFarrowing,
            onFarrowingAttempt: onFarrowingAttempt,
          ),
        ],
      ),
    );
  }
}

class _SectionCard extends StatelessWidget {
  const _SectionCard({required this.title, required this.child});

  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: AppColors.neutral700),
          ),
          const SizedBox(height: 12),
          child,
        ],
      ),
    );
  }
}

class _BasicInfoCard extends StatelessWidget {
  const _BasicInfoCard({required this.sow});

  final Sow sow;

  ({String text, Color fg, Color bg}) _chip(BuildContext context) {
    switch (sow.assignmentStatus) {
      case Sow.assignmentMine:
        return (text: context.t('assignedToYouChip'), fg: AppColors.emerald700, bg: AppColors.emerald50);
      case Sow.assignmentOther:
        return (
          text: context.t('assignedToOtherChip', {'name': sow.assignedToName ?? ''}),
          fg: AppColors.blue700,
          bg: AppColors.blue50,
        );
      default:
        return (text: context.t('notAssignedChip'), fg: AppColors.neutral600, bg: AppColors.neutral100);
    }
  }

  @override
  Widget build(BuildContext context) {
    final chip = _chip(context);
    return _SectionCard(
      title: context.t('basicInformationTitle'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _InfoRow(label: context.t('sowTagLabel'), value: sow.tagId),
          if (sow.breed.isNotEmpty) _InfoRow(label: context.t('breedLabel'), value: sow.breed),
          if (sow.weight.isNotEmpty) _InfoRow(label: context.t('weightLabel'), value: sow.weight),
          _InfoRow(label: context.t('statusLabel'), value: sow.status),
          const SizedBox(height: 8),
          Pill(text: chip.text, foreground: chip.fg, background: chip.bg),
        ],
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Row(
        children: [
          SizedBox(
            width: 90,
            child: Text(label, style: const TextStyle(fontSize: 13, color: AppColors.neutral500)),
          ),
          Expanded(
            child: Text(
              value,
              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.neutral900),
            ),
          ),
        ],
      ),
    );
  }
}

class _GestationCard extends StatelessWidget {
  const _GestationCard({required this.breeding, required this.home, required this.isMine});

  final Breeding? breeding;
  final MyHomeController home;
  final bool isMine;

  @override
  Widget build(BuildContext context) {
    if (breeding == null) {
      return _SectionCard(
        title: context.t('gestationTitle'),
        child: Text(
          isMine ? context.t('noActiveGestationMessage') : context.t('gestationInfoNotAvailableMessage'),
          style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
        ),
      );
    }
    final b = breeding!;
    final day = home.gestationDay(b);
    final remaining = home.daysRemaining(b);
    final progress = home.progressPercent(b);
    return _SectionCard(
      title: context.t('gestationTitle'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _InfoRow(label: context.t('dayLabel'), value: '$day / ${b.gestationDays}'),
          _InfoRow(label: context.t('expectedFarrowingLabel'), value: formatDate(b.expectedFarrowingDate)),
          _InfoRow(label: context.t('daysLeftLabel'), value: '$remaining'),
          const SizedBox(height: 6),
          ClipRRect(
            borderRadius: BorderRadius.circular(999),
            child: LinearProgressIndicator(
              value: progress / 100,
              minHeight: 8,
              backgroundColor: AppColors.neutral200,
              valueColor: const AlwaysStoppedAnimation<Color>(AppColors.emerald600),
            ),
          ),
        ],
      ),
    );
  }
}

class _ConditionCard extends StatelessWidget {
  const _ConditionCard({required this.latestAssessment, required this.isMine, required this.hasBreeding});

  final HealthAssessment? latestAssessment;
  final bool isMine;
  final bool hasBreeding;

  @override
  Widget build(BuildContext context) {
    if (!isMine || !hasBreeding) {
      return _SectionCard(
        title: context.t('conditionTitle'),
        child: Text(
          context.t('conditionInfoNotAvailableMessage'),
          style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
        ),
      );
    }
    final a = latestAssessment;
    if (a == null) {
      return _SectionCard(
        title: context.t('conditionTitle'),
        child: Text(context.t('notAssessedYetMessage'), style: const TextStyle(fontSize: 13, color: AppColors.neutral500)),
      );
    }
    final style = riskStyle(a.riskLevel);
    return _SectionCard(
      title: context.t('conditionTitle'),
      child: Row(
        children: [
          Icon(style.icon, size: 18, color: style.text),
          const SizedBox(width: 8),
          Text(
            context.t(style.labelKey),
            style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: style.text),
          ),
          const Spacer(),
          Text(formatDate(a.assessmentDate), style: const TextStyle(fontSize: 12, color: AppColors.neutral400)),
        ],
      ),
    );
  }
}

class _AssessActionCard extends StatelessWidget {
  const _AssessActionCard({required this.breeding, required this.sow});

  final Breeding breeding;
  final Sow sow;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      child: OutlinedButton.icon(
        onPressed: () => openCaretakerHealthAssessmentSheet(
          context,
          breeding: breeding,
          onViewHistory: () => openCaretakerAssessmentHistorySheet(
            context,
            breedingId: breeding.id,
            sowNumber: breeding.sowNumber,
          ),
        ),
        icon: const Icon(Icons.health_and_safety_rounded, size: 18),
        label: Text(context.t('healthAssessmentAction')),
      ),
    );
  }
}

class _TasksCard extends StatelessWidget {
  const _TasksCard({required this.tasks});

  final List<Task> tasks;

  @override
  Widget build(BuildContext context) {
    return _SectionCard(
      title: context.t('relatedTasksTitle'),
      child: tasks.isEmpty
          ? Text(context.t('noRelatedTasksMessage'), style: const TextStyle(fontSize: 13, color: AppColors.neutral500))
          : Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                for (final task in tasks)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Row(
                      children: [
                        Icon(
                          task.completed ? Icons.check_circle_rounded : Icons.circle_outlined,
                          size: 16,
                          color: task.completed ? AppColors.emerald500 : AppColors.neutral300,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            task.title,
                            style: TextStyle(
                              fontSize: 13,
                              color: task.completed ? AppColors.neutral400 : AppColors.neutral800,
                              decoration: task.completed ? TextDecoration.lineThrough : null,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
              ],
            ),
    );
  }
}

class _FarrowingCard extends StatelessWidget {
  const _FarrowingCard({
    required this.isMine,
    required this.breeding,
    required this.canRecordFarrowing,
    required this.onFarrowingAttempt,
  });

  final bool isMine;
  final Breeding? breeding;
  final bool canRecordFarrowing;
  final Future<void> Function() onFarrowingAttempt;

  @override
  Widget build(BuildContext context) {
    // CASE 3/4 — unassigned or another caretaker's sow: no actionable
    // control, no breeding data to farrow even if there were one.
    if (!isMine || breeding == null) {
      return _SectionCard(
        title: context.t('farrowingTitle'),
        child: Text(
          context.t('farrowingNotApplicableMessage'),
          style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
        ),
      );
    }

    // CASE 2 — assigned, but the Owner has not granted Farrowing permission.
    // The backend remains the only authoritative check at submit time
    // regardless; this is presentation only.
    if (!canRecordFarrowing) {
      return _SectionCard(
        title: context.t('farrowingTitle'),
        child: Container(
          width: double.infinity,
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: AppColors.amber50, borderRadius: BorderRadius.circular(12)),
          child: Row(
            children: [
              const Icon(Icons.lock_rounded, size: 18, color: AppColors.amber700),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  context.t('ownerPermissionRequiredMessage'),
                  style: const TextStyle(fontSize: 13, color: AppColors.amber900, fontWeight: FontWeight.w600),
                ),
              ),
            ],
          ),
        ),
      );
    }

    // CASE 1 — assigned AND permitted.
    return _SectionCard(
      title: context.t('farrowingTitle'),
      child: SizedBox(
        width: double.infinity,
        child: TextButton(
          style: TextButton.styleFrom(
            backgroundColor: AppColors.blue50,
            foregroundColor: AppColors.blue700,
            padding: const EdgeInsets.symmetric(vertical: 10),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
            textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
          ),
          onPressed: () async {
            await openCaretakerFarrowingResultSheet(context, breeding!);
            await onFarrowingAttempt();
          },
          child: Text(context.t('farrowed')),
        ),
      ),
    );
  }
}
