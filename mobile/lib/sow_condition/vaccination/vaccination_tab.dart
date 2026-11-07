import 'package:flutter/material.dart';

import '../../shared/widgets/rise_in.dart';

import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/gestation.dart';
import '../../core/vaccination_recommendations.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';
import '../../caretakers/sheets/create_task_for_caretaker_sheet.dart';
import '../../models/breeding.dart';
import '../../models/caretaker.dart';
import '../../models/sow.dart';
import '../../models/vaccination_record.dart';
import '../../models/notification.dart' show HealthVaccinationLaunch;
import '../../shared/widgets/confirm_dialog.dart';
import '../../shared/widgets/snack.dart';
import '../../state/caretaker_controller.dart';
import '../../home/widgets/litter_end_sheet.dart';
import '../../state/auth_controller.dart';
import '../../state/breeding_controller.dart';
import '../../state/my_home_controller.dart';
import '../../state/my_caretaker_controller.dart';
import '../../state/task_controller.dart';
import '../../core/care_summary.dart';
import '../../state/vaccination_controller.dart';
import 'add_edit_vax_record_sheet.dart';
import 'recommended_schedule_sheet.dart';
import 'vax_record_card.dart';
import 'vax_timeline.dart';
import 'vax_sow_picker.dart';
import 'record_done_sheet.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/highlight_frame.dart';
import '../../core/owner_work.dart' show planWritable;
import '../../shared/widgets/task_banner.dart';
import 'litter_ended_line.dart';
import 'vax_not_needed_fold.dart';
import '../../core/not_needed.dart' show pigletsSoldFor;
import '../../shared/widgets/view_all_sows_button.dart';
import '../../core/litter_care.dart'
    show flushingKey, flushingNotNeeded, litterWeaningDate;

/// "Vaccination, Medication, & Practice" tab on the Owner's Sow Condition
/// screen — Mobile port of Web's `VaccinationTab`, using the same backend
/// records, timeline slots, recommendations, and record actions. [sows] and
/// [breedings] come from the screen's own HealthAssessmentController load.
///
/// Same information architecture as Web: sow picker + Sows/Piglets toggle,
/// Recommended Health Schedule banner, Gestation History cycle pills, a
/// Gestation Summary (or Litter Info) panel, and the timeline. A sow with no
/// breeding cycle gets a flat scheduled-date list instead of a timeline.
class VaccinationTab extends StatefulWidget {
  const VaccinationTab({
    super.key,
    required this.sows,
    required this.breedings,
    this.initialSowId,
    this.highlightRecordId,
    this.onWeaned,
    this.focused = false,
  });

  /// Just this sow (opened from her Sows in Gestation card): no group tabs,
  /// no Select Sow — her name, "Back to Sows in Gestation" and "View all
  /// sows". The section that matters opens first. Same as Web.
  final bool focused;

  final List<Sow> sows;
  final List<Breeding> breedings;

  /// Her litter's weaning recorded here (the breedings changed on the
  /// server — the screen reloads them).
  final Future<void> Function()? onWeaned;

  /// Opens on this sow (e.g. from Sow Details' care card) when she's listed.
  final String? initialSowId;

  /// This plan, outlined and scrolled into view (opened from Tasks).
  final String? highlightRecordId;

  @override
  State<VaccinationTab> createState() => _VaccinationTabState();
}

/// The sow you were on in Vaccination & Care, for this app session (same as
/// Web's per-tab memory).
String? _lastVaxSowId;

/// Her last litter still nursing (even if she's been bred again) — until
/// weaning, or until its Weaning is marked done. Same as Web.
Breeding? openLitterOf(
  String sowId,
  List<Breeding> breedings,
  List<VaccinationRecord> records,
  String today,
) {
  return litterCareOf([
    for (final b in breedings)
      if (b.sowId == sowId) b,
  ], today);
}

/// Forgets the remembered sow (tests start fresh).
@visibleForTesting
void resetVaxSowMemory() => _lastVaxSowId = null;

class _VaccinationTabState extends State<VaccinationTab> {
  String _selectedSowId = '';

  /// Just her (from her Sows in Gestation card) until "View all sows".
  late bool _focused = widget.focused;

  /// A sow picked by hand (or asked for) is never replaced by the top one.
  bool _pickedByHand = false;

  /// `'current'` or a completed breeding's id.
  String _cycleId = 'current';
  bool _applying = false;
  // The section filter's pick, remembered only for the sow / cycle / stage it
  // was made on — anything else opens on the section that matters now.
  ({String ctx, String key})? _pickedSection;

  List<Sow> get _activeSows {
    final list = [
      for (final s in widget.sows)
        if (!s.archived) s,
    ];
    list.sort((a, b) => a.tagId.compareTo(b.tagId));
    return list;
  }

  /// Each sow's lifecycle (same rules as Web and the server, which enforces
  /// them): In Gestation — plan & complete that cycle's sow records (no
  /// piglets); Lactating — farrowed ≤ 37 days ago, not rebred: after-farrowing
  /// sow records + piglet records; Not in Gestation — view-only.
  Map<String, ({SowLifecycle status, Breeding? breeding})> _lifecycles(
    String today,
  ) => {
    for (final s in _activeSows)
      s.id: sowLifecycleOf([
        for (final b in widget.breedings)
          if (b.sowId == s.id) b,
      ], today),
  };

