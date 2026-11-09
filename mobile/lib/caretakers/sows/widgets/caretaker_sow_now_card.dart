import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/app_colors.dart';
import '../../../core/care_summary.dart';
import '../../../core/date_utils.dart';
import '../../../core/errors.dart';
import '../../../core/gestation.dart';
import '../../../core/pregnancy_check.dart';
import '../../../core/vaccination_timeline.dart';
import '../../../home/widgets/litter_end_words.dart';
import '../../../home/widgets/weaning_handler_line.dart' show weaningPlanOf;
import '../../../i18n/t.dart';
import '../../../models/breeding.dart';
import '../../../models/sow.dart';
import '../../../models/vaccination_record.dart';
import '../../../pregnancy_check/pregnancy_decision.dart';
import '../../../pregnancy_check/record_heat_check.dart';
import '../../../shared/widgets/confirm_dialog.dart';
import '../../../shared/widgets/highlight_frame.dart' show JustDone;
import '../../../shared/widgets/lucide_icons.dart';
import '../../../shared/widgets/snack.dart';
import '../../../sow/widgets/sow_now_card.dart';
import '../../../state/auth_controller.dart';
import '../../../state/my_caretaker_controller.dart';
import '../../../state/my_home_controller.dart';
import '../../../state/pregnancy_check_controller.dart';
import '../../home/widgets/caretaker_farrowing_action.dart';
import '../../home/widgets/caretaker_farrowing_result_sheet.dart';

/// The caretaker's sow page: the same Now card as the Owner's, from their
/// side — names ("You", "Kurt", "The farm owner"), no Owner controls, and
/// only what they may do: record a heat check (always), decide her pregnancy
/// (with the Owner's "Decide Pregnancy"), record the farrowing given to them.
class CaretakerSowNowCard extends StatefulWidget {
  const CaretakerSowNowCard({
    super.key,
    required this.sow,
    required this.history,
    required this.care,
  });

  final Sow sow;

  /// Her breedings (all cycles).
  final List<Breeding> history;

  /// Her care records (all cycles).
  final List<VaccinationRecord> care;

  @override
  State<CaretakerSowNowCard> createState() => _CaretakerSowNowCardState();
}

class _CaretakerSowNowCardState extends State<CaretakerSowNowCard> {
  bool _busy = false;

  String _short(String iso) =>
      context.fmtDate(iso).replaceFirst(RegExp(r',? \d{4}$'), '');
  String _upper(String text) =>
      text.isEmpty ? text : text[0].toUpperCase() + text.substring(1);
  String _inDays(int n) => n > 1
      ? context.t('nowInDays', {'n': n})
      : n == 1
      ? context.t('nowInOneDay')
      : n == 0
      ? context.t('nowToday')
      : context.t('nowDaysAgo', {'n': -n});

  /// Who does it, from their side: "You", the other caretaker, or the Owner.
  String _who(String? assignedTo, String? name, String? me) =>
      assignedTo == null
      ? context.t('heatWhoOwner')
      : assignedTo == me
      ? context.t('heatWhoNobody')
      : ((name ?? '').isEmpty ? context.t('caretakerRoleWord') : name!);

