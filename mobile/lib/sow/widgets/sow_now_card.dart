import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../breeding/sheets/create_breeding_sheet.dart';
import '../../core/app_colors.dart';
import '../../core/care_summary.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/gestation.dart';
import '../../core/pregnancy_check.dart';
import '../../core/vaccination_timeline.dart';
import '../../home/widgets/awaiting_confirmation_card.dart' show openRebreedFor;
import '../../home/widgets/farrowing_handler_line.dart';
import '../../home/widgets/litter_end_words.dart';
import '../../home/widgets/previous_plan_sheet.dart';
import '../../home/widgets/weaning_handler_line.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/sow.dart';
import '../../models/vaccination_record.dart';
import '../../pregnancy_check/assign_heat_check_sheet.dart';
import '../../pregnancy_check/heat_reminder_quick_sheet.dart';
import '../../pregnancy_check/pregnancy_decision.dart';
import '../../pregnancy_check/record_heat_check.dart';
import '../../shared/widgets/snack.dart';
import '../../sow_condition/vaccination/farrowing_day_plan.dart'
    show readVaxController;
import '../../shared/widgets/who_box.dart';
import '../../state/auth_controller.dart';
import '../../state/breeding_controller.dart';
import '../../state/pregnancy_check_controller.dart';
import '../../state/sow_controller.dart';
import '../../state/vaccination_controller.dart';

// Her Sow page's first card on the phone: where she is now, who does it,
// and the one thing to do next — the same actions (and rules) as her Home
// card. Same as Web (SowNowCard.tsx), stacked for the phone.

typedef NowLook = ({
  Color border,
  Color chipBg,
  Color chipFg,
  Color dot,
  Color bar,
  String key,
});

const Map<SowStage, NowLook> nowLooks = {
  SowStage.gestation: (
    border: AppColors.emerald300,
    chipBg: AppColors.emerald100,
    chipFg: AppColors.emerald800,
    dot: AppColors.emerald600,
    bar: AppColors.emerald600,
    key: 'inGestationSectionTitle',
  ),
  SowStage.awaiting: (
    border: AppColors.amber300,
    chipBg: AppColors.amber100,
    chipFg: AppColors.amber800,
    dot: AppColors.amber600,
    bar: AppColors.amber500,
    key: 'awaitingCheckGroup',
  ),
  SowStage.lactating: (
    border: AppColors.pink300,
    chipBg: AppColors.pink100,
    chipFg: AppColors.pink800,
    dot: AppColors.pink600,
    bar: AppColors.pink600,
    key: 'lactatingSectionTitle',
  ),
  SowStage.none: (
    border: AppColors.blue300,
    chipBg: AppColors.blue100,
    chipFg: AppColors.blue800,
    dot: AppColors.blue600,
    bar: AppColors.blue600,
    key: 'notInGestationSectionTitle',
  ),
};