  @override
  void initState() {
    super.initState();
    _selectedSowId = _initialSowId();
    // Asked for, or the one you were on earlier: never replaced by the top one.
    _pickedByHand =
        widget.initialSowId != null ||
        (_lastVaxSowId != null && _selectedSowId == _lastVaxSowId);
    _resetForSow();
    // Same as Web: records are re-fetched every time the tab opens (a
    // Caretaker may have completed some since), silently when a cached list
    // can stay on screen meanwhile.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final vax = context.read<VaccinationController>();
      vax.load(silent: vax.initialised);
      // A caretaker: pick up the Owner's Care Planning switch.
      if (context.read<AuthController?>()?.isCaretaker ?? false) {
        context.read<MyCaretakerController?>()?.refreshSilently();
      }
    });
  }

  @override
  void didUpdateWidget(VaccinationTab oldWidget) {
    super.didUpdateWidget(oldWidget);
    // After a farm switch (or the selected sow being archived) the old pick
    // may no longer exist — fall back to a fresh default.
    if (!_activeSows.any((s) => s.id == _selectedSowId)) {
      _selectedSowId = _initialSowId();
      _resetForSow();
    } else if (!identical(widget.breedings, oldWidget.breedings)) {
      // Breedings reloaded (e.g. a farrowing was just recorded) — re-pick the
      // view and cycle like Web's effect on [selectedSowId, breedings], so a
      // just-completed "current" cycle doesn't leave an empty view behind.
      _resetForSow();
    }
  }

  /// Prefers a sow with an active (not completed) cycle, so the tab doesn't
  /// open on a read-only history cycle — same as Web.
  String _initialSowId() {
    final wanted = widget.initialSowId;
    if (wanted != null && _activeSows.any((s) => s.id == wanted)) return wanted;
    final last = _lastVaxSowId;
    if (last != null && _activeSows.any((s) => s.id == last)) return last;
    final activeIds = {
      for (final b in widget.breedings)
        if (!b.completed) b.sowId,
    };
    final sows = _activeSows;
    for (final s in sows) {
      if (activeIds.contains(s.id)) return s.id;
    }
    return sows.isEmpty ? '' : sows.first.id;
  }

  List<Breeding> get _sowBreedings {
    final list = [
      for (final b in widget.breedings)
        if (b.sowId == _selectedSowId) b,
    ];
    list.sort((a, b) => a.breedingDate.compareTo(b.breedingDate));
    return list;
  }

  /// Sows view, on the active cycle if there is one, else the most recent.
  /// Tapping her last litter's cycle card: open on the section with its
  /// open care (e.g. Piglets).
  String? _jumpSection;

  void _resetForSow() {
    _jumpSection = null;
    final sb = _sowBreedings;
    final hasCurrent = sb.any((b) => !b.completed);
    _cycleId = hasCurrent ? 'current' : (sb.isEmpty ? 'current' : sb.last.id);
  }

  // ---- actions ----

  Future<void> _run(
    Future<void> Function() action,
    String successKey,
    String failureKey, {
    String? doneRecordId,
    String? successText,
  }) async {
    try {
      await action();
      if (mounted) showSnack(context, successText ?? context.tRead(successKey));
      // Ticked off: the plan outlined with "✓ Done".
      if (mounted && doneRecordId != null) {
        JustDone.mark([
          JustDone.record(doneRecordId),
        ], context.tRead('flashDone'));
      }
    } catch (error) {
      if (!mounted) return;
      final message = describeError(error);
      showSnack(
        context,
        message.isEmpty ? context.tRead(failureKey) : message,
        isError: true,
      );
    }
  }

  /// "Piglets sold" on her weaned litter (or Undo): their plans left are
  /// not needed / back. Same as Web.
  Future<void> _setPigletsSold(Breeding litter, bool sold) async {
    final api = context.read<BreedingController>().breedingApi;
    final vax = context.read<VaccinationController>();
    await _run(
      () async {
        await api.setPigletsSold(litter.id, sold);
        await vax.load(silent: true);
      },
      sold ? 'litterPigletsSoldToast' : 'litterPigletsSoldUndone',
      'couldNotUpdateRecordGeneric',
    );
  }

  void _complete(VaccinationRecord r) {
    // Weaning: a farm event — the same litter window as her After Farrowing
    // card (Weaned picked), so how many is asked here too. Same as Web.
    if (isWeaningPlan(type: r.type, timingKey: r.timingKey, name: r.name)) {
      _recordWeaning(r);
      return;
    }
    _run(
      () => context.read<VaccinationController>().complete(r),
      'recordMarkedDone',
      'couldNotUpdateRecordGeneric',
      doneRecordId: r.id,
    );
  }

  /// Her Weaning's Mark done: her litter window (Weaned picked). The server
  /// marks her Weaning done (or not needed) and ends her litter — the same as
  /// from her card — so her plans and breedings reload.
  Future<void> _recordWeaning(VaccinationRecord r) async {
    final litter = widget.breedings
        .where((b) => b.id == r.breedingId)
        .firstOrNull;
    if (litter == null || litter.farrowingDate == null) return;
    final sowTag =
        widget.sows.where((s) => s.id == litter.sowId).firstOrNull?.tagId ??
        litter.sowNumber;
    final picked = await openLitterEndSheet(
      context,
      breeding: litter,
      sowTag: sowTag,
      startWeaned: true,
    );
    if (picked == null || !mounted) return;
    final message =
        '${context.tRead('litterSavedFor', {'sow': sowTag})} '
        '${context.tRead('litterHeatLine')}';
    final caretaker = context.read<AuthController?>()?.isCaretaker ?? false;
    final mine = context.read<MyHomeController?>();
    final breedings = context.read<BreedingController?>();
    final vax = context.read<VaccinationController>();
    await _run(
      () async {
        if (caretaker && mine != null) {
          await mine.recordWeaning(
            litter.id,
            weanedOn: picked.weanedOn,
            reason: picked.reason,
            weanedCount: picked.weanedCount,
            why: picked.why,
            note: picked.note,
            backPen: picked.backPen,
          );
        } else if (breedings != null) {
          await breedings.recordWeaning(
            litter.id,
            picked.weanedOn,
            reason: picked.reason,
            weanedCount: picked.weanedCount,
            why: picked.why,
            note: picked.note,
            backPen: picked.backPen,
          );
        }
        await vax.load(silent: true);
        await widget.onWeaned?.call();
      },
      'litterEndRecorded',
      'couldNotRecordWeaning',
      doneRecordId: r.id,
      successText: message,
    );
  }

  /// "Record as done" on an ended cycle: asks the day it was done.
  Future<void> _recordDone(VaccinationRecord r) async {
    final picked = await showRecordDoneSheet(context, r);
    if (picked == null || !mounted) return;
    await _run(
      () => context.read<VaccinationController>().recordDone(r, picked),
      'recordMarkedDone',
      'couldNotUpdateRecordGeneric',
      doneRecordId: r.id,
    );
  }

  void _undo(VaccinationRecord r) => _run(
    () => context.read<VaccinationController>().undo(r),
    'recordUndone',
    'couldNotUpdateRecordGeneric',
  );

  /// "Assign to caretaker": Create Task for this plan, for its sow's
  /// caretaker (the sow must have one).
  /// "Unassign": removes the caretaker's task for this plan (they're
  /// notified); the plan stays and can be assigned again. Asks first.
  Future<void> _unassign(VaccinationRecord r) async {
    final task = r.task;
    if (task == null || task.completed) return;
    final name = task.assigneeName ?? context.tRead('caretakerRoleWord');
    final ok = await showConfirmDialog(
      context,
      icon: Lucide.userMinus,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: context.tRead('vaxUnassignConfirmTitle', {'name': name}),
      message: context.tRead('vaxUnassignConfirmMessage', {
        'name': name,
        'plan': r.name,
        'date': context.fmtDate(task.dueDate),
      }),
      confirmLabel: context.tRead('vaxUnassign'),
      confirmColor: AppColors.red600,
    );
    if (!ok || !mounted) return;
    try {
      await context.read<TaskController>().deleteTask(task.id);
      if (!mounted) return;
      await context.read<VaccinationController>().load(silent: true);
      if (!mounted) return;
      showSnack(context, context.tRead('vaxUnassignedToast', {'name': name}));
    } catch (error) {
      if (!mounted) return;
      final message = describeError(error);
      showSnack(
        context,
        message.isEmpty ? context.tRead('vaxUnassignError') : message,
        isError: true,
      );
    }
  }

  /// "Give to caretaker": any active caretaker (no sow assignment), picked
  /// in the same sheet as the task. Same as Web.
  Future<void> _assign(VaccinationRecord r) async {
    final caretakers = context.read<CaretakerController>();
    if (!caretakers.initialised) await caretakers.load();
    if (!mounted) return;
    final active = [
      for (final c in caretakers.caretakers)
        if (c.status == CaretakerStatus.active) c,
    ];
    if (active.isEmpty) {
      showSnack(
        context,
        context.tRead('vaxTaskSowHasNoCaretaker'),
        isError: true,
      );
      return;
    }
    // One sheet: who (picked there) and the task for this plan.
    await openGiveCareSheet(context, caretakers: active, plan: r);
    // Show "Assigned to …" on the plan.
    if (mounted) await context.read<VaccinationController>().load();
  }

  Future<void> _delete(VaccinationRecord r) async {
    // A plan with a caretaker task: the task goes too — say so first.
    final task = r.task;
    final ok = await showConfirmDialog(
      context,
      icon: Lucide.trash2,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: context.tRead('deleteRecordConfirmTitle'),
      message: task == null
          ? context.tRead('deleteRecordConfirmMessage')
          : '${context.tRead('deleteRecordConfirmMessage')}\n\n${context.tRead('vaxDeleteWithTaskMessage', {'name': task.assigneeName ?? context.tRead('caretakerRoleWord')})}',
      confirmLabel: context.tRead('delete'),
      confirmColor: AppColors.red600,
    );
    if (!ok || !mounted) return;
    await _run(
      () => context.read<VaccinationController>().delete(r.id),
      'recordDeleted',
      'couldNotDeleteRecordGeneric',
    );
  }

  @override
  Widget build(BuildContext context) =>
      // The plan to outline (opened from Tasks), for the section lists.
      VaxHighlight(
        recordId: widget.highlightRecordId,
        child: Builder(builder: _buildTab),
      );

  Widget _buildTab(BuildContext context) {
    final vax = context.watch<VaccinationController>();
    // The Owner, or a caretaker with Care Planning: may plan. Otherwise a
    // caretaker marks care done and records care they gave.
    final canPlan = viewerCanPlanCare(context);

    // A reset (account or farm change) leaves the controller idle while this
    // tab stays mounted — reload on our own rather than showing stale data.
    if (vax.status == VaxLoadStatus.idle) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && vax.status == VaxLoadStatus.idle) vax.load();
      });
    }

    if (!vax.initialised) {
      if (vax.status == VaxLoadStatus.error) {
        return _StatusBox(
          message: vax.error ?? context.t('couldNotLoadVaxRecords'),
          onRetry: vax.load,
        );
      }
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 48),
        child: Column(
          children: [
            const CircularProgressIndicator(),
            const SizedBox(height: 12),
            Text(
              context.t('loadingVaxRecords'),
              style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
            ),
          ],
        ),
      );
    }

    final activeSows = _activeSows;
    if (activeSows.isEmpty) {
      return _EmptyCard(
        icon: Lucide.syringe,
        title: context.t('noSowRecordsVaxTitle'),
        message: context.t('noSowRecordsVaxMessage'),
      );
    }

    final today = todayString();
    final records = vax.records;
    // Opens on the sow that needs you soonest, once her care records are in
    // (same as Web).
    if (!_pickedByHand && vax.initialised) {
      _pickedByHand = true;
      final top = _SowPickerCard.optionsFor(
        sows: activeSows,
        lifecycles: _lifecycles(today),
        records: records,
        allBreedings: widget.breedings,
        today: today,
      ).firstOrNull;
      if (top != null && top.id != _selectedSowId) {
        _selectedSowId = top.id;
        _resetForSow();
      }
      _lastVaxSowId = _selectedSowId;
    }
    final sowBreedings = _sowBreedings;
    Breeding? currentBreeding;
    for (final b in sowBreedings) {
      if (!b.completed) {
        currentBreeding = b;
        break;
      }
    }
    // Cycle numbers follow the same rule as Sow Details (when each cycle
    // was entered); past cycles are listed by that number, newest first.
    final chronological = [...sowBreedings]..sort(Breeding.compareChronology);
    final cycleNumbers = {
      for (var i = 0; i < chronological.length; i++) chronological[i].id: i + 1,
    };
    final completedDesc =
        [
          for (final b in sowBreedings)
            if (b.completed && (b.farrowingDate ?? '').isNotEmpty) b,
        ]..sort(
          (a, b) =>
              (cycleNumbers[b.id] ?? 0).compareTo(cycleNumbers[a.id] ?? 0),
        );
    final lifecycles = _lifecycles(today);
    final lifecycle =
        lifecycles[_selectedSowId] ??
        (status: SowLifecycle.none, breeding: null);
    final status = lifecycle.status;
    final hasAnyCycle = sowBreedings.isNotEmpty;

    Breeding? viewingBreeding = currentBreeding;
    if (_cycleId != 'current') {
      for (final b in sowBreedings) {
        if (b.id == _cycleId) viewingBreeding = b;
      }
    }
    final isHistory =
        _cycleId != 'current' || (viewingBreeding?.completed ?? false);
    final String? anchor = viewingBreeding == null
        ? null
        : viewingBreeding.completed &&
              (viewingBreeding.farrowingDate ?? '').isNotEmpty
        ? viewingBreeding.farrowingDate
        : viewingBreeding.expectedFarrowingDate;

    Sow? selectedSow;
    for (final s in activeSows) {
      if (s.id == _selectedSowId) selectedSow = s;
    }

    final sowRecords = !hasAnyCycle
        ? [
            for (final r in records)
              if (r.sowId == _selectedSowId &&
                  r.type == VaccinationRecord.typeSow &&
                  r.breedingId == null)
                r,
          ]
        : viewingBreeding == null
        ? <VaccinationRecord>[]
        : [
            for (final r in records)
              if (r.breedingId == viewingBreeding.id &&
                  r.type == VaccinationRecord.typeSow)
                r,
          ];
    // The viewed cycle's litter (planned during gestation, or the farrowed one).
    final pigletRecords = viewingBreeding == null
        ? <VaccinationRecord>[]
        : [
            for (final r in records)
              if (r.breedingId == viewingBreeding.id &&
                  r.type == VaccinationRecord.typePiglet)
                r,
          ];

    // The ONE cycle whose records may change right now (null = view-only).
    final writableId = status == SowLifecycle.none
        ? null
        : lifecycle.breeding?.id;
    final sowWritable = writableId != null && viewingBreeding?.id == writableId;
    // Her last litter, still nursing after she was bred again: its care
    // (hers and the piglets') stays open until weaning — or until its
    // Weaning is marked done (same rule as the server and Web).
    final litter = litterCareOf(sowBreedings, today);
    final litterOpen = litter != null && status != SowLifecycle.lactating;
    final viewingLitter = litterOpen && viewingBreeding?.id == litter.id;
    // One weaning date everywhere: her Weaning task's, else farrowing + 37.
    final litterWeaning = litter == null
        ? null
        : litterWeaningDate(litter, records);
    // Flushing (feeding up before breeding) once she's bred again: not needed.
    bool notNeededOf(VaccinationRecord r) =>
        flushingNotNeeded(r, widget.breedings);
    // The litter's care still to do, on her current cycle: soonest first.
    final litterToDo = !litterOpen
        ? <VaccinationRecord>[]
        : ([
            for (final r in records)
              if (r.breedingId == litter.id &&
                  !r.completed &&
                  (r.scheduledDate ?? '').isNotEmpty &&
                  planWritable(r, widget.breedings, today, records))
                r,
          ]..sort((a, b) => a.scheduledDate!.compareTo(b.scheduledDate!)));
    // A past cycle that has ended: its open plans are history ("Not done ·
    // cycle ended"), with "Record as done".
    final cycleEnded = (viewingBreeding?.completed ?? false) && !sowWritable;
    // A current breeding that isn't a confirmed pregnancy (yet) has nothing
    // to plan.
    final awaitingConfirmation =
        viewingBreeding != null &&
        !viewingBreeding.completed &&
        !viewingBreeding.isConfirmed;
    final lactationEnds = status == SowLifecycle.lactating
        ? vaxAddDays(lifecycle.breeding!.farrowingDate!, plannedWeaningDays)
        : null;

    // Which layout the page shows: the sow's current stage, or view-only
    // (same as Web).
    final layout = !sowWritable
        ? _Layout.history
        : status == SowLifecycle.gestation
        ? _Layout.gestation
        : _Layout.lactating;
    // In Gestation, Farrowing Day / After Farrowing / piglet plans wait for
    // the actual farrowing day for their dates (and can't be done before it).
    bool awaitsFarrowing(String type, String? timingKey) =>
        layout == _Layout.gestation && isDatedAtFarrowingKey(type, timingKey);

    // ── The three sections, the same for every stage (same as Web) ──
    // Recommended suggestions are per section; only those that can still be
    // planned (or, in gestation, that wait for the farrowing day) are offered.
    // Windows are measured on the FULL column lists.
    final cycleFarrowed =
        (viewingBreeding?.completed ?? false) &&
        (viewingBreeding?.farrowingDate ?? '').isNotEmpty;
    Set<String> keysOf(List<TimelineCol> cols) => {for (final c in cols) c.key};
    List<VaccinationRecord> inCols(
      List<VaccinationRecord> list,
      List<TimelineCol> cols,
    ) {
      final keys = keysOf(cols);
      return [
        for (final r in list)
          if (r.timingKey != null && keys.contains(r.timingKey)) r,
      ];
    }

    String countsOf(List<VaccinationRecord> list) {
      final done = list.where((r) => r.completed).length;
      final nn = list.where((r) => r.isNotNeeded).length;
      return nn > 0
          ? context.t('vaxSectionCountsNotNeeded', {
              'planned': list.length - done - nn,
              'done': done,
              'nn': nn,
            })
          : context.t('vaxSectionCounts', {
              'planned': list.length - done,
              'done': done,
            });
    }

    // Still to do: not done, and still needed.
    int openOf(List<VaccinationRecord> list) =>
        list.where((r) => !r.completed && !r.isNotNeeded).length;

    // A section's suggestions: those that can still be planned (pending),
    // and those whose timing has passed — kept, but only to record as done.
    ({List<RecommendedVaxItem> pending, List<RecommendedVaxItem> passed})
    recommendationsIn(
      List<RecommendedVaxItem> schedule,
      List<VaccinationRecord> list,
      List<TimelineCol> cols,
      String type,
    ) {
      final keys = keysOf(cols);
      final full = type == VaccinationRecord.typePiglet ? pigletCols : sowCols;
      bool plannable(String key) =>
          awaitsFarrowing(type, key) ||
          (anchor != null && planDateOf(full, key, anchor, today) != null);
      final all = [
        for (final item in pendingRecommendations(schedule, list))
          if (keys.contains(item.timingKey)) item,
      ];
      return (
        pending: [
          for (final i in all)
            if (plannable(i.timingKey)) i,
        ],
        passed: [
          for (final i in all)
            if (!plannable(i.timingKey)) i,
        ],
      );
    }

    const noRecommendations = (
      pending: <RecommendedVaxItem>[],
      passed: <RecommendedVaxItem>[],
    );
    final beforeRecs = layout == _Layout.gestation
        ? recommendationsIn(
            recommendedSowSchedule,
            sowRecords,
            sowGestationCols,
            VaccinationRecord.typeSow,
          )
        : noRecommendations;
    final afterRecs = layout != _Layout.history
        ? recommendationsIn(
            recommendedSowSchedule,
            sowRecords,
            sowAfterCols,
            VaccinationRecord.typeSow,
          )
        : noRecommendations;
    final pigletRecs = layout != _Layout.history || viewingLitter
        ? recommendationsIn(
            recommendedPigletSchedule,
            pigletRecords,
            pigletCols,
            VaccinationRecord.typePiglet,
          )
        : noRecommendations;

    // Care that isn't on the schedule goes to the section its date falls in.
    List<VaccinationRecord> othersIn(
      List<VaccinationRecord> list,
      CareGroup group,
    ) =>
        [
          for (final r in list)
            if (r.timingKey == null && careGroupOf(r, viewingBreeding) == group)
              r,
        ]..sort(
          (a, b) => (a.scheduledDate ?? a.completedDate ?? '').compareTo(
            b.scheduledDate ?? b.completedDate ?? '',
          ),
        );
    // Care given (not on the schedule) is dated within her current stage:
    // from her breeding date in gestation, from the farrowing date after.
    final givenMinDate = layout == _Layout.gestation
        ? viewingBreeding?.breedingDate
        : layout == _Layout.lactating
        ? viewingBreeding?.farrowingDate
        : null;
    bool canRecordGivenIn(_SectionData sec) =>
        sec.editable &&
        layout != _Layout.history &&
        !(layout == _Layout.gestation && sec.key != 'before');
    // Still pregnant: After Farrowing / Piglets have their own Other care too
    // — shown with a note instead of the button, so it doesn't look missing.
    bool otherCareWaits(_SectionData sec) =>
        layout == _Layout.gestation && sec.key != 'before';
    final beforeOthers = othersIn(sowRecords, CareGroup.before);
    final afterOthers = othersIn(sowRecords, CareGroup.after);
    final pigletOthers = othersIn(pigletRecords, CareGroup.piglets);
    final beforeRecords = [
      ...inCols(sowRecords, sowGestationCols),
      ...beforeOthers,
    ];
    final afterRecords = [...inCols(sowRecords, sowAfterCols), ...afterOthers];
    final sections = <_SectionData>[
      (
        key: 'before',
        title: context.t('beforeFarrowingPhase'),
        type: VaccinationRecord.typeSow,
        cols: sowGestationCols,
        records: sowRecords,
        others: beforeOthers,
        editable: layout == _Layout.gestation,
        awaiting: false,
        awaitingKeys: layout == _Layout.gestation
            ? const ['farrowing']
            : const <String>[],
        farrowedCycle: cycleFarrowed,
        state: layout == _Layout.gestation
            ? _SectionState.now
            : layout == _Layout.lactating
            ? _SectionState.done
            : _SectionState.viewOnly,
        openCount: openOf(beforeRecords),
        summary: cycleFarrowed
            ? context.t('vaxDoneMissedSummary', {
                'done': beforeRecords.where((r) => r.completed).length,
                'open': openOf(beforeRecords),
              })
            : countsOf(beforeRecords),
        pending: beforeRecs.pending,
        passed: beforeRecs.passed,
      ),
      (
        key: 'after',
        title: context.t('afterFarrowingPhase'),
        type: VaccinationRecord.typeSow,
        cols: sowAfterCols,
        records: sowRecords,
        others: afterOthers,
        editable: layout != _Layout.history || viewingLitter,
        awaiting: layout == _Layout.gestation,
        awaitingKeys: const <String>[],
        farrowedCycle: false,
        state: layout == _Layout.gestation
            ? _SectionState.waiting
            : layout == _Layout.lactating || viewingLitter
            ? _SectionState.now
            : _SectionState.viewOnly,
        openCount: openOf(afterRecords),
        summary: countsOf(afterRecords),
        pending: afterRecs.pending,
        passed: afterRecs.passed,
      ),
      (
        key: 'piglets',
        title: context.t('vaxPigletViewLabel'),
        type: VaccinationRecord.typePiglet,
        cols: pigletCols,
        records: pigletRecords,
        others: pigletOthers,
        editable: layout != _Layout.history || viewingLitter,
        awaiting: layout == _Layout.gestation,
        awaitingKeys: const <String>[],
        farrowedCycle: false,
        state: layout == _Layout.gestation
            ? _SectionState.waiting
            : layout == _Layout.lactating || viewingLitter
            ? _SectionState.now
            : _SectionState.viewOnly,
        openCount: openOf(pigletRecords),
        summary: countsOf(pigletRecords),
        pending: pigletRecs.pending,
        passed: pigletRecs.passed,
      ),
    ];
    // A past cycle shows Before Farrowing plus whichever other section has
    // records (nothing to show for an empty one).
    // How many records a section holds (its schedule + Other care).
    int recordCountIn(_SectionData s) =>
        s.others.length + inCols(s.records, s.cols).length;
    // The same three sections for every stage. On a view-only cycle the
    // filter shows how many records each holds.
    final visibleSections = sections;
    final historyCounts = layout == _Layout.history
        ? {for (final s in sections) s.key: recordCountIn(s)}
        : null;
    // A view-only cycle with nothing recorded at all: one message.
    final historyEmpty =
        historyCounts != null && historyCounts.values.every((n) => n == 0);
    // One section at a time: opens on the one that matters now — After
    // Farrowing while lactating, Before Farrowing in gestation; a view-only
    // cycle opens on the first section that has records (same as Web).
    final sectionCtx =
        '$_selectedSowId|${viewingBreeding?.id ?? ''}|${layout.name}';
    // Opened for one plan (Tasks): its own section first (e.g. Piglets for
    // Teeth Cutting). Same as Web.
    final openedFor = widget.highlightRecordId == null
        ? null
        : vax.records
              .where(
                (r) =>
                    r.id == widget.highlightRecordId &&
                    r.sowId == _selectedSowId,
              )
              .firstOrNull;
    final openedForSection = openedFor == null
        ? null
        : openedFor.type == VaccinationRecord.typePiglet
        ? 'piglets'
        : isAfterFarrowingKey(openedFor.type, openedFor.timingKey)
        ? 'after'
        : 'before';
    final defaultSection =
        openedForSection ??
        _jumpSection ??
        (layout == _Layout.lactating
            ? 'after'
            : historyCounts != null
            ? (sections.where((s) => recordCountIn(s) > 0).firstOrNull?.key ??
                  'before')
            : 'before');
    final picked = _pickedSection;
    final wantedSection = picked != null && picked.ctx == sectionCtx
        ? picked.key
        : defaultSection;
    final selectedSection =
        visibleSections.where((s) => s.key == wantedSection).firstOrNull ??
        visibleSections.where((s) => s.key == defaultSection).firstOrNull ??
        visibleSections.first;

    // ---- add / apply helpers bound to the current selection ----

    void addFromSlot({
      required String type,
      required TimelineCol col,
      required String date,
      String? initialName,
      String? initialCategory,
    }) {
      // Defensive: only the sow's current gestation/lactation cycle.
      if (!sowWritable) return;
      final isPiglet = type == VaccinationRecord.typePiglet;
      openAddVaxRecordSheet(
        context,
        sowId: _selectedSowId,
        // New records belong to the viewed cycle (piglets included).
        breedingId: viewingBreeding?.id,
        type: type,
        sowLabel: isPiglet
            ? context.tRead('vaxLitterLabel', {'sow': selectedSow?.tagId ?? ''})
            : selectedSow?.tagId ?? '',
        timingKey: col.key,
        timingLabel: col.fullLabel,
        scheduledDate: awaitsFarrowing(type, col.key) ? null : date,
        awaitingFarrowing: awaitsFarrowing(type, col.key),
        cycleAnchor: hasAnyCycle ? anchor : null,
        initialName: initialName,
        initialCategory: initialCategory,
      );
    }

    void addRecommendation(RecommendedVaxItem item) {
      final cols = item.type == VaccinationRecord.typePiglet
          ? pigletCols
          : sowCols;
      final ref = anchor;
      if (ref == null) return;
      TimelineCol? col;
      for (final c in cols) {
        if (c.key == item.timingKey) col = c;
      }
      if (col == null) return;
      addFromSlot(
        type: item.type,
        col: col,
        date: colDateOf(cols, item.timingKey, ref)!,
        initialName: item.name,
        initialCategory: item.category,
      );
    }

    // Care the caretaker gave (already done) — always allowed.
    void recordGiven(String type) {
      if (!sowWritable) return;
      final isPiglet = type == VaccinationRecord.typePiglet;
      openAddVaxRecordSheet(
        context,
        sowId: _selectedSowId,
        breedingId: viewingBreeding?.id,
        type: type,
        sowLabel: isPiglet
            ? context.tRead('vaxLitterLabel', {'sow': selectedSow?.tagId ?? ''})
            : selectedSow?.tagId ?? '',
        cycleAnchor: hasAnyCycle ? anchor : null,
        recordGiven: true,
        givenMinDate: givenMinDate,
      );
    }

    Future<void> applyAll(List<RecommendedVaxItem> items) async {
      final ok = await showConfirmDialog(
        context,
        icon: Lucide.sparkles,
        iconColor: AppColors.emerald600,
        iconBackground: AppColors.emerald100,
        title: context.tRead('vaxApplyScheduleConfirmTitle'),
        message: context.tRead('vaxApplyScheduleConfirmMessage'),
        confirmLabel: context.tRead('vaxApplyScheduleButton'),
        confirmColor: AppColors.emerald600,
      );
      if (!ok || !context.mounted) return;
      final ref = anchor;
      final breedingId = viewingBreeding?.id;
      if (items.isEmpty || ref == null || breedingId == null) return;
      final controller = context.read<VaccinationController>();
      setState(() => _applying = true);
      try {
        final result = await controller.createMany([
          for (final item in items)
            () => controller.api.create(
              sowId: _selectedSowId,
              breedingId: breedingId,
              type: item.type,
              category: item.category,
              name: item.name,
              timingKey: item.timingKey,
              scheduledDate: awaitsFarrowing(item.type, item.timingKey)
                  ? null
                  : planDateOf(
                      item.type == VaccinationRecord.typePiglet
                          ? pigletCols
                          : sowCols,
                      item.timingKey,
                      ref,
                      today,
                    ),
            ),
        ]);
        if (!context.mounted) return;
        if (result.failed == 0) {
          showSnack(
            context,
            context.tRead('vaxScheduleAppliedSuccess', {'n': result.created}),
          );
        } else {
          showSnack(
            context,
            context.tRead('vaxScheduleAppliedPartial', {
              'created': result.created,
              'failed': result.failed,
            }),
            isError: true,
          );
        }
      } finally {
        if (mounted) setState(() => _applying = false);
      }
    }

    // ---- layout ----

    // Her last litter's care still to do: on its own cycle card (red when
    // overdue) — not mixed into the cycle she's in now.
    final litterOverdue = [
      for (final r in litterToDo)
        if ((r.scheduledDate ?? '').compareTo(today) < 0) r,
    ];
    String? sectionOf(VaccinationRecord r) =>
        r.type == VaccinationRecord.typePiglet ? 'piglets' : 'after';
    // Her cycles: the current one first, then the past ones, newest first.
    final cycleChips = [
      if (currentBreeding != null)
        (
          key: 'current',
          current: true,
          alert: false,
          title: context.t('vaxCycleNumberLabel', {
            'n': cycleNumbers[currentBreeding.id] ?? 0,
          }),
          sub: !currentBreeding.isConfirmed
              ? context.t('vaxCycleWaitingCheck')
              : '${context.t('inGestationSectionTitle')} · ${context.t('vaxDayN', {'n': computeGestationInfo(currentBreeding, false, today).gestationDay})}',
        ),
      for (final b in completedDesc)
        (
          key: b.id,
          current: false,
          alert: litterOpen && b.id == litter.id && litterOverdue.isNotEmpty,
          title: context.t('vaxCycleNumberLabel', {
            'n': cycleNumbers[b.id] ?? 0,
          }),
          sub:
              litterOpen &&
                  b.id == litter.id &&
                  litterWeaning != null &&
                  currentBreeding != null
              ? litterOverdue.isNotEmpty
                    ? context.t('vaxCycleLitterOverdueSub', {
                        'n': litterOverdue.length,
                      })
                    : context.t('vaxCycleLitterSub', {
                        'date': formatDate(litterWeaning),
                      })
              : (b.farrowingDate ?? '').isNotEmpty
              ? context.t('vaxCycleFarrowedSub', {
                  'date': formatDate(b.farrowingDate),
                })
              : context.t('completedLabel'),
        ),
    ];
    final viewingPast = currentBreeding != null && _cycleId != 'current';

    final caretakerView = viewerIsCaretaker(context);
    // ① Her: the group tabs and Select Sow.
    final sowCard = _SowPickerCard(
      sows: activeSows,
      lifecycles: lifecycles,
      records: records,
      breedings: widget.breedings,
      today: today,
      selectedSowId: _selectedSowId,
      onSow: (id) => setState(() {
        _pickedByHand = true;
        _selectedSowId = id;
        _lastVaxSowId = id;
        _resetForSow();
      }),
      focused: _focused,
      // Opened from a task: the plan it's about (its banner on top).
      taskRecord: widget.highlightRecordId == null
          ? null
          : records.where((r) => r.id == widget.highlightRecordId).firstOrNull,
      // The Vaccination & Care page itself (menu, no back), her selected —
      // like a heat check's "View all sows" → Awaiting Check. A caretaker's
      // screen just shows everyone.
      onViewAll: () => caretakerView
          ? setState(() => _focused = false)
          : context.go(
              '/care',
              extra: HealthVaccinationLaunch(sowId: _selectedSowId),
            ),
    );
    // ② Her cycles: a card per cycle (tap to switch), then the one shown —
    // its name, stage, day and dates.
    final cycleParts = <Widget>[
      if (cycleChips.length > 1)
        _CycleRow(
          chips: cycleChips,
          selected: _cycleId,
          onSelect: (id) => setState(() {
            _cycleId = id;
            // Her last litter: open on the section with its open care.
            final first = litterOverdue.firstOrNull ?? litterToDo.firstOrNull;
            _jumpSection = litterOpen && id == litter.id && first != null
                ? sectionOf(first)
                : null;
          }),
        ),
      if (viewingPast && viewingBreeding != null)
        _PastCycleStrip(
          cycleNumber: cycleNumbers[viewingBreeding.id] ?? 0,
          litterWeaning: viewingLitter ? litterWeaning : null,
          onBack: () => setState(() {
            _cycleId = 'current';
            _jumpSection = null;
          }),
        ),
    ];
    // ③ Care plan for the cycle shown.
    final planParts = <Widget>[];
    // "Cycle #N" for the cycle shown (headings of ② and ③); on the stage
    // line only when there are no cycle cards saying it already.
    final viewingCycleLabel = viewingBreeding == null
        ? null
        : context.t('vaxCycleNumberLabel', {
            'n': cycleNumbers[viewingBreeding.id] ?? 0,
          });
    final stageCycleLabel = cycleChips.length > 1 ? null : viewingCycleLabel;

    // ── Stage header ──
    if (layout == _Layout.gestation) {
      final b = viewingBreeding!;
      final info = computeGestationInfo(b, false, today);
      final dtf = info.daysToFarrowing;
      cycleParts.add(
        _StageHeader(
          key: const Key('vaxStageGestation'),
          cycleLabel: stageCycleLabel,
          dot: AppColors.emerald500,
          title: context.t('inGestationSectionTitle'),
          value: context.t('dayOfTotalDays', {
            'day': info.gestationDay,
            'total': info.gestationLength,
          }),
          valueColor: AppColors.emerald700,
          progress: info.progress,
          progressColor: AppColors.emerald500,
          stats: [
            (
              label: context.t('vaxExpFarrowingLabel'),
              value: formatDate(b.expectedFarrowingDate),
              color: null,
            ),
            (
              label: context.t('vaxDaysToFarrowingLabel'),
              value: dtf == null
                  ? '—'
                  : dtf > 0
                  ? context.t('vaxDaysCountLabel', {'n': dtf})
                  : dtf == 0
                  ? context.t('vaxTodayExclaim')
                  : context.t('vaxDaysOverdueLabel', {'n': -dtf}),
              color: _phaseColor(info.phase),
            ),
          ],
          note: _Notice(
            key: const Key('vaxGestationNote'),
            text: context.t('vaxGestationNote'),
            icon: Lucide.info,
            tone: _NoticeTone.gestation,
          ),
        ),
      );
    } else if (layout == _Layout.lactating) {
      final litter = lifecycle.breeding!;
      final day = vaxDaysBetween(litter.farrowingDate!, today);
      cycleParts.add(
        _StageHeader(
          key: const Key('vaxStageLactating'),
          cycleLabel: stageCycleLabel,
          dot: AppColors.pink700,
          title: context.t('lactatingSectionTitle'),
          // One weaning date everywhere: her planned Weaning (30 days after).
          value: context.t('vaxLactationValueLabel', {
            'day': day,
            'total': day > plannedWeaningDays ? day : plannedWeaningDays,
          }),
          valueColor: AppColors.pink700,
          progress:
              ((day / (day > plannedWeaningDays ? day : plannedWeaningDays)) *
                      100)
                  .round()
                  .clamp(0, 100),
          progressColor: AppColors.pink700,
          stats: [
            (
              label: context.t('vaxFarrowingDateLabel'),
              value: formatDate(litter.farrowingDate),
              color: null,
            ),
            (
              label: context.t('vaxBornAliveLabel'),
              value: '${litter.bornAlive ?? '—'}',
              color: null,
            ),
            (
              label: context.t('vaxLactationEndsLabel'),
              value: formatDate(lactationEnds),
              color: AppColors.pink700,
            ),
          ],
          note: _Notice(
            key: const Key('vaxLactatingNote'),
            text: context.t('vaxLactatingNote', {
              'date': formatDate(lactationEnds),
            }),
            icon: Lucide.baby,
            tone: _NoticeTone.lactating,
          ),
        ),
      );
    } else {
      // View-only: not in gestation / lactating, awaiting a pregnancy check,
      // or a past cycle (the strip above already says that one).
      // Not when the awaiting card below already says it.
      final awaitingCardShown =
          awaitingConfirmation &&
          _cycleId == 'current' &&
          sowRecords.isEmpty &&
          pigletRecords.isEmpty;
      if (!viewingPast && !awaitingCardShown) {
        cycleParts.add(
          _Notice(
            key: const Key('vaxViewOnlyNote'),
            text: context.t(
              awaitingConfirmation
                  ? 'vaxAwaitingConfirmationNote'
                  : status == SowLifecycle.none
                  ? 'vaxViewOnlyNote'
                  : 'vaxPastCycleViewOnlyNote',
            ),
            icon: Lucide.info,
            tone: _NoticeTone.info,
          ),
        );
      }
      if (hasAnyCycle) {
        cycleParts.add(
          _CycleCard(
            cycleLabel: stageCycleLabel,
            currentBreeding: currentBreeding,
            completedDesc: completedDesc,
            cycleNumbers: cycleNumbers,
            cycleId: _cycleId,
            onSelect: (id) => setState(() => _cycleId = id),
            viewing: viewingBreeding,
            isHistory: isHistory,
            // A farrowed cycle that is still lactating is editable — no
            // "Completed · Read-only" banner for it.
            readOnly: !sowWritable,
            info: viewingBreeding == null
                ? null
                : computeGestationInfo(viewingBreeding, isHistory, today),
          ),
        );
      }
    }

    // ── One layout for every stage: Before Farrowing · After Farrowing ·
    // Piglets, always in this order (same as Web). ──
    if (hasAnyCycle) {
      if (awaitingConfirmation &&
          _cycleId == 'current' &&
          sowRecords.isEmpty &&
          pigletRecords.isEmpty) {
        planParts.add(
          _WaitingCheckNote(
            key: const Key('vaxAwaitingConfirmation'),
            onGo: viewerIsCaretaker(context) ? null : () => context.go('/'),
          ),
        );
      } else if (viewingBreeding != null && anchor != null) {
        if (historyEmpty) {
          planParts.add(
            _EmptyCard(
              key: const Key('vaxHistoryEmpty'),
              icon: Lucide.syringe,
              message: context.t('vaxCycleNothingRecorded', {
                'n': cycleNumbers[viewingBreeding.id] ?? '',
              }),
            ),
          );
        }
        if (visibleSections.length > 1 && !historyEmpty) {
          planParts.add(
            _SectionFilter(
              options: visibleSections,
              counts: historyCounts,
              selected: selectedSection.key,
              onSelect: (key) =>
                  setState(() => _pickedSection = (ctx: sectionCtx, key: key)),
            ),
          );
        }
        if (!canPlan && selectedSection.editable) {
          planParts.add(
            _Notice(
              key: const Key('careOwnerPlansNotice'),
              text: context.t('careOwnerPlansNotice'),
              icon: Lucide.info,
              tone: _NoticeTone.info,
            ),
          );
        }
        // A view-only cycle's empty section: say so, not an empty grid.
        final emptySection =
            historyCounts != null && historyCounts[selectedSection.key] == 0;
        if (emptySection && !historyEmpty) {
          planParts.add(
            _EmptyCard(
              key: Key('vaxSectionEmpty-${selectedSection.key}'),
              message: context.t('vaxSectionNothingRecorded', {
                'section': selectedSection.title,
              }),
            ),
          );
        }
        for (final sec in [if (!emptySection) selectedSection]) {
          planParts.add(
            _VaxSection(
              key: ValueKey('${viewingBreeding.id}-${layout.name}-${sec.key}'),
              sectionKey: sec.key,
              title: sec.title,
              state: sec.state,
              summary: sec.summary,
              recommendedCount: sec.editable && canPlan
                  ? sec.pending.length + sec.passed.length
                  : 0,
              // Apply all only plans what can still be planned.
              canApplyAll: canPlan && sec.pending.isNotEmpty,
              busy: _applying,
              onViewRecommended: () => openRecommendedScheduleSheet(
                context,
                cols: sec.cols,
                pending: sec.pending,
                passed: sec.passed,
                onAdd: addRecommendation,
              ),
              onApplyAll: () => applyAll(sec.pending),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // Her litter has ended: weaned (early?) or Weaning not needed.
                  if (sec.key == 'after' || sec.key == 'piglets')
                    LitterEndedLine(
                      breeding: viewingBreeding,
                      pigletsSold: pigletsSoldFor(viewingBreeding.id, records),
                      // Her weaned piglets sold — the Owner, while her
                      // litter's care is open.
                      onPigletsSold:
                          viewingLitter &&
                              viewingBreeding.litterEndReason == 'weaned' &&
                              !viewerIsCaretaker(context)
                          ? () => _setPigletsSold(viewingBreeding!, true)
                          : null,
                      onUndoPigletsSold:
                          viewingLitter && !viewerIsCaretaker(context)
                          ? () => _setPigletsSold(viewingBreeding!, false)
                          : null,
                    ),
                  VaxTimeline(
                    bare: true,
                    cols: sec.cols,
                    refDate: anchor,
                    records: [
                      for (final r in sec.records)
                        if (!r.isNotNeeded) r,
                    ],
                    busyId: vax.busyId,
                    readOnly: !sec.editable,
                    awaitingFarrowing: sec.awaiting,
                    awaitingKeys: sec.awaitingKeys,
                    farrowedCycle: sec.farrowedCycle,
                    ended: cycleEnded && !sec.editable,
                    notNeededOf: notNeededOf,
                    noAddKeys: viewingLitter ? const [flushingKey] : const [],
                    onRecordDone: _recordDone,
                    onAddToCol: canPlan
                        ? (col, date) =>
                              addFromSlot(type: sec.type, col: col, date: date)
                        : null,
                    onComplete: _complete,
                    onUndo: _undo,
                    onEdit: (r) => openEditVaxRecordSheet(
                      context,
                      r,
                      cycleAnchor: anchor,
                      awaitingFarrowing:
                          !r.completed && awaitsFarrowing(r.type, r.timingKey),
                    ),
                    onDelete: _delete,
                    // Owner only: a caretaker can't give tasks.
                    onAssign: sec.editable && !viewerIsCaretaker(context)
                        ? _assign
                        : null,
                    onUnassign: sec.editable && !viewerIsCaretaker(context)
                        ? _unassign
                        : null,
                  ),
                  // Care that isn't on the schedule — e.g. medicine for a sick
                  // sow — in the section its date falls in.
                  // In gestation nothing can have been given after farrowing
                  // yet (and the piglets aren't born) — only Before Farrowing
                  // records care given.
                  if (sec.others.any((r) => !r.isNotNeeded) ||
                      canRecordGivenIn(sec) ||
                      otherCareWaits(sec))
                    _OtherCare(
                      key: Key('vaxOtherCare-${sec.key}'),
                      sectionKey: sec.key,
                      records: [
                        for (final r in sec.others)
                          if (!r.isNotNeeded) r,
                      ],
                      editable: sec.editable,
                      ended: cycleEnded && !sec.editable,
                      onRecordDone: _recordDone,
                      canRecordGiven: canRecordGivenIn(sec),
                      waitsForFarrowing: otherCareWaits(sec),
                      busyId: vax.busyId,
                      onRecordGiven: () => recordGiven(sec.type),
                      onComplete: _complete,
                      onUndo: _undo,
                      onEdit: (r) => openEditVaxRecordSheet(
                        context,
                        r,
                        cycleAnchor: anchor,
                        givenMinDate: givenMinDate,
                      ),
                      onDelete: _delete,
                    ),
                  // Never done, and not needed any more: folded, view only.
                  VaxNotNeededFold(
                    sectionKey: sec.key,
                    records: [
                      for (final r in sec.records)
                        if (r.isNotNeeded &&
                            sec.cols.any((c) => c.key == r.timingKey))
                          r,
                      for (final r in sec.others)
                        if (r.isNotNeeded) r,
                    ],
                  ),
                ],
              ),
            ),
          );
        }
      } else {
        planParts.add(
          _EmptyCard(
            icon: Lucide.syringe,
            message: context.t('vaxNoActiveCycleMessage'),
          ),
        );
      }
    } else {
      final sorted = [...sowRecords]
        ..sort(
          (a, b) => (a.scheduledDate ?? a.completedDate ?? '').compareTo(
            b.scheduledDate ?? b.completedDate ?? '',
          ),
        );
      planParts.addAll([
        _Notice(text: context.t('vaxNoBreedingCycleNotice')),
        Text(
          context.t('vaxScheduledRecordsSectionLabel').toUpperCase(),
          style: const TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w700,
            letterSpacing: 1,
            color: AppColors.neutral400,
          ),
        ),
        if (sorted.isEmpty)
          _EmptyCard(message: context.t('vaxEmptyStateMessage'))
        else
          for (final r in sorted)
            VaxRecordCard(
              key: ValueKey(r.id),
              record: r,
              readOnly: true,
              busy: vax.busyId == r.id,
              onComplete: () => _complete(r),
              onUndo: () => _undo(r),
              onEdit: () => openEditVaxRecordSheet(context, r),
              onDelete: () => _delete(r),
            ),
      ]);
    }

    final children = <Widget>[
      sowCard,
      if (cycleParts.isNotEmpty)
        _Block(
          key: const Key('vaxBlockCycles'),
          title: cycleChips.length > 1 ? context.t('vaxHerCycles') : null,
          children: cycleParts,
        ),
      if (planParts.isNotEmpty)
        // Another sow or cycle: its plan rises in (core/motion.dart).
        RiseIn(
          key: ValueKey('$_selectedSowId-$_cycleId'),
          child: _Block(
            key: const Key('vaxBlockPlan'),
            title: viewingCycleLabel == null
                ? context.t('vaxCarePlanTitleNoCycle')
                : context.t('vaxCarePlanTitle', {'cycle': viewingCycleLabel}),
            flush: true,
            children: planParts,
          ),
        ),
    ];

    return Padding(
      // Compact on a phone: less space around and between the blocks.
      // The same page margins as Health and the heat check (16px).
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i != 0) const SizedBox(height: 12),
            children[i],
          ],
        ],
      ),
    );
  }
}