  /// Confirm / Not pregnant (with the Owner's "Decide Pregnancy"), with Undo
  /// (their own, within 5 minutes). Same as their Home card.
  Future<void> _decide(
    MyPregnancyCheckController checks,
    Breeding b, {
    required bool confirmed,
  }) async {
    final home = context.read<MyHomeController>();
    final overlay = Overlay.of(context, rootOverlay: true);
    final ok = confirmed
        ? context.tRead('pregnancyConfirmedFor', {'sow': b.sowNumber})
        : context.tRead('markedUnsuccessfulFor', {'sow': b.sowNumber});
    final undoLabel = context.tRead('undoAction');
    final undone = context.tRead('confirmUndone');
    final sowKey = JustDone.sow(b.sowId);
    final moved = context.tRead('flashMovedHere');
    setState(() => _busy = true);
    try {
      await checks.decide(b.id, confirmed: confirmed);
      await home.load(silent: true);
      showSnackIn(
        overlay,
        ok,
        actionLabel: undoLabel,
        long: true,
        onAction: () => checks
            .undoDecide(b.id, confirmed: confirmed)
            .then((_) => home.load(silent: true))
            .then((_) {
              showSnackIn(overlay, undone);
              JustDone.mark([sowKey], moved);
            })
            .catchError((Object error) {
              showSnackIn(overlay, describeError(error), tone: SnackTone.error);
            }),
      );
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final today = todayString();
    final stage = sowStageOf(widget.history, today);
    final look = nowLooks[stage]!;
    final home = context.watch<MyHomeController>();
    final me = context.watch<MyCaretakerController?>()?.record;
    Breeding? active;
    for (final b in widget.history) {
      if (!b.completed) {
        active = b;
        break;
      }
    }
    String? headline;
    String? subline;
    final body = <Widget>[];

    if (stage == SowStage.gestation && active != null) {
      final b = active;
      final day = home.gestationDay(b);
      final items = [
        for (final i in careItemsOf(widget.care, b, today))
          if (i.group == CareGroup.before) i,
      ];
      final counts = careCountsOf(items);
      final open = [
        for (final i in items)
          if (!i.record.completed && i.status.kind != VaxStatusKind.missed) i,
      ]..sort((x, y) => (x.date ?? '9999').compareTo(y.date ?? '9999'));
      final next = open.firstOrNull;
      final farrower = b.farrowingCaretakerId == null
          ? context.t('heatWhoOwner')
          : b.farrowingCaretakerId == me?.id
          ? context.t('heatWhoNobody')
          : (b.farrowingCaretakerName ?? context.t('caretakerRoleWord'));
      final nextWho = next == null
          ? null
          : next.record.task != null
          ? (next.record.task!.assignedTo == me?.id
                ? context.t('heatWhoNobody')
                : context.t('penOtherDoesShort', {
                    'name':
                        next.record.task!.assigneeName ??
                        context.t('caretakerRoleWord'),
                  }))
          : context.t('penOwnerDoesShort');
      headline = context.t('dayXofY', {'day': day, 'total': b.gestationDays});
      subline =
          '${_upper(context.t('nowFarrowsOn', {'date': context.fmtDate(b.expectedFarrowingDate)}))} · ${_inDays(vaxDaysBetween(today, b.expectedFarrowingDate))}';
      body.addAll([
        NowBar(percent: home.progressPercent(b) / 100, color: look.bar),
        NowWhoLine(
          key: const Key('ctNowFarrowsHer'),
          label: context.t('farrowingWhoLabel'),
          name: farrower,
        ),
        NowCell(
          key: const Key('ctNowNextCare'),
          label: context.t('nowNextCare'),
          value: next == null
              ? context.t(
                  counts.total > 0 ? 'nowAllCareDone' : 'nowNonePlanned',
                )
              : next.date == null
              ? next.record.name
              : '${next.record.name} · ${_short(next.date!)}',
          sub: next == null ? null : nextWho,
        ),
        CaretakerFarrowingAction(
          breeding: b,
          onFarrowed: () => openCaretakerFarrowingResultSheet(context, b),
        ),
      ]);
    } else if (stage == SowStage.awaiting && active != null) {
      final b = active;
      final checksC = watchPregnancyChecks<MyPregnancyCheckController>(context);
      final mine = attemptChecks(
        checksC?.checks ?? const [],
        b.id,
        b.breedingDate,
      );
      final status = statusOfChecks(b.breedingDate, mine, today);
      final rows = checkRowsOf(status, mine);
      final phase = checkPhaseDisplay[status.phase];
      final nextFrom = status.phase == 'before-first'
          ? status.windows.first.from
          : status.windows.second.from;
      final block = recordBlockOf(status);
      final saw = sawHeatOf(b.breedingDate, mine, today);
      final canDecide = me?.canDecidePregnancy ?? false;
      final inFuture = b.breedingDate.compareTo(today) > 0;
      final tooEarly =
          !inFuture && today.compareTo(confirmFromDate(b.breedingDate)) < 0;
      final task = checksC?.openTaskFor(b.sowId);
      final myTask = task != null && task.assignedTo == me?.id;
      final late = task != null && task.dueDate.compareTo(today) < 0
          ? vaxDaysBetween(task.dueDate, today)
          : 0;
      final name = _who(task?.assignedTo, task?.assigneeName, me?.id);
      final uid = context.read<AuthController>().user?.uid;
      // Their own task: its reminder; else whose the reminders are.
      final reminder = myTask
          ? (late > 0
                ? null
                : context.t('heatTaskReminderLine', {
                    'date': _short(task.dueDate),
                    'time': formatTimeString12h(task.dueTime ?? '09:00'),
                  }))
          : task == null
          ? context.t('heatRemindersGoToOwner')
          : context.t('heatRemindersGoTo', {'name': name});
      headline = context.t('nowDay', {'day': status.day});
      subline = phase == null
          ? null
          : context.t(phase.key, {'date': _short(nextFrom)});
      body.addAll([
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (final row in rows) ...[
              if (row.round == 2) const SizedBox(width: 8),
              Expanded(
                child: NowCell(
                  key: Key('ctNowHeatRound${row.round}'),
                  tone: row.kind == 'done'
                      ? (row.bad ? NowTone.bad : NowTone.good)
                      : NowTone.plain,
                  label: context.t(
                    row.round == 1 ? 'heatRowFirst' : 'heatRowSecond',
                  ),
                  value: row.kind == 'done'
                      ? context.t(row.doneKey!, {'day': row.day})
                      : context.t(switch (row.kind) {
                          'upcoming' => 'heatRowUpcoming',
                          'due' => 'heatRowDue',
                          'missed' => 'heatRowMissed',
                          _ => 'heatRowNotNeeded',
                        }),
                  sub: row.kind == 'done'
                      ? [
                          for (final c in mine)
                            if (row.round == 1
                                ? c.day < secondWindowFrom
                                : c.day >= secondWindowFrom)
                              c.checkedByUid != null && c.checkedByUid == uid
                                  ? '${_short(c.checkDate)} ${context.t('heatCheckByYou')}'
                                  : '${_short(c.checkDate)} ${context.t('heatCheckByLine', {'name': c.checkedByName})}',
                        ].join(' · ')
                      : '${_short(row.window.from)} – ${_short(row.window.to)}',
                ),
              ),
            ],
          ],
        ),
        NowWhoLine(
          key: const Key('ctNowChecksHer'),
          label: context.t('nowChecksHer'),
          name: task == null
              ? name
              : context.t(
                  late > 1
                      ? 'heatWhoLate'
                      : late == 1
                      ? 'heatWhoLateOne'
                      : 'heatWhoLine',
                  {'name': name, 'date': _short(task.dueDate), 'n': late},
                ),
          nameColor: late > 0
              ? AppColors.red700
              : (myTask ? AppColors.emerald700 : null),
        ),
        if (reminder != null)
          Text(
            reminder,
            key: const Key('ctNowReminder'),
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
        if (canDecide) ...[
          NowBigButton(
            key: const Key('ctNowConfirm'),
            label: context.t('confirmPregnant'),
            kind: NowButtonKind.outline,
            onPressed: _busy || inFuture || tooEarly || checksC == null
                ? null
                : () async {
                    if (!await askConfirmPregnant(context, b, mine, true) ||
                        !context.mounted) {
                      return;
                    }
                    await _decide(checksC, b, confirmed: true);
                  },
          ),
          NowBigButton(
            key: const Key('ctNowNotPregnant'),
            label: context.t('notPregnantButton'),
            kind: NowButtonKind.danger,
            onPressed:
                _busy ||
                    inFuture ||
                    (tooEarly && !heatRecorded(mine)) ||
                    checksC == null
                ? null
                : () async {
                    final ok = await showConfirmDialog(
                      context,
                      icon: Lucide.circleX,
                      iconColor: AppColors.red600,
                      iconBackground: AppColors.red100,
                      title: context.tRead('notPregnantTitle', {
                        'sow': b.sowNumber,
                      }),
                      message: context.tRead('notPregnantBody'),
                      confirmLabel: context.tRead('notPregnantButton'),
                      confirmColor: AppColors.red600,
                    );
                    if (!ok || !context.mounted) return;
                    await _decide(checksC, b, confirmed: false);
                  },
          ),
        ],
        NowBigButton(
          key: const Key('ctNowRecordHeat'),
          label: block?.key == 'recordAvailableFrom' && block!.date != null
              ? context.t('nowRecordFrom', {'date': _short(block.date!)})
              : context.t('recordHeatCheck'),
          kind: canDecide ? NowButtonKind.ghost : NowButtonKind.primary,
          onPressed: _busy || recordButtonOff(status) || checksC == null
              ? null
              : () => recordHeatCheckFor(context, breeding: b, checks: checksC),
        ),
        Wrap(
          spacing: 12,
          runSpacing: 4,
          alignment: WrapAlignment.center,
          children: [
            if (saw != null && checksC != null)
              InkWell(
                key: const Key('ctNowSawHeat'),
                onTap: () =>
                    recordHeatCheckFor(context, breeding: b, checks: checksC),
                child: Text(
                  context.t('sawHeatButton'),
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: AppColors.red700,
                  ),
                ),
              ),
            if (block != null && block.key != 'recordAvailableFrom')
              Text(
                context.t(block.key),
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.neutral500,
                ),
              ),
            if (!canDecide)
              Text(
                context.t('heatOwnerDecides'),
                key: const Key('ctNowOwnerDecides'),
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.neutral500,
                ),
              ),
          ],
        ),
      ]);
    } else if (stage == SowStage.lactating) {
      final farrowed = sowLifecycleOf(widget.history, today).breeding;
      final lactation = lactationOf(widget.history, today);
      if (farrowed != null &&
          (farrowed.farrowingDate ?? '').isNotEmpty &&
          lactation != null) {
        final diff = farrowed.actualGestationDays == null
            ? 0
            : farrowed.actualGestationDays! - farrowed.gestationDays;
        final plan = weaningPlanOf(widget.care, farrowed.id);
        final task =
            plan != null &&
                !plan.completed &&
                plan.task != null &&
                !plan.task!.completed
            ? plan.task
            : null;
        final weaner = _who(task?.assignedTo, task?.assigneeName, me?.id);
        headline = context.t('nowNursing', {
          'day': lactation.day,
          'total': lactation.total,
        });
        subline =
            '${_upper(context.t('nowWeaningOn', {'date': context.fmtDate(lactation.weaningDate)}))} · ${_inDays(vaxDaysBetween(today, lactation.weaningDate))}';
        body.addAll([
          NowBar(
            percent: lactation.total == 0 ? 0 : lactation.day / lactation.total,
            color: look.bar,
          ),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: NowCell(
                  key: const Key('ctNowLitter'),
                  label: context.t('nowLitter'),
                  value: context.t('factBornAlive', {
                    'n': farrowed.bornAlive ?? 0,
                  }),
                  sub:
                      '${_short(farrowed.farrowingDate!)} · ${diff > 0
                          ? context.t('nowDaysLate', {'n': diff})
                          : diff < 0
                          ? context.t('nowDaysEarly', {'n': -diff})
                          : context.t('nowOnTime')}',
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: NowCell(
                  key: const Key('ctNowWeansHer'),
                  label: context.t('nowWeansHer'),
                  value: weaner,
                  sub: task == null
                      ? context.t('weaningOwnerRecordsLine', {
                          'date': _short(lactation.weaningDate),
                        })
                      : context.t('weaningRecordsLine', {
                          'name': weaner,
                          'date': _short(lactation.weaningDate),
                        }),
                ),
              ),
            ],
          ),
        ]);
      }
    } else if (stage == SowStage.none) {
      // Open: ready to breed, and why her last cycle ended. The Owner records
      // the new breeding (nothing for a caretaker to do here).
      final failed =
          active != null &&
              active.pregnancyStatus == Breeding.statusUnsuccessful
          ? active
          : null;
      final done = [
        for (final b in widget.history)
          if (b.completed && (b.farrowingDate ?? '').isNotEmpty) b,
      ]..sort((a, b) => b.farrowingDate!.compareTo(a.farrowingDate!));
      final lastDone = done.firstOrNull;
      final lastAttempt = failed == null || failed.breedingAttempts.isEmpty
          ? null
          : failed.breedingAttempts.last;
      final since = failed != null
          ? (lastAttempt?.lostDate ??
                failed.decidedBy?.at?.substring(0, 10) ??
                failed.breedingDate)
          : (lastDone?.weanedOn ??
                lastDone?.farrowingDate ??
                (widget.sow.createdAt == null
                    ? today
                    : dateString(widget.sow.createdAt!)));
      final openDays = vaxDaysBetween(since, today);
      headline = context.t('nowReadyToBreed');
      subline = _upper(
        context.t('nowOpenSince', {
          'date': _short(since),
          'n': openDays < 0 ? 0 : openDays,
        }),
      );
      body.addAll([
        if (failed != null)
          NowCell(
            key: const Key('ctNowLastCycle'),
            tone: NowTone.bad,
            label: context.t('nowLastCycle'),
            value: lastAttempt?.lostDate != null
                ? context.t('nowLostDay', {
                    'n': checkDayOf(lastAttempt!.date, lastAttempt.lostDate!),
                  })
                : context.t('nowNotPregnant'),
            sub: lastAttempt?.lostDate != null
                ? '${context.t(lostReasonKeys[lastAttempt!.lostReason] ?? 'lostReasonOther')} · ${_short(lastAttempt.lostDate!)}'
                : context.t('nowBredTick', {
                    'date': _short(failed.breedingDate),
                  }),
          )
        else
          NowCell(
            key: const Key('ctNowLastCycle'),
            label: context.t('nowLastCycle'),
            value: lastDone == null
                ? context.t('nowNotBredYet')
                : (lastDone.weanedOn ?? '').isNotEmpty
                ? context.t('nowWeaned', {'date': _short(lastDone.weanedOn!)})
                : context.t('nowFarrowedTick', {
                    'date': _short(lastDone.farrowingDate!),
                  }),
            sub: lastDone == null ? null : litterEndDetails(context, lastDone),
          ),
      ]);
    }

    if (headline == null) return const SizedBox.shrink();
    return NowCardFrame(
      stage: stage,
      headline: headline,
      subline: subline,
      body: body,
      frameKey: const Key('caretakerSowNowCard'),
    );
  }
}
