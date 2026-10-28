import '../../pregnancy_check/heat_check_sheet.dart' show heatCheckErrorText;
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../breeding/sheets/edit_breeding_sheet.dart';
import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/gestation.dart';
import '../../core/vaccination_timeline.dart' show vaxAddDays;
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
import 'sow_died_link.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../breeding/widgets/breeding_form_parts.dart';
import '../../shared/widgets/highlight_frame.dart';

/// Figma `Home.tsx` "Awaiting Confirmation" card: pending → Confirm Pregnant /
/// Unsuccessful; unsuccessful → Rebreed Sow (inline form).
class AwaitingConfirmationCard extends StatefulWidget {
  const AwaitingConfirmationCard({
    super.key,
    required this.breeding,
    this.showSowDied = false,
  });

  final Breeding breeding;

  /// "Sow died?" under her buttons (the Owner's Sow in Gestation).
  final bool showSowDied;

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
      final saved = await checks.record(
        b.id,
        method: input.method,
        result: input.result,
        checkDate: input.checkDate,
        notes: input.notes,
      );
      if (mounted) {
        showSnack(
          context,
          context.tRead('heatCheckSaved'),
          actionLabel: context.tRead('heatUndoShort'),
          onAction: () => _undoCheck(checks, saved.id),
        );
        JustDone.mark([JustDone.sow(b.sowId)], context.tRead('flashSaved'));
      }
      return true;
    } catch (error) {
      if (mounted) showSnack(context, heatCheckErrorText(context, error), isError: true);
      return false;
    }
  }

  /// Undo right after saving: the check goes (and her task opens again).
  Future<void> _undoCheck(PregnancyCheckController checks, String id) async {
    try {
      await checks.remove(id);
      if (mounted) showSnack(context, context.tRead('heatUndone'));
    } catch (error) {
      if (mounted) showSnack(context, heatCheckErrorText(context, error), isError: true);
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
    // Heat was seen (the app says not pregnant): warn, in red.
    PregnancyCheck? heatSeen;
    if (status.phase == 'heat-seen') {
      for (final c in thisAttempt.reversed) {
        if (c.notPregnantSign) {
          heatSeen = c;
          break;
        }
      }
    }
    final note = !showingChecks
        ? null
        : thisAttempt.isEmpty
        ? context.tRead('confirmWithoutCheckBody', {'sow': b.sowNumber})
        : checksDisagree([
            for (final c in thisAttempt)
              (
                checkDate: c.checkDate,
                result: c.result,
                createdAt: c.createdAt,
              ),
          ])
        ? context.tRead('heatMeaningDisagree')
        : const {
            'waiting-second',
            'second-due',
            'second-missed',
          }.contains(status.phase)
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
      extra: note == null && heatSeen == null
          ? null
          : Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (heatSeen != null)
                  Container(
                    key: const Key('confirmHeatSeen'),
                    margin: EdgeInsets.only(bottom: note == null ? 0 : 8),
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                    decoration: BoxDecoration(
                      color: AppColors.red50,
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: AppColors.red200),
                    ),
                    child: Text(
                      context.tRead('confirmHeatSeenWarning', {
                        'date': short(heatSeen.checkDate),
                        'name': heatSeen.checkedByName,
                      }),
                      style: const TextStyle(fontSize: 12, color: AppColors.red700),
                    ),
                  ),
                if (note != null)
                  Container(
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
              ],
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
        onAction: () => c
            .undoUnsuccessful(id)
            .then((_) => JustDone.mark([sowKey], moved))
            .catchError((_) {}),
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

  /// Lost because she came back into heat: she was in heat the day it was
  /// noticed. Same as Web.
  bool get _seenInHeat => _lost?.lostReason == 'returned-to-heat';

  /// Rebreed form in a bottom sheet (same as Web's modal) — the card never
  /// grows. The sheet returns the chosen date + boar; null on cancel.
  Future<void> _openRebreedSheet() async {
    final c = context.read<BreedingController>();
    final okMessage = context.tRead('rebreedingRecordedAwaitingConfirmation');
    final result = await showAppBottomSheet<({String date, String? boarId})>(
      context,
      title: context.tRead('rebreedTitle', {'sow': b.sowNumber}),
      child: _RebreedSheet(
        breeding: b,
        failedAttemptDate: _failedAttemptDate,
        lost: _lost != null,
        seenInHeat: _seenInHeat,
      ),
    );
    if (result == null || !mounted) return;
    await _run(
      () => c.rebreed(b.id, breedingDate: result.date, boarId: result.boarId),
      okMessage,
    );
  }

  /// [undo] / [undone]: Undo on the message (it takes the save back).
  Future<void> _run(
    Future<void> Function() action,
    String okMessage, {
    Future<void> Function()? undo,
    String? undone,
  }) async {
    // Taken now: she may leave this list (and this card) on save.
    final overlay = Overlay.of(context, rootOverlay: true);
    final moved = context.tRead('flashMovedHere');
    final undoLabel = context.tRead('undoAction');
    final sowKey = JustDone.sow(b.sowId);
    setState(() => _busy = true);
    try {
      await action();
      if (mounted) setState(() => _busy = false);
      showSnackIn(
        overlay,
        okMessage,
        actionLabel: undo == null ? null : undoLabel,
        long: undo != null,
        onAction: undo == null
            ? null
            : () => undo()
                  .then((_) {
                    if (undone != null) showSnackIn(overlay, undone);
                    JustDone.mark([sowKey], moved);
                  })
                  .catchError((Object error) {
                    showSnackIn(overlay, describeError(error), tone: SnackTone.error);
                  }),
      );
      // Confirmed or bred again: she's in another list now, outlined there.
      JustDone.mark([sowKey], moved);
      if (!mounted) return;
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

  /// "Mar 19" — a date without its year.
  String _short(BuildContext context, String iso) =>
      context.fmtDate(iso).replaceFirst(RegExp(r',? \d{4}$'), '');

  /// The one red line: lost (date · why) or not pregnant.
  String _statusLine(BuildContext context) {
    final lost = _lost;
    if (lost == null) return context.t('cardNotPregnant');
    return context.t('cardLostLine', {
      'date': _short(context, lost.lostDate ?? ''),
      'reason':
          context.t(lostReasonKeys[lost.lostReason] ?? 'lostReasonOther') +
          (lost.lostNote != null ? ': ${lost.lostNote}' : ''),
    });
  }

  Widget _heatBox(BuildContext context) {
    // Came back into heat: "In heat now" that day, then her next heat in
    // about 3 weeks — not "too early" 18 days later. Same as Web.
    if (_seenInHeat) {
      final seen = _short(context, _failedAttemptDate);
      final now = todayString().compareTo(_failedAttemptDate) <= 0;
      return RebreedHeatBox(
        phase: now ? ReturnToHeatPhase.window : ReturnToHeatPhase.before,
        title: now
            ? context.t('heatSeenNowTitle', {'date': seen})
            : context.t('heatSeenTitle', {'date': seen}),
        body: now
            ? context.t('heatSeenNowBody')
            : context.t('heatSeenNextBody', {
                'date': _short(context, vaxAddDays(_failedAttemptDate, 21)),
              }),
      );
    }
    final heat = returnToHeatStatus(_failedAttemptDate);
    final from = _short(context, heat.windowStart);
    final to = _short(context, heat.windowEnd);
    final today = parseDate(todayString());
    final start = parseDate(heat.windowStart);
    final toGo = today == null || start == null
        ? 0
        : calendarDaysBetween(today, start);
    return RebreedHeatBox(
      phase: heat.phase,
      title: switch (heat.phase) {
        ReturnToHeatPhase.window => context.t('heatNowTitle'),
        ReturnToHeatPhase.before => context.t('heatSoonTitle', {
          'from': from,
          'to': to,
        }),
        ReturnToHeatPhase.beyond => context.t('heatPastTitle'),
      },
      body: switch (heat.phase) {
        ReturnToHeatPhase.window => context.t('heatNowBody', {
          'from': from,
          'to': to,
        }),
        ReturnToHeatPhase.before =>
          toGo == 1
              ? context.t('heatSoonBodyOne')
              : context.t('heatSoonBody', {'n': toGo}),
        ReturnToHeatPhase.beyond => context.t('heatPastBody', {
          'from': from,
          'to': to,
        }),
      },
    );
  }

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
            height: _isUnsuccessful ? 3 : 4,
            width: double.infinity,
            color: _isUnsuccessful ? AppColors.red500 : AppColors.amber500,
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
                            // With the heat check box, her bred date sits up here.
                            '${showChecks ? ' · ${context.t('sowCardBredOn', {'date': context.fmtDate(b.breedingDate).replaceFirst(RegExp(r',? \d{4}$'), '')})}' : ''}'
                            // Needs rebreeding: when and with which boar, up here too.
                            '${_isUnsuccessful ? ' · ${context.t('sowCardBredOn', {'date': context.fmtDate(b.breedingDate)})}${b.boarId.isEmpty ? '' : ' · ${context.watch<BoarController>().labelFor(b.boarId)}'}' : ''}'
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
                                      _statusLine(context),
                                      key: const Key('cardStatusLine'),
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
                    // Not pregnant: nothing left to fix — Rebreed is the
                    // next step (Delete stays for a real mistake).
                    if (!_isUnsuccessful)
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
                if (!showChecks && !_isUnsuccessful) ...[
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
                if (b.boarId.isNotEmpty && !_isUnsuccessful) ...[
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
                // Her heat days (counted to today): now / coming / passed.
                if (_isUnsuccessful) ...[
                  const SizedBox(height: 12),
                  _heatBox(context),
                ],
                if (showChecks)
                  PregnancyCheckPanel(
                    breeding: b,
                    bredInHeader: true,
                    checks: checks.forBreeding(b.id),
                    currentUid: context.read<AuthController>().user?.uid,
                    onRecord: (input) => _recordCheck(checks, input),
                    onDelete: (check) => _deleteCheck(checks, check),
                    // Your own check within 5 minutes: one tap, no question.
                    onUndo: (check) => _undoCheck(checks, check.id),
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
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
            _isUnsuccessful
                ? _FullButton(
                    label: context.t('rebreedTitle', {'sow': b.sowNumber}),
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
                                        undo: () async {
                                          await c.undoConfirm(b.id);
                                          await vax?.load(silent: true);
                                        },
                                        undone: context.tRead('confirmUndone'),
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
                if (widget.showSowDied) SowDiedLink(sowId: b.sowId),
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
    required this.breed,
    required this.lost,
    this.seenInHeat = false,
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

  final String breed;

  /// The pregnancy was lost (the heat days count from that day).
  final bool lost;

  /// Lost because she came back into heat: in heat on [minDate] itself.
  final bool seenInHeat;
  final List<Boar> boars;

  /// The previous attempt's boar — named in the "Same as before" option.
  final String? currentBoarLabel;
  final String? selectedBoarId;
  final String date;

  /// The unsuccessful attempt's date — the new attempt can't precede it, and
  /// her 18–24 heat days count from it.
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
    String short(String iso) =>
        context.fmtDate(iso).replaceFirst(RegExp(r',? \d{4}$'), '');
    // Her heat days, and where the picked date falls — guidance only, it
    // never blocks a date (same as before).
    final heat = returnToHeatStatus(minDate);
    final from = parseDate(minDate);
    final to = parseDate(date);
    final gap = from == null || to == null
        ? null
        : calendarDaysBetween(from, to);
    final early =
        !seenInHeat && gap != null && gap >= 0 && gap < returnToHeatMinDays;
    final inHeat =
        !seenInHeat &&
        gap != null &&
        gap >= returnToHeatMinDays &&
        gap <= returnToHeatMaxDays;
    const label = TextStyle(
      fontSize: 13,
      fontWeight: FontWeight.w600,
      color: AppColors.neutral700,
    );
    return SizedBox(
      width: double.infinity,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (breed.isNotEmpty) ...[
            BreedingSubtitle(breed),
            const SizedBox(height: 12),
          ],
          BreedingInfoLine(
            seenInHeat
                ? context.t('rebreedSeenInHeat', {
                    'date': short(minDate),
                    'next': short(vaxAddDays(minDate, 21)),
                  })
                : '${context.t(lost ? 'rebreedLostOn' : 'rebreedLastBredOn', {'date': short(minDate)})} '
                      '${context.t('rebreedHeatLine', {'from': short(heat.windowStart), 'to': short(heat.windowEnd)})}',
            key: const Key('rebreedHeatInfo'),
          ),
          const SizedBox(height: 14),
          DateField(
            label: context.t('bredAgainOn'),
            value: date,
            enabled: !busy,
            minDate: minDate,
            maxDate: todayString(),
            onChanged: onDate,
          ),
          if (early)
            BreedingDateNote(
              context.t('rebreedEarlyNote', {'from': short(heat.windowStart)}),
              key: const Key('rebreedGap'),
              tone: BreedingNoteTone.warn,
            )
          else if (inHeat)
            BreedingDateNote(
              context.t('rebreedInHeatDays'),
              key: const Key('rebreedGap'),
              tone: BreedingNoteTone.ok,
            )
          else if (seenInHeat && date == minDate)
            BreedingDateNote(
              context.t('rebreedSeenThatDay'),
              key: const Key('rebreedGap'),
              tone: BreedingNoteTone.ok,
            ),
          const SizedBox(height: 14),
          Text(context.t('boar'), style: label),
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
          const SizedBox(height: 18),
          BreedingButtons(
            saveLabel: context.t('saveBreeding'),
            saving: busy,
            onSave: onConfirm,
            onCancel: onCancel,
          ),
        ],
      ),
    );
  }
}

/// Holds the rebreed form's state inside the bottom sheet; pops the chosen
/// date + boar on Confirm Rebreed, or nothing on Cancel.
/// "Rebreed her" from the question after Mark as lost: her Rebreed sheet,
/// the same as the Rebreed button on her card. Same as Web.
Future<void> openRebreedFor(BuildContext context, Breeding b) async {
  final c = context.read<BreedingController>();
  final okMessage = context.tRead('rebreedingRecordedAwaitingConfirmation');
  final movedTag = context.tRead('flashMovedHere');
  final last = b.breedingAttempts.isNotEmpty ? b.breedingAttempts.last : null;
  final lost = last?.lostDate != null ? last : null;
  final failed = lost?.lostDate ?? last?.date ?? b.breedingDate;
  final result = await showAppBottomSheet<({String date, String? boarId})>(
    context,
    title: context.tRead('rebreedTitle', {'sow': b.sowNumber}),
    child: _RebreedSheet(
      breeding: b,
      failedAttemptDate: failed,
      lost: lost != null,
      seenInHeat: lost?.lostReason == 'returned-to-heat',
    ),
  );
  if (result == null || !context.mounted) return;
  try {
    await c.rebreed(b.id, breedingDate: result.date, boarId: result.boarId);
    if (!context.mounted) return;
    showSnack(context, okMessage);
    JustDone.mark([JustDone.sow(b.sowId)], movedTag);
  } catch (error) {
    if (context.mounted) showSnack(context, describeError(error), isError: true);
  }
}

class _RebreedSheet extends StatefulWidget {
  const _RebreedSheet({
    required this.breeding,
    required this.failedAttemptDate,
    required this.lost,
    this.seenInHeat = false,
  });

  final Breeding breeding;
  final String failedAttemptDate;
  final bool lost;
  final bool seenInHeat;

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
      breed: widget.breeding.breed,
      lost: widget.lost,
      seenInHeat: widget.seenInHeat,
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
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: AppColors.neutral700,
            ),
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final (v, key) in const [
                ('heat-seen', 'notPregnantReasonHeat'),
                ('other', 'notPregnantReasonOther'),
              ])
                ChoiceChip(
                  key: Key('notPregnantReason-$v'),
                  label: Text(context.t(key)),
                  selected: value == v,
                  onSelected: (_) => reason.value = v,
                  selectedColor: AppColors.red50,
                  side: BorderSide(
                    color: value == v ? AppColors.red200 : AppColors.neutral200,
                  ),
                  labelStyle: TextStyle(
                    fontSize: 13,
                    color: value == v ? AppColors.red700 : AppColors.neutral700,
                  ),
                  showCheckmark: false,
                ),
            ],
          ),
        ],
      ),
    );
  }
}