// ── Building blocks ─────────────────────────────────────────────────────────

/// One of the page's three blocks — Her (Select Sow), Her cycles, Care plan —
/// a white card with a small heading, its parts inside without their own
/// boxes. [flush]: the parts reach the card's edges (the plan's timeline).
class _Block extends StatelessWidget {
  const _Block({
    super.key,
    this.title,
    required this.children,
    this.flush = false,
  });

  final String? title;
  final List<Widget> children;
  final bool flush;

  @override
  Widget build(BuildContext context) {
    final pad = flush ? 0.0 : 12.0;
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: _cardDecoration(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (title != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 10, 12, 0),
              child: Text(
                title!.toUpperCase(),
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 0.8,
                  color: AppColors.neutral400,
                ),
              ),
            ),
          Padding(
            padding: EdgeInsets.fromLTRB(pad, 8, pad, pad),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (var i = 0; i < children.length; i++) ...[
                  if (i != 0) SizedBox(height: flush ? 0 : 10),
                  flush && children[i] is! _VaxSection
                      ? Padding(
                          padding: const EdgeInsets.fromLTRB(12, 0, 12, 8),
                          child: children[i],
                        )
                      : children[i],
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

enum _Layout { gestation, lactating, history }

/// One card per stage: status dot + title + "Day X of N", a few key facts,
/// a progress bar, and what can be done right now.
class _StageHeader extends StatelessWidget {
  const _StageHeader({
    super.key,
    required this.dot,
    required this.title,
    required this.value,
    required this.valueColor,
    required this.stats,
    required this.progress,
    required this.progressColor,
    required this.note,
    this.cycleLabel,
  });

  /// "Cycle #2" — which cycle this is (shown before the stage).
  final String? cycleLabel;
  final Color dot;
  final String title;
  final String value;
  final Color valueColor;
  final List<({String label, String value, Color? color})> stats;
  final int progress;
  final Color progressColor;
  final Widget note;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Container(
              width: 10,
              height: 10,
              decoration: BoxDecoration(color: dot, shape: BoxShape.circle),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Wrap(
                spacing: 8,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  if (cycleLabel != null)
                    Text(
                      '$cycleLabel ·',
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w600,
                        color: AppColors.neutral500,
                      ),
                    ),
                  Text(
                    title,
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w700,
                      color: AppColors.neutral900,
                    ),
                  ),
                  Text(
                    value,
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: valueColor,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        _ProgressWithMarker(progress: progress, color: progressColor),
        const SizedBox(height: 8),
        // Her three numbers in one tidy grey strip (each fits its cell).
        _StatStrip(stats: stats),
        const SizedBox(height: 8),
        note,
      ],
    );
  }
}

enum _SectionState { now, waiting, done, viewOnly }

typedef _SectionData = ({
  String key,
  String title,
  String type,
  List<TimelineCol> cols,
  List<VaccinationRecord> records,
  // This section's care that isn't on the schedule ("Other care").
  List<VaccinationRecord> others,
  bool editable,
  bool awaiting,
  List<String> awaitingKeys,
  bool farrowedCycle,
  _SectionState state,
  int openCount,
  String summary,
  List<RecommendedVaxItem> pending,
  List<RecommendedVaxItem> passed,
});

/// One stage section — Before Farrowing, After Farrowing or Piglets. Same
/// look for every sow stage; only its state badge (Now / Waits for farrowing
/// / Done / View only), whether it starts open, and its Recommended actions
/// change. Same as Web's VaxSection.
class _VaxSection extends StatelessWidget {
  const _VaxSection({
    super.key,
    required this.sectionKey,
    required this.title,
    required this.state,
    required this.summary,
    required this.recommendedCount,
    required this.canApplyAll,
    required this.busy,
    required this.onViewRecommended,
    required this.onApplyAll,
    required this.child,
  });

