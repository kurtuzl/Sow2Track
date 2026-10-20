import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../breeding/sheets/edit_breeding_sheet.dart';
import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/gestation.dart';
import '../../core/pregnancy_check.dart';
import '../../pregnancy_check/assign_heat_check_sheet.dart';
import '../../pregnancy_check/pregnancy_check_panel.dart';
import '../../state/pregnancy_check_controller.dart';
import '../../i18n/t.dart';
import '../../models/boar.dart';
import '../../models/breeding.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/card_icon_button.dart';
import '../../shared/widgets/confirm_dialog.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/snack.dart';
import '../../state/auth_controller.dart';
import '../../state/boar_controller.dart';
import '../../sow_condition/vaccination/farrowing_day_plan.dart';
import '../../state/breeding_controller.dart';
import '../../state/caretaker_controller.dart';
import '../../models/caretaker.dart';
import '../../state/vaccination_controller.dart';
import '../../state/task_controller.dart';
import '../../tasks/sheets/edit_task_sheet.dart';
import 'delete_breeding_flow.dart';
import 'previous_plan_sheet.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/highlight_frame.dart';

/// Figma `Home.tsx` "Awaiting Confirmation" card: pending → Confirm Pregnant /
/// Unsuccessful; unsuccessful → Rebreed Sow (inline form).
class AwaitingConfirmationCard extends StatefulWidget {
  const AwaitingConfirmationCard({super.key, required this.breeding});

  final Breeding breeding;

  @override
  State<AwaitingConfirmationCard> createState() =>
      _AwaitingConfirmationCardState();
}