class SowNowCard extends StatefulWidget {
  const SowNowCard({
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
  State<SowNowCard> createState() => _SowNowCardState();
}

class _SowNowCardState extends State<SowNowCard> {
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

  Breeding? get _active {
    for (final b in widget.history) {
      if (!b.completed) return b;
    }
    return null;
  }

  /// [undo] / [undone]: Undo on the message (it takes the save back).
  Future<bool> _run(
    Future<void> Function() action,
    String okMessage, {
    Future<void> Function()? undo,
    String? undone,
  }) async {
    final overlay = Overlay.of(context, rootOverlay: true);
    final undoLabel = context.tRead('undoAction');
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
                  })
                  .catchError((Object error) {
                    showSnackIn(
                      overlay,
                      describeError(error),
                      tone: SnackTone.error,
                    );
                  }),
      );
      return true;
    } catch (error) {
      if (mounted) {
        setState(() => _busy = false);
        showSnack(context, describeError(error), isError: true);
      }
      return false;
    }
  }

  Future<void> _confirm(Breeding b, List<PregnancyCheck> thisAttempt) async {
    if (!await askConfirmPregnant(context, b, thisAttempt, true) || !mounted) {
      return;
    }
    final c = context.read<BreedingController>();
    final vax = readVaxController<VaccinationController>(context);
    final navContext = Navigator.of(context, rootNavigator: true).context;
    final ok = await _run(
      () async {
        await c.confirmPregnancy(b.id);
        await vax?.load(silent: true);
        await vax?.loadPreviousPlans();
      },
      context.tRead('pregnancyConfirmedFor', {'sow': b.sowNumber}),
      undo: () async {
        await c.undoConfirm(b.id);
        await vax?.load(silent: true);
      },
      undone: context.tRead('confirmUndone'),
    );
    // Her plan from last farrowing, offered right away (all ticked, one tap).
    final plan = vax?.previousPlanFor(b.id);
    if (ok && plan != null && vax != null && navContext.mounted) {
      await openUsePreviousPlanSheet(
        navContext,
        vax: vax,
        breeding: b,
        plan: plan,
      );
    }
  }

  Future<void> _notPregnant(
    Breeding b,
    List<PregnancyCheck> thisAttempt,
  ) async {
    final reason = await askNotPregnant(
      context,
      b,
      thisAttempt.any((c) => c.result == 'heat'),
    );
    if (reason == null || !mounted) return;
    final c = context.read<BreedingController>();
    await _run(
      () => c.markUnsuccessful(b.id, reason: reason),
      context.tRead('breedingMarkedNotPregnant', {'sow': b.sowNumber}),
      undo: () => c.undoUnsuccessful(b.id),
      undone: context.tRead('notPregnantUndone'),
    );
  }

  @override
  Widget build(BuildContext context) {
    final today = todayString();
    final stage = sowStageOf(widget.history, today);
    final look = nowLooks[stage]!;
    final active = _active;
    String? headline;
    String? subline;
    final body = <Widget>[];

    if (stage == SowStage.gestation && active != null) {
      final day = context.read<SowController>().gestationDay(active);
      final daysLeft = vaxDaysBetween(today, active.expectedFarrowingDate);
      final items = [
        for (final i in careItemsOf(widget.care, active, today))
          if (i.group == CareGroup.before) i,
      ];
      final counts = careCountsOf(items);
      final open = [
        for (final i in items)
          if (!i.record.completed && i.status.kind != VaxStatusKind.missed) i,
      ]..sort((a, b) => (a.date ?? '9999').compareTo(b.date ?? '9999'));
      final next = open.firstOrNull;
      headline = context.t('dayXofY', {
        'day': day,
        'total': active.gestationDays,
      });
      subline =
          '${_upper(context.t('nowFarrowsOn', {'date': context.fmtDate(active.expectedFarrowingDate)}))} · ${_inDays(daysLeft)}';
      body.addAll([
        NowBar(
          percent: context.read<SowController>().progressPercent(active) / 100,
          color: look.bar,
        ),
        FarrowingSwitch(
          breeding: active,
          whoBuilder: (context, name, given, button) => NowWhoLine(
            key: const Key('nowFarrowsHer'),
            label: context.t('farrowingWhoLabel'),
            name: name,
            button: button,
          ),
        ),
        NowCell(
          key: const Key('nowNextCare'),
          label: context.t('nowNextCare'),
          value: next == null
              ? context.t(
                  counts.total > 0 ? 'nowAllCareDone' : 'nowNonePlanned',
                )
              : next.date == null
              ? next.record.name
              : '${next.record.name} · ${_short(next.date!)}',
          sub: [
            if (next?.date != null) _inDays(vaxDaysBetween(today, next!.date!)),
            context.t('careDoneCount', {
              'done': counts.done,
              'total': counts.total,
            }),
          ].join(' · '),
        ),
      ]);
    } else if (stage == SowStage.awaiting && active != null) {
      final checksC = watchPregnancyChecks<PregnancyCheckController>(context);
      final mine = attemptChecks(
        checksC?.checks ?? const [],
        active.id,
        active.breedingDate,
      );
      final status = statusOfChecks(active.breedingDate, mine, today);
      final rows = checkRowsOf(status, mine);
      final phase = checkPhaseDisplay[status.phase];
      final nextFrom = status.phase == 'before-first'
          ? status.windows.first.from
          : status.windows.second.from;
      final block = recordBlockOf(status);
      final saw = sawHeatOf(active.breedingDate, mine, today);
      final inFuture = active.breedingDate.compareTo(today) > 0;
      final tooEarly =
          !inFuture &&
          today.compareTo(confirmFromDate(active.breedingDate)) < 0;
      final task = checksC?.openTaskFor(active.sowId);
      final late = task != null && task.dueDate.compareTo(today) < 0
          ? vaxDaysBetween(task.dueDate, today)
          : 0;
      final taskName = task == null || task.assignedTo == null
          ? context.t('heatTaskYou')
          : (task.assigneeName ?? '—');
      final reminder = task == null ? reminderLineOf(status, today) : null;
      final remindersOff = checksC?.remindersOn == false && task == null;
      final uid = context.read<AuthController>().user?.uid;
      // "Day 28", then what it means in grey (the mockup's short headline).
      headline = context.t('nowDay', {'day': status.day});
      subline = phase == null ? null : context.t(phase.key, {'date': _short(nextFrom)});
      body.addAll([
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (final row in rows) ...[
              if (row.round == 2) const SizedBox(width: 8),
              Expanded(
                child: NowCell(
                  key: Key('nowHeatRound${row.round}'),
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
          key: const Key('nowChecksHer'),
          label: context.t('nowChecksHer'),
          name: task == null
              ? taskName
              : context.t(
                  late > 1
                      ? 'heatWhoLate'
                      : late == 1
                      ? 'heatWhoLateOne'
                      : 'heatWhoLine',
                  {'name': taskName, 'date': _short(task.dueDate), 'n': late},
                ),
          nameColor: late > 0 ? AppColors.red700 : null,
          button: WhoBoxButton(
            buttonKey: const Key('nowGiveHeat'),
            give: task?.assignedTo == null,
            label: context.t(
              task?.assignedTo != null ? 'changeLink' : 'heatWhoChoose',
            ),
            onPressed: () async {
              await openAssignHeatCheckSheet(
                context,
                breeding: active,
                checks: checksC?.forBreeding(active.id) ?? const [],
              );
              await checksC?.ensureLoaded(force: true);
            },
          ),
        ),
        if (remindersOff || reminder != null)
          InkWell(
            key: const Key('nowReminder'),
            onTap: () => openHeatReminderQuickSheet(context),
            child: Text(
              remindersOff
                  ? context.t('heatReminderOff')
                  : context.t(reminder!.key, {
                      'date': reminder.date == null
                          ? ''
                          : _short(reminder.date!),
                      'time': reminderHourLabel(checksC?.reminderHour ?? 6),
                    }),
              style: const TextStyle(
                fontSize: 12,
                color: AppColors.neutral500,
                decoration: TextDecoration.underline,
                decorationStyle: TextDecorationStyle.dotted,
              ),
            ),
          ),
        NowBigButton(
          key: const Key('nowConfirm'),
          label: context.t('confirmPregnant'),
          kind: NowButtonKind.outline,
          onPressed: _busy || inFuture || tooEarly
              ? null
              : () => _confirm(active, mine),
        ),
        NowBigButton(
          key: const Key('nowNotPregnant'),
          label: context.t('notPregnantButton'),
          kind: NowButtonKind.danger,
          onPressed: _busy || inFuture || (tooEarly && !heatRecorded(mine))
              ? null
              : () => _notPregnant(active, mine),
        ),
        NowBigButton(
          key: const Key('nowRecordHeat'),
          label: block?.key == 'recordAvailableFrom' && block!.date != null
              ? context.t('nowRecordFrom', {'date': _short(block.date!)})
              : context.t('recordHeatCheck'),
          kind: NowButtonKind.ghost,
          onPressed: _busy || recordButtonOff(status) || checksC == null
              ? null
              : () => recordHeatCheckFor(
                  context,
                  breeding: active,
                  checks: checksC,
                ),
        ),
        Wrap(
          spacing: 12,
          runSpacing: 4,
          alignment: WrapAlignment.center,
          children: [
            if (saw != null && checksC != null)
              InkWell(
                key: const Key('nowSawHeat'),
                onTap: () => recordHeatCheckFor(
                  context,
                  breeding: active,
                  checks: checksC,
                ),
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
            Text(
              context.t('careAwaitingNote'),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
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
                  key: const Key('nowLitter'),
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
                child: WeaningHandlerLine(
                  breeding: farrowed,
                  sowTag: widget.sow.tagId,
                  whoBuilder: (context, name, given, button) => NowCell(
                    key: const Key('nowWeansHer'),
                    label: context.t('nowWeansHer'),
                    value: name,
                    button: button,
                  ),
                ),
              ),
            ],
          ),
        ]);
      }
    } else if (stage == SowStage.none) {
      // Open: ready to breed. Her last cycle tells why (lost / not pregnant /
      // weaned); the next step is Rebreed (same breeding) or a new breeding.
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
            key: const Key('nowLastCycle'),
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
            key: const Key('nowLastCycle'),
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
        NowCell(
          key: const Key('nowLastLitter'),
          label: context.t('factLastLitter'),
          value: lastDone?.bornAlive != null
              ? context.t('factBornAlive', {'n': lastDone!.bornAlive!})
              : context.t('factFirstPregnancy'),
          sub: lastDone == null
              ? null
              : [
                  context.fmtDate(lastDone.farrowingDate!),
                  if ((lastDone.weanedOn ?? '').isNotEmpty)
                    () {
                      final w = context.t('nowWeaned', {
                        'date': _short(lastDone.weanedOn!),
                      });
                      return w[0].toLowerCase() + w.substring(1);
                    }(),
                ].join(' · '),
        ),
        NowBigButton(
          key: const Key('nowBreed'),
          label: failed != null
              ? context.t('rebreedTitle', {'sow': widget.sow.tagId})
              : context.t('nowRecordBreeding'),
          kind: NowButtonKind.primary,
          onPressed: _busy
              ? null
              : () => failed != null
                    ? openRebreedFor(context, failed)
                    : openCreateBreedingSheet(context, sowId: widget.sow.id),
        ),
      ]);
    }

    if (headline == null) return const SizedBox.shrink();

    return NowCardFrame(stage: stage, headline: headline, subline: subline, body: body);
  }
}