  final String sectionKey;
  final String title;
  final _SectionState state;
  final String summary;
  final int recommendedCount;
  final bool canApplyAll;
  final bool busy;
  final VoidCallback onViewRecommended;
  final VoidCallback onApplyAll;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final (badgeBg, badgeFg, badgeKey) = switch (state) {
      _SectionState.now => (
        AppColors.emerald100,
        AppColors.emerald700,
        'vaxSectionNow',
      ),
      _SectionState.waiting => (
        AppColors.pink100,
        AppColors.pink700,
        'vaxDateAfterFarrowing',
      ),
      _SectionState.done => (
        AppColors.neutral100,
        AppColors.neutral600,
        'vaxSectionDone',
      ),
      _SectionState.viewOnly => (
        AppColors.neutral100,
        AppColors.neutral500,
        'vaxViewOnlyTag',
      ),
    };
    return Container(
      key: Key('vaxSection-$sectionKey'),
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: AppColors.neutral100)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          KeyedSubtree(
            key: Key('vaxSectionHeader-$sectionKey'),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 10, 8),
              child: LayoutBuilder(
                builder: (context, box) {
                  final rowWidth = box.maxWidth;
                  return Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Wrap(
                              spacing: 6,
                              runSpacing: 4,
                              crossAxisAlignment: WrapCrossAlignment.center,
                              children: [
                                // The section tab above already shows its name.
                                Semantics(
                                  header: true,
                                  label: title,
                                  child: const SizedBox.shrink(),
                                ),
                                if (state != _SectionState.now)
                                  Container(
                                    key: Key('vaxSectionBadge-$sectionKey'),
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 8,
                                      vertical: 2,
                                    ),
                                    decoration: BoxDecoration(
                                      color: badgeBg,
                                      borderRadius: BorderRadius.circular(999),
                                    ),
                                    child: Text(
                                      context.t(badgeKey),
                                      style: TextStyle(
                                        fontSize: 11,
                                        fontWeight: FontWeight.w700,
                                        color: badgeFg,
                                      ),
                                    ),
                                  ),
                                Text(
                                  summary,
                                  style: const TextStyle(
                                    fontSize: 12,
                                    color: AppColors.neutral500,
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                      // Recommended and Apply all — small, on the same row. They
                      // use at most 70% of the row and shrink a little only when
                      // they don't fit (a narrow section, a long word), so the
                      // row never runs past the card.
                      if (recommendedCount > 0) ...[
                        const SizedBox(width: 6),
                        ConstrainedBox(
                          constraints: BoxConstraints(maxWidth: rowWidth * 0.7),
                          child: FittedBox(
                            fit: BoxFit.scaleDown,
                            alignment: Alignment.centerRight,
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                SizedBox(
                                  height: 30,
                                  child: OutlinedButton.icon(
                                    key: Key(
                                      'vaxSectionRecommended-$sectionKey',
                                    ),
                                    onPressed: busy ? null : onViewRecommended,
                                    icon: const LucideIcon(
                                      Lucide.sparkles,
                                      size: 14,
                                    ),
                                    // Clear words: "Recommended (5)".
                                    label: Text(
                                      context.t('vaxRecommendedCount', {
                                        'n': recommendedCount,
                                      }),
                                    ),
                                    style: OutlinedButton.styleFrom(
                                      foregroundColor: AppColors.emerald700,
                                      side: const BorderSide(
                                        color: AppColors.emerald200,
                                      ),
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 8,
                                      ),
                                      minimumSize: const Size(0, 30),
                                      tapTargetSize:
                                          MaterialTapTargetSize.shrinkWrap,
                                      textStyle: const TextStyle(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                  ),
                                ),
                                if (canApplyAll) ...[
                                  const SizedBox(width: 6),
                                  SizedBox(
                                    height: 30,
                                    child: ElevatedButton(
                                      key: Key(
                                        'vaxSectionApplyAll-$sectionKey',
                                      ),
                                      onPressed: busy ? null : onApplyAll,
                                      style: ElevatedButton.styleFrom(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 10,
                                        ),
                                        minimumSize: const Size(0, 30),
                                        tapTargetSize:
                                            MaterialTapTargetSize.shrinkWrap,
                                        textStyle: const TextStyle(
                                          fontSize: 12,
                                          fontWeight: FontWeight.w600,
                                        ),
                                      ),
                                      child: Text(context.t('vaxApplyAll')),
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ),
                      ],
                    ],
                  );
                },
              ),
            ),
          ),
          const Divider(height: 1, color: AppColors.neutral100),
          child,
        ],
      ),
    );
  }
}