class _AwaitingConfirmationCardState extends State<AwaitingConfirmationCard> {
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    // Boars power the Rebreed picker.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      context.read<BoarController>().ensureLoaded();
      _checks(context, listen: false)?.ensureLoaded();
    });
  }

  /// The farm's heat checks — absent (null) where no provider exists.
  static PregnancyCheckController? _checks(
    BuildContext context, {
    bool listen = true,
  }) {
    try {
      return listen
          ? context.watch<PregnancyCheckController>()
          : context.read<PregnancyCheckController>();
    } on ProviderNotFoundException {
      return null;
    }
  }

  Future<bool> _recordCheck(
    PregnancyCheckController checks,
    HeatCheckInput input,
  ) async {
    try {
      await checks.record(
        b.id,
        method: input.method,
        result: input.result,
        checkDate: input.checkDate,
        notes: input.notes,
      );
      if (mounted) {
        showSnack(context, context.tRead('heatCheckSaved'));
        JustDone.mark([JustDone.sow(b.sowId)], context.tRead('flashSaved'));
      }
      return true;
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
      return false;
    }
  }

  Future<void> _deleteCheck(
    PregnancyCheckController checks,
    PregnancyCheck check,
  ) async {
    final ok = await showConfirmDialog(
      context,
      icon: Lucide.trash2,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: context.tRead('removeHeatCheck'),
      message:
          '${context.tRead('heatCheckDayLine', {'day': check.day})} · ${context.tRead(checkResultKeys[check.result] ?? 'heatResultNoHeatShort')}',
      confirmLabel: context.tRead('delete'),
      confirmColor: AppColors.red600,
    );
    if (!ok || !mounted) return;
    try {
      await checks.remove(check.id);
      if (mounted) showSnack(context, context.tRead('heatCheckDeleted'));
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    }
  }

  /// Confirm: always one short question — what happens next, and how sure
  /// the checks are (none yet / only the 1st / they disagree).
  Future<bool> _okToConfirm(
    List<PregnancyCheck> thisAttempt,
    bool showingChecks,
  ) async {
    final today = todayString();
    final status = statusOfChecks(b.breedingDate, thisAttempt, today);
    String short(String iso) =>
        context.fmtDateRead(iso).replaceFirst(RegExp(r',? \d{4}$'), '');
    final note = !showingChecks
        ? null
        : thisAttempt.isEmpty
        ? context.tRead('confirmWithoutCheckBody', {'sow': b.sowNumber})
        : checksDisagree([
            for (final c in thisAttempt)
              (checkDate: c.checkDate, result: c.result, createdAt: c.createdAt),
          ])
        ? context.tRead('heatMeaningDisagree')
        : const {'waiting-second', 'second-due', 'second-missed'}.contains(status.phase)
        ? context.tRead('confirmAfterFirstNote', {
            'date': short(status.windows.second.from),
          })
        : null;
    return showConfirmDialog(
      context,
      icon: Lucide.circleCheck,
      iconColor: AppColors.emerald600,
      iconBackground: AppColors.emerald100,
      title: context.tRead('confirmDialogTitle', {'sow': b.sowNumber}),
      message: context.tRead('confirmDialogBody', {
        'date': context.fmtDateRead(b.expectedFarrowingDate),
      }),
      confirmLabel: context.tRead('confirmPregnant'),
      confirmColor: AppColors.emerald600,
      extra: note == null
          ? null
          : Container(
              key: const Key('confirmNote'),
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              decoration: BoxDecoration(
                color: AppColors.amber50,
                borderRadius: BorderRadius.circular(8),
              ),
              child: Text(
                note,
                style: const TextStyle(fontSize: 12, color: AppColors.amber800),
              ),
            ),
    );
  }

  /// Not pregnant: asked first, with why. Null on cancel.
  Future<String?> _askNotPregnant(bool heatSeen) async {
    final reason = ValueNotifier<String>(heatSeen ? 'heat-seen' : 'other');
    final ok = await showConfirmDialog(
      context,
      icon: Lucide.circleX,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: context.tRead('notPregnantTitle', {'sow': b.sowNumber}),
      message: context.tRead('notPregnantBody'),
      confirmLabel: context.tRead('notPregnantButton'),
      confirmColor: AppColors.red600,
      extra: _NotPregnantReason(reason: reason),
    );
    final picked = reason.value;
    reason.dispose();
    return ok ? picked : null;
  }

  /// Not pregnant → Needs Rebreeding, with Undo right after.
  Future<void> _markNotPregnant(BreedingController c, String reason) async {
    setState(() => _busy = true);
    try {
      await c.markUnsuccessful(b.id, reason: reason);
      if (!mounted) return;
      setState(() => _busy = false);
      final id = b.id;
      final sowKey = JustDone.sow(b.sowId);
      final moved = context.tRead('flashMovedHere');
      JustDone.mark([sowKey], moved);
      showSnack(
        context,
        context.tRead('breedingMarkedNotPregnant', {'sow': b.sowNumber}),
        actionLabel: context.tRead('undoAction'),
        onAction: () => c.undoUnsuccessful(id).then((_) => JustDone.mark([sowKey], moved)).catchError((_) {}),
      );
    } catch (error) {
      if (mounted) {
        setState(() => _busy = false);
        showSnack(context, describeError(error), isError: true);
      }
    }
  }

  Breeding get b => widget.breeding;

  /// The breeding date hasn't arrived yet (Philippine time) — a pregnancy
  /// can't be confirmed before it (the server rejects it too).
  bool get _breedingInFuture => b.breedingDate.compareTo(todayString()) > 0;

  /// Nobody can tell before the first heat check (Day 18).
  bool get _confirmTooEarly =>
      !_breedingInFuture &&
      todayString().compareTo(confirmFromDate(b.breedingDate)) < 0;
  bool get _isUnsuccessful => b.pregnancyStatus == Breeding.statusUnsuccessful;

  /// The unsuccessful attempt's date — the rebreed date can't precede it,
  /// and the return-to-heat count starts from it.
  String get _failedAttemptDate =>
      _lost?.lostDate ??
      (b.breedingAttempts.isNotEmpty
          ? b.breedingAttempts.last.date
          : b.breedingDate);

  /// A lost pregnancy (rebreeding guidance counts from when it was lost).
  BreedingAttempt? get _lost {
    if (!_isUnsuccessful || b.breedingAttempts.isEmpty) return null;
    final last = b.breedingAttempts.last;
    return last.lostDate != null ? last : null;
  }

  /// Rebreed form in a bottom sheet (same as Web's modal) — the card never
  /// grows. The sheet returns the chosen date + boar; null on cancel.
  Future<void> _openRebreedSheet() async {
    final c = context.read<BreedingController>();
    final okMessage = context.tRead('rebreedingRecordedAwaitingConfirmation');
    final result = await showAppBottomSheet<({String date, String? boarId})>(
      context,
      title: '${context.tRead('rebreedSow')} · ${b.sowNumber}',
      child: _RebreedSheet(breeding: b, failedAttemptDate: _failedAttemptDate),
    );
    if (result == null || !mounted) return;
    await _run(
      () => c.rebreed(b.id, breedingDate: result.date, boarId: result.boarId),
      okMessage,
    );
  }

  Future<void> _run(Future<void> Function() action, String okMessage) async {
    setState(() => _busy = true);
    try {
      await action();
      if (!mounted) return;
      setState(() => _busy = false);
      showSnack(context, okMessage);
      // Confirmed or bred again: she's in another list now, outlined there.
      JustDone.mark([JustDone.sow(b.sowId)], context.tRead('flashMovedHere'));
    } catch (error) {
      if (mounted) {
        setState(() => _busy = false);
        showSnack(context, describeError(error), isError: true);
      }
    }
  }

  /// Quick "Delete?" when nothing is recorded on it (e.g. no heat check
  /// yet); else the same warning + code as deleting a sow.
  Future<void> _delete() => deleteBreedingFromCard(context, b);

  @override
  Widget build(BuildContext context) {
    final c = context.read<BreedingController>();
    final attempts = b.breedingAttempts.length;
    // Guided pregnancy check (pending only).
    final checks = _checks(context);
    final showChecks = checks != null && !_isUnsuccessful && !_breedingInFuture;
    final thisAttempt = checks == null
        ? const <PregnancyCheck>[]
        : attemptChecks(checks.checks, b.id, b.breedingDate);
    final suggestion = showChecks
        ? statusOfChecks(b.breedingDate, thisAttempt, todayString()).suggestion
        : null;

    // Any active caretaker on the farm can be given her check ("Give to
    // caretaker" — no sow assignment).
    final hasCaretaker =
        context.watch<CaretakerController?>()?.caretakers.any(
          (ct) => ct.status == CaretakerStatus.active,
        ) ??
        false;

    // Same look as the Sows & Boars card: a strip in her stage's colour
    // (amber waiting, red unsuccessful).
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            key: const Key('awaitingCardStrip'),
            height: 4,
            width: double.infinity,
            color: _isUnsuccessful ? AppColors.red600 : AppColors.amber500,
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            b.sowNumber,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w600,
                              color: AppColors.neutral900,
                            ),
                          ),
                          Text(
                            '${b.breed.isEmpty ? '—' : b.breed}'
                            '${attempts > 1 ? ' · ${context.t('attemptNumber', {'n': attempts})}' : ''}',
                            key: const Key('awaitingCardSubtitle'),
                            style: const TextStyle(
                              fontSize: 14,
                              color: AppColors.neutral500,
                            ),
                          ),
                          if (_isUnsuccessful)
                            Padding(
                              padding: const EdgeInsets.only(top: 4),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const LucideIcon(
                                    Lucide.circleX,
                                    size: 14,
                                    color: AppColors.red600,
                                  ),
                                  const SizedBox(width: 4),
                                  Flexible(
                                    child: Text(
                                      context.t('breedingUnsuccessful'),
                                      style: const TextStyle(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w600,
                                        color: AppColors.red700,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                        ],
                      ),
                    ),
                    CardIconButton(
                      icon: Lucide.pencil,
                      onPressed: _busy
                          ? null
                          : () => openEditBreedingSheet(context, b),
                    ),
                    CardIconButton(
                      icon: Lucide.trash2,
                      onPressed: _busy ? null : _delete,
                    ),
                  ],
                ),
                // With the heat check box, the bred date sits in it.
                if (!showChecks) ...[
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      const LucideIcon(
                        Lucide.calendar,
                        size: 16,
                        color: AppColors.neutral600,
                      ),
                      const SizedBox(width: 8),
                      // Wraps on a small phone instead of running off the edge.
                      Expanded(
                        child: Text(
                          context.t('bredOn', {
                            'date': context.fmtDate(b.breedingDate),
                          }),
                          style: const TextStyle(
                            fontSize: 14,
                            color: AppColors.neutral600,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
                if (b.boarId.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(
                    context.t('boarLabel', {
                      'name': context.watch<BoarController>().labelFor(
                        b.boarId,
                      ),
                    }),
                    style: const TextStyle(
                      fontSize: 14,
                      color: AppColors.neutral500,
                    ),
                  ),
                ],
                // At-a-glance return-to-heat status (counted to today).
                if (_lost != null) ...[
                  const SizedBox(height: 8),
                  Container(
                    key: const Key('cardLostChip'),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 3,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.red50,
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(color: AppColors.red200),
                    ),
                    child: Text(
                      context.t('pregnancyLostChip', {
                        'date': context.fmtDate(_lost!.lostDate),
                        'reason':
                            context.t(
                              lostReasonKeys[_lost!.lostReason] ??
                                  'lostReasonOther',
                            ) +
                            (_lost!.lostNote != null
                                ? ': ${_lost!.lostNote}'
                                : ''),
                      }),
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w500,
                        color: AppColors.red700,
                      ),
                    ),
                  ),
                ] else if (_isUnsuccessful) ...[
                  const SizedBox(height: 8),
                  _CardHeatChip(failedAttemptDate: _failedAttemptDate),
                ],
                if (showChecks)
                  PregnancyCheckPanel(
                    breeding: b,
                    checks: checks.forBreeding(b.id),
                    currentUid: context.read<AuthController>().user?.uid,
                    onRecord: (input) => _recordCheck(checks, input),
                    onDelete: (check) => _deleteCheck(checks, check),
                    remindersOn: checks.remindersOn,
                    reminderHour: checks.reminderHour,
                    openTask: checks.openTaskFor(b.sowId),
                    hasCaretaker: hasCaretaker,
                    // "Give to caretaker": a Heat Check task for the caretaker picked.
                    onAssign: () async {
                      await openAssignHeatCheckSheet(
                        context,
                        breeding: b,
                        checks: checks.forBreeding(b.id),
                      );
                      // Shows her new task instead of Assign.
                      await checks.ensureLoaded(force: true);
                    },
                    // "Change" her task: who does it, or when — no second task.
                    onChangeTask: () async {
                      final open = checks.openTaskFor(b.sowId);
                      final tasks = context.read<TaskController?>();
                      if (open == null || tasks == null) return;
                      // Yours, or a caretaker's (kept in a separate list).
                      await Future.wait([
                        tasks.load(silent: true),
                        tasks.loadCaretakerManagement(silent: true),
                      ]);
                      final task = [
                        ...tasks.tasks,
                        ...tasks.caretakerManagementTasks,
                      ].where((t) => t.id == open.taskId).firstOrNull;
                      if (!context.mounted) return;
                      if (task != null) await openEditTaskSheet(context, task);
                      await checks.ensureLoaded(force: true);
                    },
                  ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
            child: _isUnsuccessful
                ? _FullButton(
                    label: context.t('rebreedSow'),
                    icon: Lucide.refreshCw,
                    onPressed: _busy ? null : _openRebreedSheet,
                  )
                : Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (!_confirmTooEarly &&
                          showChecks &&
                          thisAttempt.isEmpty) ...[
                        Text(
                          context.t('noHeatCheckYet'),
                          key: const Key('noHeatCheckYet'),
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.amber700,
                          ),
                        ),
                        const SizedBox(height: 8),
                      ],
                      if (_confirmTooEarly) ...[
                        Text(
                          context.t('confirmFromDay', {
                            'date': context.fmtDate(
                              confirmFromDate(b.breedingDate),
                            ),
                          }),
                          key: const Key('confirmFromDay'),
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.amber700,
                          ),
                        ),
                        const SizedBox(height: 8),
                      ],
                      if (_breedingInFuture) ...[
                        Text(
                          context.t('confirmAvailableFrom', {
                            'date': context.fmtDate(b.breedingDate),
                          }),
                          key: const Key('confirmAvailableFrom'),
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.amber700,
                          ),
                        ),
                        const SizedBox(height: 8),
                      ],
                      Row(
                        children: [
                          Expanded(
                            child: _FullButton(
                              label: context.t('confirmPregnant'),
                              icon: Lucide.circleCheck,
                              // Outline until the checks say she can be confirmed.
                              outlined: showChecks && suggestion != 'confirm',
                              onPressed:
                                  _busy || _breedingInFuture || _confirmTooEarly
                                  ? null
                                  : () async {
                                      if (!await _okToConfirm(
                                            thisAttempt,
                                            showChecks,
                                          ) ||
                                          !context.mounted) {
                                        return;
                                      }
                                      // Confirming plans "Transfer to
                                      // Farrowing Pen" on the server — reload
                                      // the plans so the card shows it.
                                      final vax =
                                          readVaxController<
                                            VaccinationController
                                          >(context);
                                      // This card leaves Awaiting once she's
                                      // confirmed — open the offer from the
                                      // app's own navigator instead.
                                      final navContext = Navigator.of(
                                        context,
                                        rootNavigator: true,
                                      ).context;
                                      await _run(
                                        () async {
                                          await c.confirmPregnancy(b.id);
                                          await vax?.load(silent: true);
                                          if (vax is! MyVaccinationController) {
                                            await vax?.loadPreviousPlans();
                                          }
                                        },
                                        context.tRead('pregnancyConfirmedFor', {
                                          'sow': b.sowNumber,
                                        }),
                                      );
                                      // Her plan from last farrowing, offered
                                      // right away (all ticked, one tap).
                                      final plan =
                                          vax is MyVaccinationController
                                          ? null
                                          : vax?.previousPlanFor(b.id);
                                      if (plan != null &&
                                          vax != null &&
                                          navContext.mounted) {
                                        await openUsePreviousPlanSheet(
                                          navContext,
                                          vax: vax,
                                          breeding: b,
                                          plan: plan,
                                        );
                                      }
                                    },
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: _FullButton(
                              key: const Key('notPregnantButton'),
                              label: context.t('notPregnantButton'),
                              icon: Lucide.circleX,
                              danger: true,
                              // A check saw heat: Not pregnant is suggested.
                              emphasized: suggestion == 'unsuccessful',
                              // From Day 18 too — earlier only once heat
                              // was recorded (nobody can tell before).
                              onPressed:
                                  _busy ||
                                      _breedingInFuture ||
                                      (_confirmTooEarly &&
                                          !heatRecorded(thisAttempt))
                                  ? null
                                  : () async {
                                      final reason = await _askNotPregnant(
                                        heatRecorded(thisAttempt),
                                      );
                                      if (reason == null || !context.mounted) {
                                        return;
                                      }
                                      await _markNotPregnant(c, reason);
                                    },
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
          ),
        ],
      ),
    );
  }
}