/// The Now card's frame: the 2px border in her stage colour, the stage chip
/// and "NOW", the headline and its grey line, then [body]. Shared with the
/// caretaker's sow page.
class NowCardFrame extends StatelessWidget {
  const NowCardFrame({
    super.key,
    required this.stage,
    required this.headline,
    this.subline,
    required this.body,
    this.frameKey = const Key('sowNowCard'),
  });

  final SowStage stage;
  final String headline;
  final String? subline;
  final List<Widget> body;
  final Key frameKey;

  @override
  Widget build(BuildContext context) {
    final look = nowLooks[stage]!;
    return Container(
      key: frameKey,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: look.border, width: 2),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 4,
                ),
                decoration: BoxDecoration(
                  color: look.chipBg,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 7,
                      height: 7,
                      decoration: BoxDecoration(
                        color: look.dot,
                        shape: BoxShape.circle,
                      ),
                    ),
                    const SizedBox(width: 6),
                    Text(
                      context.t(look.key),
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: look.chipFg,
                      ),
                    ),
                  ],
                ),
              ),
              const Spacer(),
              Text(
                context.t('sowNowLabel').toUpperCase(),
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 0.9,
                  color: AppColors.neutral500,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            headline,
            key: const Key('nowHeadline'),
            style: const TextStyle(
              fontSize: 21,
              fontWeight: FontWeight.w700,
              color: AppColors.neutral900,
            ),
          ),
          if (subline != null) ...[
            const SizedBox(height: 2),
            Text(
              subline!,
              style: const TextStyle(fontSize: 14, color: AppColors.neutral600),
            ),
          ],
          for (final w in body) ...[const SizedBox(height: 12), w],
        ],
      ),
    );
  }
}