/// The Before / After / Piglets filter — same three options for every sow
/// stage; each says where the work is: "Now", a pink dot while it waits for
/// farrowing, or how many plans are still open. Same as Web.
class _SectionFilter extends StatelessWidget {
  const _SectionFilter({
    required this.options,
    required this.selected,
    required this.onSelect,
    this.counts,
  });

  final List<_SectionData> options;

  /// View-only cycle: how many records each section holds (shown instead of
  /// its open count).
  final Map<String, int>? counts;
  final String selected;
  final ValueChanged<String> onSelect;

  @override
  Widget build(BuildContext context) {
    String labelOf(String key) => switch (key) {
      'before' => context.t('vaxFilterBefore'),
      'after' => context.t('vaxFilterAfter'),
      _ => context.t('vaxPigletViewLabel'),
    };
    return Semantics(
      label: context.t('vaxSectionFilterLabel'),
      container: true,
      child: Container(
        key: const Key('vaxSectionFilter'),
        padding: const EdgeInsets.all(4),
        decoration: BoxDecoration(
          color: AppColors.neutral100,
          borderRadius: BorderRadius.circular(12),
        ),
        child: Row(
          children: [
            for (final o in options)
              Expanded(
                child: Material(
                  color: o.key == selected
                      ? AppColors.white
                      : Colors.transparent,
                  borderRadius: BorderRadius.circular(9),
                  elevation: o.key == selected ? 1 : 0,
                  child: InkWell(
                    key: Key('vaxFilter-${o.key}'),
                    borderRadius: BorderRadius.circular(9),
                    onTap: () => onSelect(o.key),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 6,
                        vertical: 9,
                      ),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          if (o.state == _SectionState.waiting) ...[
                            Container(
                              width: 7,
                              height: 7,
                              decoration: const BoxDecoration(
                                color: AppColors.pink700,
                                shape: BoxShape.circle,
                              ),
                            ),
                            const SizedBox(width: 5),
                          ],
                          Flexible(
                            child: Text(
                              labelOf(o.key),
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                                color: o.key == selected
                                    ? AppColors.neutral900
                                    : AppColors.neutral500,
                              ),
                            ),
                          ),
                          if (o.state == _SectionState.now) ...[
                            const SizedBox(width: 5),
                            _FilterTag(
                              text: context.t('vaxSectionNow'),
                              bg: AppColors.emerald100,
                              fg: AppColors.emerald700,
                            ),
                          ] else if ((counts?[o.key] ?? o.openCount) > 0) ...[
                            const SizedBox(width: 5),
                            _FilterTag(
                              text: '${counts?[o.key] ?? o.openCount}',
                              bg: AppColors.neutral200,
                              fg: AppColors.neutral600,
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _FilterTag extends StatelessWidget {
  const _FilterTag({required this.text, required this.bg, required this.fg});

  final String text;
  final Color bg;
  final Color fg;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
    decoration: BoxDecoration(
      color: bg,
      borderRadius: BorderRadius.circular(999),
    ),
    child: Text(
      text,
      style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: fg),
    ),
  );
}

BoxDecoration _cardDecoration() => BoxDecoration(
  color: AppColors.white,
  borderRadius: BorderRadius.circular(16),
  border: Border.all(color: AppColors.neutral100),
);

/// In Gestation / Not in Gestation filter chips, the (filtered) sow dropdown,
/// and a slim Sows/Piglets segmented control in one compact card.
/// The "piglets unavailable" explanation is shown on tapping the disabled
/// segment instead of taking a permanent line.
class _SowPickerCard extends StatelessWidget {
  const _SowPickerCard({
    required this.sows,
    required this.lifecycles,
    required this.records,
    required this.breedings,
    required this.today,
    required this.selectedSowId,
    required this.onSow,
    this.focused = false,
    this.onViewAll,
    this.taskRecord,
  });

  /// Just her: her name, "Back to Sows in Gestation" and "View all sows"
  /// instead of the group tabs and Select Sow.
  final bool focused;
  final VoidCallback? onViewAll;

  /// Opened from a task: the plan it's about — the green "From your task"
  /// banner instead of her name row.
  final VaccinationRecord? taskRecord;

  final List<Sow> sows;
  final Map<String, ({SowLifecycle status, Breeding? breeding})> lifecycles;
  final List<VaccinationRecord> records;
  final List<Breeding> breedings;
  final String today;
  final String selectedSowId;
  final ValueChanged<String> onSow;

  /// Every sow's stage, day in it, and care that needs doing — the one that
  /// needs you soonest first (see [compareVaxSows]). Same as Web.
  static List<VaxSowOption> optionsFor({
    required List<Sow> sows,
    required Map<String, ({SowLifecycle status, Breeding? breeding})>
    lifecycles,
    required List<VaccinationRecord> records,
    required List<Breeding> allBreedings,
    required String today,
  }) {
    final soon = vaxAddDays(today, 7);
    VaxSowOption optionOf(Sow s) {
      final life = lifecycles[s.id];
      final b = life?.breeding;
      // Not in a cycle, but her last litter still nurses (even if she's
      // been bred again): "Piglets nursing", not "Open".
      final litter = (life?.status ?? SowLifecycle.none) == SowLifecycle.none
          ? openLitterOf(s.id, allBreedings, records, today)
          : null;
      final stage = switch (life?.status ?? SowLifecycle.none) {
        SowLifecycle.gestation => VaxSowStage.gestation,
        SowLifecycle.lactating => VaxSowStage.lactating,
        SowLifecycle.none =>
          litter != null ? VaxSowStage.nursing : VaxSowStage.none,
      };
      final day = stage == VaxSowStage.gestation && b != null
          ? computeGestationInfo(b, false, today).gestationDay
          : stage == VaxSowStage.lactating &&
                (b?.farrowingDate ?? '').isNotEmpty
          ? vaxDaysBetween(b!.farrowingDate!, today)
          : stage == VaxSowStage.nursing
          ? vaxDaysBetween(litter!.farrowingDate!, today)
          : null;
      final open = [
        for (final r in records)
          // Only care that can still be done (same as Tasks) — an ended
          // cycle's leftovers don't count.
          if (r.sowId == s.id &&
              !r.completed &&
              (r.scheduledDate ?? '').isNotEmpty &&
              planWritable(r, allBreedings, today, records))
            r.scheduledDate!,
      ];
      return VaxSowOption(
        // Nursing and bred again: say both.
        bredOn: stage == VaxSowStage.nursing ? b?.breedingDate : null,
        id: s.id,
        tagId: s.tagId,
        breed: s.breed,
        stage: stage,
        day: day,
        overdue: open.where((d) => d.compareTo(today) < 0).length,
        dueSoon: open
            .where((d) => d.compareTo(today) >= 0 && d.compareTo(soon) <= 0)
            .length,
      );
    }

    return [for (final s in sows) optionOf(s)]..sort(compareVaxSows);
  }

  @override
  Widget build(BuildContext context) {
    // Two groups: sows in a cycle (In Gestation & Lactating, together, plus a
    // litter still nursing even if she's been bred again) and sows that
    // aren't (Not in Gestation). Same as Web.
    bool isInCycle(String id) =>
        (lifecycles[id]?.status ?? SowLifecycle.none) != SowLifecycle.none ||
        openLitterOf(id, breedings, records, today) != null;
    final options = optionsFor(
      sows: sows,
      lifecycles: lifecycles,
      records: records,
      allBreedings: breedings,
      today: today,
    );
    // Each group in the same order (the sow that needs you soonest first).
    final groups = {
      for (final inCycle in [true, false])
        inCycle: [
          for (final o in options)
            if (isInCycle(o.id) == inCycle) o,
        ],
    };
    // The filter always matches the selected sow's own group (so it
    // follows a breedings reload); choosing the other one jumps to that
    // group's first sow. Same behaviour as Web.
    final selectedInCycle = isInCycle(selectedSowId);
    final filtered = groups[selectedInCycle]!;
    // The sows with care overdue or due this week (most urgent first).
    final withDue = [
      for (final o in options)
        if (o.overdue + o.dueSoon > 0) o,
    ];
    // Nothing due for her: the next sow that needs you.
    final selectedOption = options
        .where((o) => o.id == selectedSowId)
        .firstOrNull;
    final next =
        selectedOption != null &&
            selectedOption.overdue + selectedOption.dueSoon == 0
        ? withDue.where((o) => o.id != selectedSowId).firstOrNull
        : null;

    // Opened from a task: the same green banner as every task screen.
    final task = taskRecord;
    if (focused && task != null) {
      return TaskBanner(
        title: '${task.name} · ${selectedOption?.tagId ?? ''}',
        when: formatDate(task.scheduledDate),
        hint: context.t('vaxTaskBannerHint'),
        done: task.completed,
        onViewAll: onViewAll,
        viewAllKey: const Key('vaxViewAllSows'),
      );
    }

    void pickFilter(bool wantInCycle) {
      if (wantInCycle == selectedInCycle) return;
      final group = groups[wantInCycle]!;
      if (group.isNotEmpty) onSow(group.first.id);
    }

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: _cardDecoration(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (focused) ...[
            // Just her: her name and "View all sows" on one row — the app
            // bar ← is the way back.
            Row(
              key: const Key('vaxFocusedSow'),
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        selectedOption?.tagId ?? '',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w700,
                          color: AppColors.neutral900,
                        ),
                      ),
                      Text(
                        (selectedOption?.breed ?? '').isEmpty
                            ? '—'
                            : selectedOption!.breed,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.neutral500,
                        ),
                      ),
                    ],
                  ),
                ),
                ViewAllSowsButton(
                  key: const Key('vaxViewAllSows'),
                  onPressed: onViewAll,
                ),
              ],
            ),
          ] else ...[
            // One grey bar, the picked group white — same as Web's tabs.
            Container(
              key: const Key('vaxStatusBar'),
              padding: const EdgeInsets.all(3),
              decoration: BoxDecoration(
                color: AppColors.neutral100,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Row(
                children: [
                  for (final (i, chip) in [
                    (true, 'active', 'vaxActiveSowsChip'),
                    (false, 'none', 'notInGestationSectionTitle'),
                  ].indexed) ...[
                    if (i > 0) const SizedBox(width: 3),
                    Expanded(
                      flex: chip.$1 ? 3 : 2,
                      child: _StatusFilterChip(
                        key: Key('vaxStatus-${chip.$2}'),
                        label: context.t(chip.$3),
                        count: groups[chip.$1]!.length,
                        overdue: groups[chip.$1]!.fold(
                          0,
                          (n, o) => n + o.overdue,
                        ),
                        dueSoon: groups[chip.$1]!.fold(
                          0,
                          (n, o) => n + o.dueSoon,
                        ),
                        selected: selectedInCycle == chip.$1,
                        onTap: () => pickFilter(chip.$1),
                      ),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 10),
            VaxSowPicker(
              options: filtered,
              value: selectedSowId,
              onChanged: onSow,
            ),
            if (next != null && selectedOption != null) ...[
              const SizedBox(height: 10),
              Container(
                key: const Key('vaxNextSow'),
                padding: const EdgeInsets.fromLTRB(10, 4, 4, 4),
                decoration: BoxDecoration(
                  color: AppColors.emerald50,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        '✓ ${context.t('vaxNextShort')}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.emerald800,
                        ),
                      ),
                    ),
                    TextButton(
                      key: const Key('vaxNextSowButton'),
                      onPressed: () => onSow(next.id),
                      style: TextButton.styleFrom(
                        foregroundColor: AppColors.emerald700,
                        padding: const EdgeInsets.symmetric(horizontal: 8),
                        minimumSize: const Size(0, 30),
                        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                        textStyle: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      child: Text(
                        '${next.tagId} (${next.overdue > 0 ? context.t('vaxOverdueCount', {'n': next.overdue}) : context.t('vaxDueWeekCount', {'n': next.dueSoon})}) ›',
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ],
        ],
      ),
    );
  }
}

/// In Gestation / Not in Gestation filter chip — the same chip style as the
/// Health Risk Assessment filter row on this screen (emerald fill when
/// selected, white with a neutral border otherwise), plus red / amber care
/// counts. An empty group is disabled.
class _StatusFilterChip extends StatelessWidget {
  const _StatusFilterChip({
    super.key,
    required this.label,
    required this.count,
    this.overdue = 0,
    this.dueSoon = 0,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final int count;

  /// This group's overdue (red) / due-this-week (amber) care.
  final int overdue;
  final int dueSoon;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final enabled = count > 0 || selected;
    return Semantics(
      button: true,
      selected: selected,
      enabled: enabled,
      child: Opacity(
        opacity: enabled ? 1 : 0.45,
        child: Material(
          color: selected ? AppColors.white : Colors.transparent,
          elevation: selected ? 1 : 0,
          borderRadius: BorderRadius.circular(9),
          child: InkWell(
            borderRadius: BorderRadius.circular(9),
            onTap: enabled ? onTap : null,
            // Readable at full size: the words wrap to two lines rather
            // than shrink.
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 40),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Flexible(
                      child: Text(
                        '$label ($count)',
                        maxLines: 2,
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 13,
                          height: 1.2,
                          fontWeight: FontWeight.w600,
                          color: selected
                              ? AppColors.neutral900
                              : AppColors.neutral500,
                        ),
                      ),
                    ),
                    if (overdue > 0)
                      _countBadge(
                        overdue,
                        AppColors.red50,
                        AppColors.red700,
                        'overdue',
                      ),
                    if (dueSoon > 0)
                      _countBadge(
                        dueSoon,
                        AppColors.amber50,
                        AppColors.amber700,
                        'due',
                      ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

Widget _countBadge(int n, Color bg, Color fg, String kind) => Container(
  key: Key('vaxStatusCount-$kind'),
  margin: const EdgeInsets.only(left: 4),
  padding: const EdgeInsets.symmetric(horizontal: 5),
  constraints: const BoxConstraints(minWidth: 18),
  alignment: Alignment.center,
  // The same badges as Select Sow (and the legend).
  decoration: BoxDecoration(
    color: bg,
    borderRadius: BorderRadius.circular(999),
    border: Border.all(
      color: kind == 'overdue' ? AppColors.red200 : AppColors.amber200,
    ),
  ),
  child: Text(
    '$n',
    style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: fg),
  ),
);

/// Cycle switcher + the viewed cycle's gestation summary, merged into one
/// card: single-line cycle chips on top, then "Day X of N" with the week
/// pill and phase, a progress bar, and Bred / Due / Days-to-farrowing.
/// A history cycle shows its farrowing outcome instead.
class _CycleCard extends StatelessWidget {
  const _CycleCard({
    this.cycleLabel,
    required this.currentBreeding,
    required this.completedDesc,
    required this.cycleNumbers,
    required this.cycleId,
    required this.onSelect,
    required this.viewing,
    required this.isHistory,
    required this.readOnly,
    required this.info,
  });

  final Breeding? currentBreeding;
  final List<Breeding> completedDesc;
  final Map<String, int> cycleNumbers;
  final String cycleId;
  final ValueChanged<String> onSelect;
  final Breeding? viewing;
  final bool isHistory;
  final bool readOnly;
  final GestationInfo? info;

  /// "Cycle #2" — which cycle this is.
  final String? cycleLabel;

  @override
  Widget build(BuildContext context) {
    final b = viewing;
    final i = info;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (cycleLabel != null && b != null && i != null)
          Padding(
            key: const Key('vaxCycleCardLabel'),
            padding: const EdgeInsets.only(bottom: 6),
            child: Text(
              cycleLabel!,
              style: const TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w700,
                color: AppColors.neutral800,
              ),
            ),
          ),
        if (b != null && i != null)
          Padding(
            padding: EdgeInsets.zero,
            child: isHistory
                ? _HistorySummary(
                    breeding: b,
                    cycleNumber: cycleNumbers[b.id] ?? 0,
                    readOnly: readOnly,
                  )
                : _GestationSummary(
                    breeding: b,
                    info: i,
                    waitingCheck: !b.completed && !b.isConfirmed,
                  ),
          ),
      ],
    );
  }
}

/// Her cycles in one row: the current one green; the picked one gets a
/// green outline (same as Web).
class _CycleRow extends StatelessWidget {
  const _CycleRow({
    required this.chips,
    required this.selected,
    required this.onSelect,
  });

  final List<({String key, bool current, bool alert, String title, String sub})>
  chips;
  final String selected;
  final ValueChanged<String> onSelect;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, box) {
        // Two side by side; more scroll sideways.
        final w = chips.length <= 2
            ? (box.maxWidth - 8 * (chips.length - 1)) / chips.length
            : (box.maxWidth - 8) / 2.2;
        return SingleChildScrollView(
          key: const Key('vaxCycleRow'),
          scrollDirection: Axis.horizontal,
          child: IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final (i, c) in chips.indexed) ...[
                  if (i > 0) const SizedBox(width: 8),
                  SizedBox(width: w, child: _tile(c)),
                ],
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _tile(
    ({String key, bool current, bool alert, String title, String sub}) c,
  ) {
    final on = c.key == selected;
    return Material(
      color: on ? AppColors.emerald50 : AppColors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(
          color: on
              ? AppColors.emerald500
              : c.alert
              ? AppColors.red200
              : AppColors.neutral200,
          width: on ? 1.5 : 1,
        ),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: Key('vaxCycle-${c.key}'),
        onTap: () => onSelect(c.key),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(10, 8, 10, 8),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                children: [
                  if (c.current) ...[
                    Container(
                      width: 8,
                      height: 8,
                      decoration: const BoxDecoration(
                        color: AppColors.emerald500,
                        shape: BoxShape.circle,
                      ),
                    ),
                    const SizedBox(width: 6),
                  ],
                  Flexible(
                    child: Text(
                      c.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: c.current
                            ? AppColors.emerald700
                            : AppColors.neutral800,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 2),
              Text(
                c.sub,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: c.alert ? FontWeight.w600 : FontWeight.w400,
                  color: c.alert ? AppColors.red700 : AppColors.neutral500,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// "Viewing Cycle #1 (past) — view only  [← Back to current cycle]".
class _PastCycleStrip extends StatelessWidget {
  const _PastCycleStrip({
    required this.cycleNumber,
    required this.onBack,
    this.litterWeaning,
  });

  final int cycleNumber;
  final VoidCallback onBack;

  /// Her nursing litter's cycle: its piglet care is open until this day.
  final String? litterWeaning;

  @override
  Widget build(BuildContext context) {
    return Container(
      key: const Key('vaxPastCycleStrip'),
      padding: const EdgeInsets.fromLTRB(12, 10, 10, 10),
      decoration: BoxDecoration(
        color: AppColors.amber50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.amber200),
      ),
      child: Wrap(
        spacing: 8,
        runSpacing: 8,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              const LucideIcon(
                Lucide.rotateCcwClock,
                size: 16,
                color: AppColors.amber600,
              ),
              const SizedBox(width: 8),
              Flexible(
                child: Text(
                  context.t(
                    litterWeaning != null
                        ? 'vaxViewingLitterCycle'
                        : 'vaxViewingPastCycle',
                    {
                      'n': cycleNumber,
                      'date': litterWeaning == null
                          ? ''
                          : formatDate(litterWeaning),
                    },
                  ),
                  style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: AppColors.amber700,
                  ),
                ),
              ),
            ],
          ),
          OutlinedButton.icon(
            key: const Key('vaxBackToCurrent'),
            onPressed: onBack,
            icon: const LucideIcon(Lucide.arrowLeft, size: 14),
            label: Text(context.t('vaxBackToCurrentCycle')),
            style: OutlinedButton.styleFrom(
              foregroundColor: AppColors.amber700,
              backgroundColor: AppColors.white,
              side: const BorderSide(color: AppColors.amber200),
              visualDensity: VisualDensity.compact,
              textStyle: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

Color _phaseColor(GestationPhase phase) => switch (phase) {
  GestationPhase.before => AppColors.emerald700,
  GestationPhase.farrowing => AppColors.amber700,
  GestationPhase.overdue => AppColors.red700,
  _ => AppColors.neutral700,
};

class _GestationSummary extends StatelessWidget {
  const _GestationSummary({
    required this.breeding,
    required this.info,
    this.waitingCheck = false,
  });

  final Breeding breeding;
  final GestationInfo info;

  /// Bred, not confirmed yet: "Waiting for pregnancy check", not a stage.
  final bool waitingCheck;

  @override
  Widget build(BuildContext context) {
    final dtf = info.daysToFarrowing;
    final dtfText = dtf == null
        ? '—'
        : dtf > 0
        ? context.t('vaxDaysCountLabel', {'n': dtf})
        : dtf == 0
        ? context.t('vaxTodayExclaim')
        : context.t('vaxDaysOverdueLabel', {'n': -dtf});

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (waitingCheck)
          Row(
            key: const Key('vaxWaitingCheck'),
            children: [
              const LucideIcon(
                Lucide.hourglass,
                size: 16,
                color: AppColors.amber600,
              ),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  context.t('vaxCycleWaitingCheck'),
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                    color: AppColors.amber700,
                  ),
                ),
              ),
              Text(
                context.t('vaxDayN', {'n': info.gestationDay}),
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: AppColors.neutral500,
                ),
              ),
            ],
          )
        else ...[
          Row(
            children: [
              Expanded(
                child: Text(
                  context.t('dayOfTotalDays', {
                    'day': info.gestationDay,
                    'total': info.gestationLength,
                  }),
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                    color: AppColors.neutral900,
                  ),
                ),
              ),
              _Pill(
                text: context.t('weekOfTotalWeeks', {
                  'week': info.gestationWeek,
                  'total': totalGestationWeeks(info.gestationLength),
                }),
                fg: AppColors.emerald700,
                bg: AppColors.emerald50,
              ),
            ],
          ),
          const SizedBox(height: 8),
          _ProgressWithMarker(progress: info.progress),
        ],
        const SizedBox(height: 8),
        _StatStrip(
          stats: [
            (
              label: context.t('vaxBreedingDateLabel'),
              value: formatDate(breeding.breedingDate),
              color: null,
            ),
            (
              label: context.t('vaxExpFarrowingLabel'),
              value: formatDate(breeding.expectedFarrowingDate),
              color: null,
            ),
            (
              label: context.t('vaxDaysToFarrowingLabel'),
              value: dtfText,
              color: waitingCheck ? null : _phaseColor(info.phase),
            ),
          ],
        ),
      ],
    );
  }
}

/// Three numbers in one grey strip, each in its own cell.
class _StatStrip extends StatelessWidget {
  const _StatStrip({required this.stats});

  final List<({String label, String value, Color? color})> stats;

  @override
  Widget build(BuildContext context) {
    return Container(
      key: const Key('vaxStageStats'),
      padding: const EdgeInsets.symmetric(vertical: 6),
      decoration: BoxDecoration(
        color: AppColors.neutral50,
        borderRadius: BorderRadius.circular(10),
      ),
      child: Row(
        children: [
          for (final (i, s) in stats.indexed) ...[
            if (i > 0)
              Container(width: 1, height: 26, color: AppColors.neutral200),
            Expanded(
              child: _Stat(label: s.label, value: s.value, color: s.color),
            ),
          ],
        ],
      ),
    );
  }
}

/// Bred, not confirmed: care can't be planned yet — one line, and where to
/// check her (Sows in Gestation).
class _WaitingCheckNote extends StatelessWidget {
  const _WaitingCheckNote({super.key, this.onGo});

  /// Opens Sows in Gestation (the Owner); null for a caretaker.
  final VoidCallback? onGo;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
      decoration: BoxDecoration(
        color: AppColors.amber50,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppColors.amber200),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Padding(
            padding: EdgeInsets.only(top: 1),
            child: LucideIcon(
              Lucide.hourglass,
              size: 16,
              color: AppColors.amber600,
            ),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  context.t('vaxAwaitingConfirmationNote'),
                  style: const TextStyle(
                    fontSize: 13,
                    color: AppColors.amber800,
                  ),
                ),
                if (onGo != null)
                  InkWell(
                    key: const Key('vaxGoCheckHer'),
                    onTap: onGo,
                    child: Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Text(
                        '${context.t('vaxCheckHerLink')} ›',
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                          color: AppColors.amber800,
                        ),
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

class _HistorySummary extends StatelessWidget {
  const _HistorySummary({
    required this.breeding,
    required this.cycleNumber,
    required this.readOnly,
  });

  final Breeding breeding;
  final int cycleNumber;
  final bool readOnly;

  @override
  Widget build(BuildContext context) {
    final farrowed = (breeding.farrowingDate ?? '').isNotEmpty;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (readOnly) ...[
          Row(
            key: const Key('vaxHistoryReadOnlyBanner'),
            children: [
              const LucideIcon(
                Lucide.rotateCcwClock,
                size: 16,
                color: AppColors.amber600,
              ),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  context.t('vaxViewingHistoryCycleLabel', {'n': cycleNumber}),
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: AppColors.amber700,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
        ],
        _FieldGrid(
          columns: 3,
          fields: [
            (
              label: context.t('vaxBreedingDateLabel'),
              value: formatDate(breeding.breedingDate),
              color: null,
              strong: false,
            ),
            (
              label: context.t('vaxExpFarrowingLabel'),
              value: formatDate(breeding.expectedFarrowingDate),
              color: null,
              strong: false,
            ),
            if (farrowed) ...[
              (
                label: context.t('vaxActualFarrowingLabel'),
                value: formatDate(breeding.farrowingDate),
                color: AppColors.emerald700,
                strong: true,
              ),
              (
                label: context.t('vaxActualGestationLabel'),
                value: context.t('vaxDaysCountLabel', {
                  'n': vaxDaysBetween(
                    breeding.breedingDate,
                    breeding.farrowingDate!,
                  ),
                }),
                color: null,
                strong: false,
              ),
              (
                label: context.t('vaxBornAliveLabel'),
                value: '${breeding.bornAlive ?? '—'}',
                color: null,
                strong: false,
              ),
              (
                label: context.t('vaxTotalBornLabel'),
                value: '${breeding.totalBorn ?? '—'}',
                color: null,
                strong: false,
              ),
            ],
          ],
        ),
      ],
    );
  }
}

class _Pill extends StatelessWidget {
  const _Pill({required this.text, required this.fg, required this.bg});

  final String text;
  final Color fg;
  final Color bg;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        text,
        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: fg),
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat({required this.label, required this.value, this.color});

  final String label;
  final String value;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 4),
      child: Column(
        children: [
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 10, color: AppColors.neutral500),
          ),
          const SizedBox(height: 1),
          Text(
            value.isEmpty ? '—' : value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w700,
              color: color ?? AppColors.neutral800,
            ),
          ),
        ],
      ),
    );
  }
}

/// [columns]-wide key/value grid.
class _FieldGrid extends StatelessWidget {
  const _FieldGrid({required this.fields, this.columns = 2});

  final List<({String label, String value, Color? color, bool strong})> fields;
  final int columns;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        const gap = 10.0;
        final w = (constraints.maxWidth - gap * (columns - 1)) / columns;
        return Wrap(
          spacing: gap,
          runSpacing: 10,
          children: [
            for (final f in fields)
              SizedBox(
                width: w,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      f.label,
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.neutral500,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      f.value.isEmpty ? '—' : f.value,
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: f.strong
                            ? FontWeight.w700
                            : FontWeight.w600,
                        color: f.color ?? AppColors.neutral800,
                      ),
                    ),
                  ],
                ),
              ),
          ],
        );
      },
    );
  }
}