class _FullButton extends StatelessWidget {
  const _FullButton({
    super.key,
    required this.label,
    required this.icon,
    required this.onPressed,
    this.danger = false,
    this.emphasized = false,
    this.outlined = false,
  });

  final bool outlined;

  final String label;
  final LucideGlyph icon;
  final VoidCallback? onPressed;
  final bool danger;
  final bool emphasized;

  @override
  Widget build(BuildContext context) {
    if (outlined && !danger) {
      return OutlinedButton.icon(
        key: const Key('confirmOutlined'),
        style: OutlinedButton.styleFrom(
          foregroundColor: AppColors.emerald700,
          side: const BorderSide(color: AppColors.emerald600, width: 1.5),
          minimumSize: const Size.fromHeight(44),
          textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
        ),
        onPressed: onPressed,
        icon: LucideIcon(icon, size: 16),
        label: FittedBox(
          fit: BoxFit.scaleDown,
          child: Text(label, maxLines: 1),
        ),
      );
    }
    if (danger && emphasized) {
      return ElevatedButton.icon(
        key: const Key('unsuccessfulSuggested'),
        style: ElevatedButton.styleFrom(
          backgroundColor: AppColors.red600,
          foregroundColor: AppColors.white,
          minimumSize: const Size.fromHeight(44),
          textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
        ),
        onPressed: onPressed,
        icon: LucideIcon(icon, size: 16),
        label: FittedBox(
          fit: BoxFit.scaleDown,
          child: Text(label, maxLines: 1),
        ),
      );
    }
    if (danger) {
      return OutlinedButton.icon(
        style: OutlinedButton.styleFrom(
          foregroundColor: AppColors.red700,
          backgroundColor: AppColors.red50,
          side: const BorderSide(color: AppColors.red200),
          minimumSize: const Size.fromHeight(44),
          textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
        ),
        onPressed: onPressed,
        icon: LucideIcon(icon, size: 16),
        label: FittedBox(
          fit: BoxFit.scaleDown,
          child: Text(label, maxLines: 1),
        ),
      );
    }
    return ElevatedButton.icon(
      style: ElevatedButton.styleFrom(
        minimumSize: const Size.fromHeight(44),
        textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
      ),
      onPressed: onPressed,
      icon: LucideIcon(icon, size: 16),
      label: FittedBox(fit: BoxFit.scaleDown, child: Text(label, maxLines: 1)),
    );
  }
}