enum NowTone { plain, good, bad }

/// One box of the Now card: a label, a bold value, a grey line, a button.
class NowCell extends StatelessWidget {
  const NowCell({
    super.key,
    required this.label,
    required this.value,
    this.sub,
    this.tone = NowTone.plain,
    this.button,
  });

  final String label;
  final String value;
  final String? sub;
  final NowTone tone;
  final WhoBoxButton? button;

  @override
  Widget build(BuildContext context) {
    final (bg, border, fg) = switch (tone) {
      NowTone.good => (
        AppColors.emerald50,
        AppColors.emerald200,
        AppColors.emerald700,
      ),
      NowTone.bad => (AppColors.red50, AppColors.red200, AppColors.red700),
      NowTone.plain => (
        AppColors.neutral50,
        AppColors.neutral100,
        AppColors.neutral900,
      ),
    };
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
          const SizedBox(height: 2),
          Text(
            value,
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: fg,
            ),
          ),
          if (sub != null && sub!.isNotEmpty) ...[
            const SizedBox(height: 2),
            Text(
              sub!,
              style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
            ),
          ],
          if (button != null) ...[
            const SizedBox(height: 2),
            InkWell(
              key: button!.buttonKey,
              onTap: button!.onPressed,
              child: Text(
                button!.label,
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: AppColors.emerald700,
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// "Farrows her: You · Give to caretaker" — one line, the link on the right.
class NowWhoLine extends StatelessWidget {
  const NowWhoLine({
    super.key,
    required this.label,
    required this.name,
    this.button,
    this.nameColor,
  });

  final String label;
  final String name;
  final WhoBoxButton? button;
  final Color? nameColor;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: Text.rich(
            TextSpan(
              children: [
                TextSpan(
                  text: '$label: ',
                  style: const TextStyle(color: AppColors.neutral500),
                ),
                TextSpan(
                  text: name,
                  style: TextStyle(
                    fontWeight: FontWeight.w700,
                    color: nameColor ?? AppColors.neutral900,
                  ),
                ),
              ],
            ),
            style: const TextStyle(fontSize: 14),
          ),
        ),
        if (button != null)
          InkWell(
            key: button!.buttonKey,
            onTap: button!.onPressed,
            child: Text(
              button!.label,
              style: const TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: AppColors.emerald700,
              ),
            ),
          ),
      ],
    );
  }
}