class _ProgressWithMarker extends StatelessWidget {
  const _ProgressWithMarker({
    required this.progress,
    this.color = AppColors.emerald500,
  });

  final int progress;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final fraction = (progress / 100).clamp(0.0, 1.0);
    return Semantics(
      label: context.t('vaxProgressGestationLabel', {'progress': progress}),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final w = constraints.maxWidth;
          const dot = 14.0;
          final left = (w * fraction - dot / 2).clamp(0.0, w - dot);
          return SizedBox(
            height: dot,
            child: Stack(
              alignment: Alignment.centerLeft,
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(999),
                  child: LinearProgressIndicator(
                    value: fraction,
                    minHeight: 8,
                    backgroundColor: AppColors.neutral100,
                    valueColor: AlwaysStoppedAnimation<Color>(color),
                  ),
                ),
                Positioned(
                  left: left,
                  child: Container(
                    width: dot,
                    height: dot,
                    decoration: BoxDecoration(
                      color: AppColors.white,
                      shape: BoxShape.circle,
                      border: Border.all(color: color, width: 2),
                    ),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

enum _NoticeTone { neutral, info, gestation, lactating }

/// "Other care" — a section's care that isn't on the schedule, with
/// "Record care given" for anyone who can edit the section.
class _OtherCare extends StatelessWidget {
  const _OtherCare({
    super.key,
    required this.sectionKey,
    required this.records,
    required this.editable,
    this.ended = false,
    this.onRecordDone,
    required this.canRecordGiven,
    this.waitsForFarrowing = false,
    required this.busyId,
    required this.onRecordGiven,
    required this.onComplete,
    required this.onUndo,
    required this.onEdit,
    required this.onDelete,
  });

  final String sectionKey;
  final List<VaccinationRecord> records;
  final bool editable;
  final bool ended;
  final void Function(VaccinationRecord)? onRecordDone;
  final bool canRecordGiven;

  /// Still pregnant: "You can record care given here once she farrows."
  final bool waitsForFarrowing;
  final String? busyId;
  final VoidCallback onRecordGiven;
  final void Function(VaccinationRecord) onComplete;
  final void Function(VaccinationRecord) onUndo;
  final void Function(VaccinationRecord) onEdit;
  final void Function(VaccinationRecord) onDelete;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 8, 10, 8),
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: AppColors.neutral100)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // One row: what it is, and Record care given beside it.
          Row(
            children: [
              Expanded(
                child: Text.rich(
                  TextSpan(
                    text: context.t('careOtherTitle').toUpperCase(),
                    children: [
                      TextSpan(
                        text: ' · ${context.t('careOtherHint')}',
                        style: const TextStyle(
                          fontWeight: FontWeight.w400,
                          letterSpacing: 0,
                        ),
                      ),
                    ],
                  ),
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.8,
                    color: AppColors.neutral400,
                  ),
                ),
              ),
              if (canRecordGiven) ...[
                const SizedBox(width: 8),
                SizedBox(
                  height: 30,
                  child: OutlinedButton.icon(
                    key: Key('vaxRecordGiven-$sectionKey'),
                    onPressed: onRecordGiven,
                    icon: const LucideIcon(Lucide.plus, size: 14),
                    label: Text(context.t('careRecordGivenButton')),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.emerald700,
                      side: const BorderSide(color: AppColors.emerald200),
                      padding: const EdgeInsets.symmetric(horizontal: 8),
                      minimumSize: const Size(0, 30),
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      textStyle: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ),
              ],
            ],
          ),
          if (records.isNotEmpty || waitsForFarrowing)
            const SizedBox(height: 6),
          // The button is right there — only say why it's missing.
          if (records.isEmpty && waitsForFarrowing)
            Text(
              context.t(
                waitsForFarrowing
                    ? 'careOtherAfterFarrowing'
                    : 'careOtherEmpty',
              ),
              key: Key('vaxOtherCareNote-$sectionKey'),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral400),
            ),
          for (final r in records)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: VaxHighlight.wrap(
                context,
                r.id,
                VaxRecordCard(
                  key: ValueKey(r.id),
                  record: r,
                  busy: busyId == r.id,
                  readOnly: !editable,
                  ended: ended,
                  onRecordDone: onRecordDone == null
                      ? null
                      : () => onRecordDone!(r),
                  onComplete: () => onComplete(r),
                  onUndo: () => onUndo(r),
                  onEdit: () => onEdit(r),
                  onDelete: () => onDelete(r),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _Notice extends StatelessWidget {
  const _Notice({
    super.key,
    required this.text,
    this.icon = Lucide.piggyBank,
    this.tone = _NoticeTone.neutral,
  });

  final String text;
  final LucideGlyph icon;
  final _NoticeTone tone;

  @override
  Widget build(BuildContext context) {
    final (bg, border, iconColor, textColor) = switch (tone) {
      _NoticeTone.info => (
        AppColors.blue50,
        AppColors.blue200,
        AppColors.blue600,
        AppColors.blue700,
      ),
      _NoticeTone.gestation => (
        AppColors.emerald50,
        AppColors.emerald100,
        AppColors.emerald600,
        AppColors.emerald700,
      ),
      _NoticeTone.lactating => (
        AppColors.pink50,
        AppColors.pink100,
        AppColors.pink700,
        AppColors.pink700,
      ),
      _NoticeTone.neutral => (
        AppColors.neutral50,
        AppColors.neutral200,
        AppColors.neutral400,
        AppColors.neutral600,
      ),
    };
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: border),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          LucideIcon(icon, size: 18, color: iconColor),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              text,
              style: TextStyle(fontSize: 13, height: 1.4, color: textColor),
            ),
          ),
        ],
      ),
    );
  }
}