class _RebreedForm extends StatelessWidget {
  const _RebreedForm({
    required this.boars,
    required this.currentBoarLabel,
    required this.selectedBoarId,
    required this.date,
    required this.minDate,
    required this.busy,
    required this.onBoar,
    required this.onDate,
    required this.onConfirm,
    required this.onCancel,
  });

  final List<Boar> boars;

  /// The previous attempt's boar — named in the "Same as before" option.
  final String? currentBoarLabel;
  final String? selectedBoarId;
  final String date;

  /// The unsuccessful attempt's date — the new attempt can't precede it.
  final String minDate;
  final bool busy;
  final ValueChanged<String?> onBoar;
  final ValueChanged<String> onDate;
  final VoidCallback onConfirm;
  final VoidCallback onCancel;

  @override
  Widget build(BuildContext context) {
    final sameAsBefore = currentBoarLabel != null
        ? context.t('sameAsBeforeWithBoar', {'name': currentBoarLabel!})
        : context.t('sameAsBefore');
    return SizedBox(
      width: double.infinity,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.t('enterNewBreedingDetails'),
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w500,
              color: AppColors.neutral700,
            ),
          ),
          const SizedBox(height: 12),
          DateField(
            label: context.t('newBreedingDate'),
            value: date,
            enabled: !busy,
            minDate: minDate,
            maxDate: todayString(),
            onChanged: onDate,
          ),
          const SizedBox(height: 10),
          _HeatGuidance(failedAttemptDate: minDate, selectedDate: date),
          const SizedBox(height: 12),
          Text(
            context.t('boarOptional'),
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w500,
              color: AppColors.neutral700,
            ),
          ),
          const SizedBox(height: 6),
          DropdownButtonFormField<String?>(
            initialValue: selectedBoarId,
            isExpanded: true,
            decoration: InputDecoration(hintText: sameAsBefore),
            items: [
              DropdownMenuItem<String?>(
                value: null,
                child: Text(sameAsBefore, key: const Key('sameAsBeforeOption')),
              ),
              for (final b in boars)
                DropdownMenuItem<String?>(
                  value: b.id,
                  child: Text(
                    '${b.boarNumber} — ${b.breed}',
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
            ],
            onChanged: busy ? null : onBoar,
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    minimumSize: const Size.fromHeight(44),
                  ),
                  onPressed: busy ? null : onConfirm,
                  child: Text(context.t('confirmRebreed')),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton(
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size.fromHeight(44),
                  ),
                  onPressed: busy ? null : onCancel,
                  child: Text(context.t('cancel')),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// Rebreed-form guidance under the date field — informational only, it never
/// blocks a date. Two different values, shown separately (same as Web):
///  * the SELECTED rebreeding date's gap from the unsuccessful attempt
///    (amber when earlier than the usual 18–24 day window), and
///  * the return-to-heat guide: days elapsed from the unsuccessful attempt
///    to TODAY (Philippine time) with a status chip, the expected 18–24 day
///    window, a 0 → 24 day timeline (window highlighted, dot = today) and a
///    status message.
class _HeatGuidance extends StatelessWidget {
  const _HeatGuidance({
    required this.failedAttemptDate,
    required this.selectedDate,
  });

  final String failedAttemptDate;
  final String selectedDate;

  static const double _dot = 14;
  static const double _windowStartFraction =
      returnToHeatMinDays / returnToHeatMaxDays;

  @override
  Widget build(BuildContext context) {
    final language = context.watch<AuthController>().language;
    final from = parseDate(failedAttemptDate);
    final to = parseDate(selectedDate);
    final gap = from == null || to == null
        ? null
        : calendarDaysBetween(from, to);
    final early = gap != null && gap >= 0 && gap < returnToHeatMinDays;
    final gapText = gap == null || gap < 0
        ? null
        : gap == 0
        ? context.t('rebreedGapSameDay')
        : gap == 1
        ? context.t('rebreedGapOneDay')
        : context.t('rebreedGapDays', {'n': gap});

    final heat = returnToHeatStatus(failedAttemptDate);
    final (
      Color tone,
      Color soft,
      Color softBorder,
      Color softText,
      String chipKey,
      String messageKey,
    ) = switch (heat.phase) {
      ReturnToHeatPhase.before => (
        AppColors.blue600,
        AppColors.blue50,
        AppColors.blue200,
        AppColors.blue800,
        'heatChipBefore',
        'heatPhaseBefore',
      ),
      ReturnToHeatPhase.window => (
        AppColors.emerald600,
        AppColors.emerald50,
        AppColors.emerald200,
        AppColors.emerald800,
        'heatChipWindow',
        'heatPhaseWindow',
      ),
      ReturnToHeatPhase.beyond => (
        AppColors.amber600,
        AppColors.amber50,
        AppColors.amber200,
        AppColors.amber900,
        'heatChipBeyond',
        'heatPhaseBeyond',
      ),
    };
    const muted = TextStyle(fontSize: 12, color: AppColors.neutral500);
    final gapColor = early ? AppColors.amber700 : AppColors.neutral500;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (gapText != null) ...[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.only(top: 1),
                child: LucideIcon(
                  Lucide.calendarCheck,
                  size: 14,
                  color: gapColor,
                ),
              ),
              const SizedBox(width: 6),
              Expanded(
                child: Text.rich(
                  TextSpan(
                    children: [
                      TextSpan(
                        text: '${context.t('selectedRebreedDateLabel')}: ',
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                      TextSpan(text: gapText),
                    ],
                  ),
                  key: const Key('rebreedGap'),
                  style: TextStyle(fontSize: 12, color: gapColor),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
        ],
        Container(
          key: const Key('rebreedHeatInfo'),
          width: double.infinity,
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: AppColors.white,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppColors.neutral200),
            boxShadow: const [
              BoxShadow(
                color: Color(0x0A000000),
                blurRadius: 3,
                offset: Offset(0, 1),
              ),
            ],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Title + status chip.
              Row(
                children: [
                  const LucideIcon(
                    Lucide.info,
                    size: 16,
                    color: AppColors.neutral400,
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      context.t('heatIndicatorTitle'),
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: AppColors.neutral700,
                      ),
                    ),
                  ),
                  Container(
                    key: const Key('heatChip'),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 2,
                    ),
                    decoration: BoxDecoration(
                      color: soft,
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(color: softBorder),
                    ),
                    child: Text(
                      context.t(chipKey),
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                        color: tone,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              // Big day count + expected window.
              Wrap(
                spacing: 24,
                runSpacing: 10,
                crossAxisAlignment: WrapCrossAlignment.end,
                children: [
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text.rich(
                        TextSpan(
                          children: [
                            TextSpan(
                              text: context.t('heatDayValue', {
                                'day': heat.daysElapsed,
                              }),
                              style: TextStyle(
                                fontSize: 24,
                                fontWeight: FontWeight.w700,
                                color: tone,
                              ),
                            ),
                            const TextSpan(text: ' '),
                            TextSpan(
                              text: context.t('heatOfWindow'),
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w500,
                                color: AppColors.neutral500,
                              ),
                            ),
                          ],
                        ),
                        key: const Key('heatDay'),
                      ),
                      const SizedBox(height: 4),
                      Text(context.t('heatDaysSinceLabel'), style: muted),
                    ],
                  ),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(context.t('heatExpectedLabel'), style: muted),
                      const SizedBox(height: 2),
                      Text(
                        '${formatReadableDate(heat.windowStart, language)} – '
                        '${formatReadableDate(heat.windowEnd, language)}',
                        key: const Key('heatWindow'),
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w600,
                          color: AppColors.neutral800,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
              const SizedBox(height: 16),
              // Timeline 0 → 24 days: window highlighted, dot = today.
              LayoutBuilder(
                builder: (context, constraints) {
                  final w = constraints.maxWidth;
                  final fill = w * heat.progress / 100;
                  final dotLeft = (fill - _dot / 2).clamp(0.0, w - _dot);
                  return Column(
                    children: [
                      SizedBox(
                        height: _dot,
                        child: Stack(
                          alignment: Alignment.centerLeft,
                          children: [
                            Container(
                              height: 8,
                              decoration: BoxDecoration(
                                color: AppColors.neutral100,
                                borderRadius: BorderRadius.circular(999),
                              ),
                            ),
                            Positioned(
                              left: w * _windowStartFraction,
                              right: 0,
                              child: Container(
                                height: 8,
                                decoration: const BoxDecoration(
                                  color: AppColors.emerald100,
                                  borderRadius: BorderRadius.horizontal(
                                    right: Radius.circular(999),
                                  ),
                                ),
                              ),
                            ),
                            Container(
                              key: const Key('heatProgress'),
                              width: fill,
                              height: 8,
                              decoration: BoxDecoration(
                                color: tone,
                                borderRadius: BorderRadius.circular(999),
                              ),
                            ),
                            Positioned(
                              left: dotLeft,
                              child: Container(
                                width: _dot,
                                height: _dot,
                                decoration: BoxDecoration(
                                  color: tone,
                                  shape: BoxShape.circle,
                                  border: Border.all(
                                    color: AppColors.white,
                                    width: 2,
                                  ),
                                  boxShadow: const [
                                    BoxShadow(
                                      color: Color(0x26000000),
                                      blurRadius: 3,
                                      offset: Offset(0, 1),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 4),
                      SizedBox(
                        height: 14,
                        child: Stack(
                          children: [
                            const Positioned(
                              left: 0,
                              child: Text(
                                '0',
                                style: TextStyle(
                                  fontSize: 11,
                                  color: AppColors.neutral400,
                                ),
                              ),
                            ),
                            Positioned(
                              left: w * _windowStartFraction - 7,
                              child: const Text(
                                '18',
                                style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w500,
                                  color: AppColors.emerald600,
                                ),
                              ),
                            ),
                            const Positioned(
                              right: 0,
                              child: Text(
                                '24',
                                style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w500,
                                  color: AppColors.emerald600,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  );
                },
              ),
              const SizedBox(height: 10),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 8,
                ),
                decoration: BoxDecoration(
                  color: soft,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  context.t(messageKey),
                  key: const Key('heatStatus'),
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w500,
                    color: softText,
                  ),
                ),
              ),
              const SizedBox(height: 8),
              Text(
                context.t('rebreedHeatInfo'),
                style: const TextStyle(
                  fontSize: 11,
                  height: 1.4,
                  color: AppColors.neutral400,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// Holds the rebreed form's state inside the bottom sheet; pops the chosen
/// date + boar on Confirm Rebreed, or nothing on Cancel.
class _RebreedSheet extends StatefulWidget {
  const _RebreedSheet({
    required this.breeding,
    required this.failedAttemptDate,
  });

  final Breeding breeding;
  final String failedAttemptDate;

  @override
  State<_RebreedSheet> createState() => _RebreedSheetState();
}

class _RebreedSheetState extends State<_RebreedSheet> {
  String _date = todayString();
  String? _boarId;

  @override
  Widget build(BuildContext context) {
    final boars = context.watch<BoarController>();
    final boarId = widget.breeding.boarId;
    return _RebreedForm(
      boars: boars.activeBoars,
      currentBoarLabel: boarId.isEmpty ? null : boars.labelFor(boarId),
      selectedBoarId: _boarId,
      date: _date,
      minDate: widget.failedAttemptDate,
      busy: false,
      onBoar: (v) => setState(() => _boarId = v),
      onDate: (v) => setState(() => _date = v),
      onConfirm: () =>
          Navigator.of(context).pop((date: _date, boarId: _boarId)),
      onCancel: () => Navigator.of(context).pop(),
    );
  }
}

/// "Day N · Before window / In heat window / Past window" on a closed
/// unsuccessful card — same as Web's card chip.
class _CardHeatChip extends StatelessWidget {
  const _CardHeatChip({required this.failedAttemptDate});

  final String failedAttemptDate;

  @override
  Widget build(BuildContext context) {
    final heat = returnToHeatStatus(failedAttemptDate);
    final (
      Color fg,
      Color bg,
      Color border,
      String chipKey,
    ) = switch (heat.phase) {
      ReturnToHeatPhase.before => (
        AppColors.blue700,
        AppColors.blue50,
        AppColors.blue200,
        'heatChipBefore',
      ),
      ReturnToHeatPhase.window => (
        AppColors.emerald700,
        AppColors.emerald50,
        AppColors.emerald200,
        'heatChipWindow',
      ),
      ReturnToHeatPhase.beyond => (
        AppColors.amber700,
        AppColors.amber50,
        AppColors.amber200,
        'heatChipBeyond',
      ),
    };
    return Container(
      key: const Key('cardHeatChip'),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: border),
      ),
      child: Text(
        '${context.t('heatDayValue', {'day': heat.daysElapsed})} · ${context.t(chipKey)}',
        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: fg),
      ),
    );
  }
}

/// "Why?" in the Not pregnant question: heat seen / another reason.
class _NotPregnantReason extends StatelessWidget {
  const _NotPregnantReason({required this.reason});

  final ValueNotifier<String> reason;

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<String>(
      valueListenable: reason,
      builder: (context, value, _) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.t('notPregnantWhy'),
            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.neutral700),
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final (v, key) in const [('heat-seen', 'notPregnantReasonHeat'), ('other', 'notPregnantReasonOther')])
                ChoiceChip(
                  key: Key('notPregnantReason-$v'),
                  label: Text(context.t(key)),
                  selected: value == v,
                  onSelected: (_) => reason.value = v,
                  selectedColor: AppColors.red50,
                  side: BorderSide(color: value == v ? AppColors.red200 : AppColors.neutral200),
                  labelStyle: TextStyle(fontSize: 13, color: value == v ? AppColors.red700 : AppColors.neutral700),
                  showCheckmark: false,
                ),
            ],
          ),
        ],
      ),
    );
  }
}