class NowBar extends StatelessWidget {
  const NowBar({super.key, required this.percent, required this.color});

  final double percent;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(999),
      child: LinearProgressIndicator(
        value: percent.clamp(0, 1).toDouble(),
        minHeight: 10,
        backgroundColor: AppColors.neutral200,
        valueColor: AlwaysStoppedAnimation<Color>(color),
      ),
    );
  }
}

enum NowButtonKind { primary, outline, danger, ghost }

/// The phone's full-width 48px buttons.
class NowBigButton extends StatelessWidget {
  const NowBigButton({
    super.key,
    required this.label,
    required this.kind,
    this.onPressed,
  });

  final String label;
  final NowButtonKind kind;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    final shape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(12),
    );
    const size = Size.fromHeight(48);
    const text = TextStyle(fontSize: 15, fontWeight: FontWeight.w600);
    return switch (kind) {
      NowButtonKind.primary => ElevatedButton(
        onPressed: onPressed,
        style: ElevatedButton.styleFrom(
          minimumSize: size,
          shape: shape,
          backgroundColor: AppColors.emerald600,
          foregroundColor: AppColors.white,
          textStyle: text,
        ),
        child: Text(label),
      ),
      NowButtonKind.outline => OutlinedButton(
        onPressed: onPressed,
        style: OutlinedButton.styleFrom(
          minimumSize: size,
          shape: shape,
          foregroundColor: AppColors.emerald700,
          side: const BorderSide(color: AppColors.emerald600, width: 2),
          textStyle: text,
        ),
        child: Text(label),
      ),
      NowButtonKind.danger => OutlinedButton(
        onPressed: onPressed,
        style: OutlinedButton.styleFrom(
          minimumSize: size,
          shape: shape,
          foregroundColor: AppColors.red700,
          side: const BorderSide(color: AppColors.red300),
          textStyle: text,
        ),
        child: Text(label),
      ),
      NowButtonKind.ghost => OutlinedButton(
        onPressed: onPressed,
        style: OutlinedButton.styleFrom(
          minimumSize: const Size.fromHeight(44),
          shape: shape,
          foregroundColor: AppColors.neutral700,
          side: const BorderSide(color: AppColors.neutral300),
          textStyle: text,
        ),
        child: Text(label),
      ),
    };
  }
}