class _EmptyCard extends StatelessWidget {
  const _EmptyCard({super.key, required this.message, this.title, this.icon});

  final String message;
  final String? title;
  final LucideGlyph? icon;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 16),
      child: Column(
        children: [
          if (icon != null) ...[
            LucideIcon(icon!, size: 32, color: AppColors.neutral300),
            const SizedBox(height: 8),
          ],
          if (title != null) ...[
            Text(
              title!,
              style: const TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w600,
                color: AppColors.neutral700,
              ),
            ),
            const SizedBox(height: 4),
          ],
          Text(
            message,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
          ),
        ],
      ),
    );
  }
}

class _StatusBox extends StatelessWidget {
  const _StatusBox({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Container(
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
            OutlinedButton(
              onPressed: onRetry,
              child: Text(context.t('tryAgain')),
            ),
          ],
        ),
      ),
    );
  }
}

/// Which plan to outline on this tab (opened from Tasks) — read by the
/// section lists without passing it through every widget.
class VaxHighlight extends InheritedWidget {
  const VaxHighlight({super.key, required this.recordId, required super.child});

  final String? recordId;

  /// [card] outlined (and scrolled into view) when it's the plan to outline.
  static Widget wrap(BuildContext context, String id, Widget card) {
    final wanted = context
        .dependOnInheritedWidgetOfExactType<VaxHighlight>()
        ?.recordId;
    // Also "what you just did" (added, changed, done) — see JustDone.
    return HighlightFrame(
      key: wanted == id ? Key('vaxHighlight-$id') : null,
      on: wanted == id,
      radius: 12,
      markKey: JustDone.record(id),
      child: card,
    );
  }

  @override
  bool updateShouldNotify(VaxHighlight old) => old.recordId != recordId;
}
