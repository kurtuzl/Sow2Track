import 'dart:async';

import 'package:flutter/material.dart';

import '../core/app_colors.dart';
import '../core/date_utils.dart';
import '../core/pregnancy_check.dart';
import '../i18n/t.dart';
import '../models/breeding.dart';
import '../shared/widgets/app_bottom_sheet.dart';
import '../shared/widgets/confirm_dialog.dart';
import 'heat_check_sheet.dart';
import 'heat_reminder_quick_sheet.dart';
import '../core/gestation.dart';
import '../shared/widgets/lucide_icons.dart';

typedef HeatCheckInput = ({String method, String result, String checkDate, String notes});

/// Awaiting Check: the 1st / 2nd heat check (window and result), what to do
/// next, Record heat check (always shown; disabled with the reason), and the
/// next reminder. Same as Web. The Owner decides with Confirm / Unsuccessful
/// on their card; a caretaker the Owner allowed gets them here
/// ([onConfirm] / [onUnsuccessful]); otherwise a caretaker only records.
class PregnancyCheckPanel extends StatelessWidget {
  const PregnancyCheckPanel({
    super.key,
    required this.breeding,
    required this.checks,
    required this.onRecord,
    this.onDelete,
    this.onUndo,
    this.currentUid,
    this.remindersOn,
    this.reminderHour,
    this.onAssign,
    this.hasCaretaker = true,
    this.caretakerName,
    this.openTask,
    this.onChangeTask,
    this.onConfirm,
    this.onUnsuccessful,
    this.busy = false,
    this.viewerCaretakerId,
    this.openTaskKnown = true,
    this.bredInHeader = false,
  });

  /// The card shows "Bred Oct 1" next to her breed — not repeated here.
  final bool bredInHeader;

  /// False while her open tasks are still loading (or failed to load): the
  /// caretaker's "Who will check her for heat?" box waits instead of
  /// guessing "The farm owner".
  final bool openTaskKnown;

  /// Set on the caretaker's side (their caretaker id): "Who will check her
  /// for heat?" is shown from their point of view — "You" only for their
  /// own task, else "The farm owner" — read-only, and only their own task's
  /// reminder. Null on the Owner's side.
  final String? viewerCaretakerId;

  final Breeding breeding;

  /// Checks for this breeding (all attempts) — this attempt's are picked here.
  final List<PregnancyCheck> checks;
  final Future<bool> Function(HeatCheckInput input) onRecord;
  final Future<void> Function(PregnancyCheck check)? onDelete;

  /// Undo your own check within 5 minutes (a caretaker; the Owner's Undo is
  /// [onDelete]).
  final Future<void> Function(PregnancyCheck check)? onUndo;
  final String? currentUid;

  Future<void> Function(PregnancyCheck check)? get _undo => onUndo ?? onDelete;

  /// The "Heat check reminders" setting (null = not known yet, shown as on).
  final bool? remindersOn;

  /// The hour heat check reminders go out (Settings; null = 6 AM).
  final int? reminderHour;

  /// "Give to caretaker" (Owner): a Heat Check task for her caretaker.
  /// Nobody chosen = the Owner checks her (it's on their Tasks screen).
  final VoidCallback? onAssign;

  /// She has an active caretaker — else no "Give to caretaker" button.
  final bool hasCaretaker;

  /// Her caretaker's name — the button says "Give to Kurtaker".
  final String? caretakerName;

  /// Her open Heat Check task (one per sow) — shown instead of Assign.
  final OpenHeatTask? openTask;

  /// "Change" on her open task's line — reassign it (caretaker / yourself)
  /// or move its date, without making a second task. Null = not shown.
  final VoidCallback? onChangeTask;

  /// A caretaker with the Owner's "Decide Pregnancy" switch on.
  final Future<void> Function()? onConfirm;
  final Future<void> Function()? onUnsuccessful;
  final bool busy;

  Future<void> _openSheet(BuildContext context) async {
    // One record per day, one "No heat" per heat check — the sheet says so
    // (after a "No heat" it's "Saw heat?").
    final mine = attemptChecks(checks, breeding.id, breeding.breedingDate);
    final saw = sawHeatOf(breeding.breedingDate, mine, todayString());
    final input = await showAppBottomSheet<HeatCheckInput>(
      context,
      title: '${context.tRead(saw != null ? 'sawHeatButton' : 'recordHeatCheck')} · ${breeding.sowNumber}',
      child: HeatCheckSheet(
        breedingDate: breeding.breedingDate,
        checks: mine,
        taskLine: openTask == null
            ? null
            : context.tRead('heatSheetTaskLine', {'date': _shortRead(context, openTask!.dueDate)}),
      ),
    );
    if (input == null || !context.mounted) return;
    await onRecord(input);
  }

  /// Confirm with no heat check recorded: allowed, after a soft note.
  Future<void> _confirm(BuildContext context, bool noChecks, [PregnancyCheck? heatSeen]) async {
    // Heat was seen (the app says not pregnant): warn, in red.
    if (heatSeen != null) {
      final ok = await showConfirmDialog(
        context,
        icon: Lucide.circleCheck,
        iconColor: AppColors.emerald600,
        iconBackground: AppColors.emerald100,
        title: context.tRead('confirmDialogTitle', {'sow': breeding.sowNumber}),
        message: context.tRead('confirmHeatSeenWarning', {
          'date': _shortRead(context, heatSeen.checkDate),
          'name': heatSeen.checkedByName,
        }),
        confirmLabel: context.tRead('confirmPregnant'),
        confirmColor: AppColors.emerald600,
      );
      if (!ok || !context.mounted) return;
      await onConfirm!();
      return;
    }
    if (noChecks) {
      final ok = await showConfirmDialog(
        context,
        icon: Lucide.circleQuestionMark,
        iconColor: AppColors.amber600,
        iconBackground: AppColors.amber100,
        title: context.tRead('confirmWithoutCheckTitle'),
        message: context.tRead('confirmWithoutCheckBody', {'sow': breeding.sowNumber}),
        confirmLabel: context.tRead('confirmAnyway'),
        confirmColor: AppColors.emerald600,
      );
      if (!ok || !context.mounted) return;
    }
    await onConfirm!();
  }

  /// A recorded check box opened: what was seen, when, how, by whom — and
  /// Remove. Same as Web.
  Future<void> _viewRound(BuildContext context, int round, List<PregnancyCheck> mine) {
    final list = [
      for (final c in mine)
        if (round == 1 ? c.day < secondWindowFrom : c.day >= secondWindowFrom) c,
    ];
    return showAppBottomSheet<void>(
      context,
      title: '${context.tRead(round == 1 ? 'heatRowFirst' : 'heatRowSecond')} · ${breeding.sowNumber}',
      child: Column(
        key: const Key('heatCheckRecords'),
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final c in list)
            Container(
              key: Key('heatCheck-${c.id}'),
              margin: const EdgeInsets.only(bottom: 8),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppColors.neutral200),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          context.tRead(checkResultKeys[c.result] ?? 'heatResultNoHeatShort'),
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: c.notPregnantSign ? AppColors.red700 : AppColors.emerald700,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '${_shortRead(context, c.checkDate)} · ${context.tRead('heatCheckDayLine', {'day': c.day})} · '
                          '${context.tRead(checkMethodKeys[c.method] ?? 'heatMethodBoar')} · '
                          '${c.checkedByUid != null && c.checkedByUid == currentUid ? context.tRead('heatCheckByYou') : context.tRead('heatCheckByLine', {'name': c.checkedByName})}',
                          style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
                        ),
                        if (c.notes.isNotEmpty) ...[
                          const SizedBox(height: 2),
                          Text(c.notes, style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
                        ],
                        if (onDelete == null &&
                            c.checkedByUid != null &&
                            c.checkedByUid == currentUid &&
                            undoLeft(c.createdAt) == Duration.zero) ...[
                          const SizedBox(height: 4),
                          Text(
                            context.tRead('heatUndoTooLate'),
                            key: Key('heatUndoTooLate-${c.id}'),
                            style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
                          ),
                        ],
                      ],
                    ),
                  ),
                  // Your own check, within 5 minutes: Undo (a caretaker).
                  if (onDelete == null &&
                      onUndo != null &&
                      c.checkedByUid != null &&
                      c.checkedByUid == currentUid &&
                      undoLeft(c.createdAt) > Duration.zero)
                    TextButton(
                      key: Key('undoHeatCheck-${c.id}'),
                      style: TextButton.styleFrom(foregroundColor: AppColors.emerald700),
                      onPressed: () async {
                        Navigator.of(context).pop();
                        await onUndo!(c);
                      },
                      child: Text(context.tRead('heatUndoShort')),
                    ),
                  if (onDelete != null)
                    TextButton.icon(
                      key: Key('removeHeatCheck-${c.id}'),
                      style: TextButton.styleFrom(foregroundColor: AppColors.red700),
                      onPressed: () async {
                        Navigator.of(context).pop();
                        await onDelete!(c);
                      },
                      icon: const LucideIcon(Lucide.trash2, size: 14),
                      label: Text(context.tRead('removeShort')),
                    ),
                ],
              ),
            ),
        ],
      ),
    );
  }

  /// [_short] for taps and the sheets they open (no rebuild subscription).
  static String _shortRead(BuildContext context, String date) =>
      context.fmtDateRead(date).replaceFirst(RegExp(r',? d{4}$'), '');

  /// "Oct 10" — the year is left out to keep each range on one line.
  static String _short(BuildContext context, String date) =>
      context.fmtDate(date).replaceFirst(RegExp(r',? \d{4}$'), '');

  @override
  Widget build(BuildContext context) {
    final today = todayString();
    final mine = attemptChecks(checks, breeding.id, breeding.breedingDate);
    final status = statusOfChecks(breeding.breedingDate, mine, today);
    final rows = checkRowsOf(status, mine);
    final display = checkPhaseDisplay[status.phase]!;
    String short(String d) => _short(context, d);
    final block = recordBlockOf(status);
    // This heat check already has "No heat": the button is "Saw heat?".
    final saw = sawHeatOf(breeding.breedingDate, mine, todayString());
    final givenToCaretaker = openTask?.assignedTo != null;
    final caretakerView = viewerCaretakerId != null;
    // The caretaker's own task (from their side).
    final myTask = caretakerView && openTask?.assignedTo == viewerCaretakerId;
    // From a caretaker's side, who has her heat check when it isn't them:
    // another caretaker (by name) or the farm owner.
    final othersName = caretakerView && !myTask
        ? (givenToCaretaker
            ? ((openTask!.assigneeName ?? '').isEmpty ? '—' : openTask!.assigneeName!)
            : context.t('heatWhoOwner'))
        : null;
    // Her task's due date has passed: say how late (red), no past reminder.
    final lateDays = openTask != null && openTask!.dueDate.compareTo(today) < 0
        ? parseDate(today)!.difference(parseDate(openTask!.dueDate)!).inDays
        : 0;
    String whoLine(String name) => context.t(
          lateDays > 1
              ? 'heatWhoLate'
              : lateDays == 1
                  ? 'heatWhoLateOne'
                  : 'heatWhoLine',
          {'name': name, 'date': short(openTask!.dueDate), 'n': lateDays},
        );
    // The next reminder: her task's (before its time), else the heat check one.
    final line = reminderLineOf(status, today);
    final reminder = caretakerView && !myTask
        // The heat check is the owner's: its reminder isn't theirs.
        ? null
        : openTask != null
        ? lateDays > 0
            ? null
            : context.t('heatTaskReminderLine', {
            'time': formatTimeString12h(openTask!.dueTime ?? '09:00'),
            'date': short(openTask!.dueDate),
          })
        : line == null
            ? null
            : context.t(line.key, {
                'date': line.date == null ? '' : short(line.date!),
                'time': reminderHourLabel(reminderHour ?? 6),
              });
    // A task's reminder follows the Task reminder setting, not this switch.
    final remindersOff = remindersOn == false && openTask == null && !caretakerView;
    final decided = status.suggestion != null;

    String rowText(CheckRow r) => r.kind == 'done'
        ? context.t(r.doneKey!, {'day': r.day})
        : context.t(switch (r.kind) {
            'upcoming' => 'heatRowUpcoming',
            'due' => 'heatRowDue',
            'missed' => 'heatRowMissed',
            _ => 'heatRowNotNeeded',
          });
    Color rowColor(CheckRow r) => switch (r.kind) {
          'done' => r.bad ? AppColors.red700 : AppColors.emerald700,
          'due' => AppColors.blue700,
          'missed' => AppColors.red700,
          _ => AppColors.neutral400,
        };
    // The day box's colour: grey = not yet, amber = check her now, red = a
    // check was missed / heat seen, green = no heat so far. Same as Web.
    final (Color boxBg, Color boxBorder, Color boxText) = switch (display.tone) {
      'due' => (AppColors.amber50, AppColors.amber200, AppColors.amber900),
      'missed' || 'bad' => (AppColors.red50, AppColors.red200, AppColors.red700),
      'good' => (AppColors.emerald50, AppColors.emerald100, AppColors.emerald700),
      _ => status.phase == 'waiting-second'
          ? (AppColors.emerald50, AppColors.emerald100, AppColors.emerald700)
          : (AppColors.neutral50, AppColors.neutral200, AppColors.neutral700),
    };
    final meaning = meaningOfChecks(breeding.breedingDate, mine, today);

    Widget checkBox(CheckRow r) {
      final done = r.kind == 'done';
      final box = Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
        decoration: BoxDecoration(
          color: done && r.bad
              ? AppColors.red50
              : r.kind == 'due'
                  ? AppColors.blue50
                  : AppColors.white,
          borderRadius: BorderRadius.circular(9),
          border: Border.all(
            color: done
                ? (r.bad ? AppColors.red200 : AppColors.emerald200)
                : r.kind == 'due'
                    ? AppColors.blue200
                    : r.kind == 'missed'
                        ? AppColors.red200
                        : AppColors.neutral200,
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              context.t(r.round == 1 ? 'heatRowFirst' : 'heatRowSecond'),
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.neutral900),
            ),
            Text(
              '${short(r.window.from)} – ${short(r.window.to)}',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
            ),
            Text(
              rowText(r),
              style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: rowColor(r)),
            ),
          ],
        ),
      );
      return Expanded(
        key: Key('heatRow-${r.round}-${r.kind}'),
        child: done ? InkWell(borderRadius: BorderRadius.circular(9), onTap: () => _viewRound(context, r.round, mine), child: box) : box,
      );
    }

    // Who checks her — one line, the button as a small link.
    Widget whoLineRow({required String value, required Color valueColor, Widget? link}) => Padding(
          key: const Key('heatWho'),
          padding: const EdgeInsets.only(top: 8),
          child: Row(
            children: [
              Expanded(
                child: Text.rich(
                  TextSpan(children: [
                    TextSpan(text: '${context.t('heatChecksHer')} '),
                    TextSpan(
                      text: value,
                      style: TextStyle(fontWeight: FontWeight.w600, color: valueColor),
                    ),
                  ]),
                  key: const Key('heatOpenTask'),
                  style: const TextStyle(fontSize: 12.5, color: AppColors.neutral600),
                ),
              ),
              ?link,
            ],
          ),
        );
    Widget link(Key key, String label, VoidCallback? onTap, {bool give = false}) => TextButton(
          key: key,
          style: TextButton.styleFrom(
            foregroundColor: give ? AppColors.emerald700 : AppColors.neutral500,
            textStyle: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
            padding: const EdgeInsets.symmetric(horizontal: 4),
            minimumSize: const Size(0, 32),
            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
          ),
          onPressed: onTap,
          child: Text(label),
        );

    return Container(
      key: Key('pregnancyCheck-${breeding.id}'),
      margin: const EdgeInsets.only(top: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: boxBg,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: boxBorder),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Wrap(
                  spacing: 8,
                  crossAxisAlignment: WrapCrossAlignment.end,
                  children: [
                    Text(
                      context.t('heatCheckDayLine', {'day': status.day}),
                      style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: boxText),
                    ),
                    Padding(
                      padding: const EdgeInsets.only(bottom: 2),
                      child: Text(
                        context.t(display.key, {
                          'date': short(status.phase == 'before-first' ? status.windows.first.from : status.windows.second.from),
                        }),
                        key: Key('pregnancyCheckStatus-${status.phase}'),
                        style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: boxText),
                      ),
                    ),
                  ],
                ),
                if (!bredInHeader) ...[
                  const SizedBox(height: 2),
                  Text(
                    context.t('sowCardBredOn', {'date': short(breeding.breedingDate)}),
                    style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
                  ),
                ],
                const SizedBox(height: 8),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    checkBox(rows[0]),
                    const SizedBox(width: 6),
                    checkBox(rows[1]),
                  ],
                ),
              ],
            ),
          ),
          // Her result so far, in plain words (once something is recorded).
          if (meaning != null)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(
                context.t(meaning.key, {
                  if (meaning.next != null) 'from': _short(context, meaning.next!.from),
                  if (meaning.next != null) 'to': _short(context, meaning.next!.to),
                }),
                key: const Key('heatCheckResult'),
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w500,
                  color: switch (meaning.tone) {
                    'good' => AppColors.emerald700,
                    'bad' => AppColors.red700,
                    _ => AppColors.amber700,
                  },
                ),
              ),
            ),
          if (decided) ...[
            const SizedBox(height: 4),
            Text(context.t('heatCheckSuggestionNote'), style: const TextStyle(fontSize: 11, color: AppColors.neutral400)),
          ],
          const SizedBox(height: 10),
          SizedBox(
            height: 40,
            child: saw != null
                ? OutlinedButton.icon(
                    key: const Key('sawHeat'),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.red700,
                      side: const BorderSide(color: AppColors.red200),
                    ),
                    onPressed: busy ? null : () => _openSheet(context),
                    icon: const LucideIcon(Lucide.flame, size: 16),
                    label: Text(context.t('sawHeatButton')),
                  )
                : mine.isEmpty && block == null
                ? ElevatedButton.icon(
                    key: const Key('recordHeatCheck'),
                    onPressed: busy ? null : () => _openSheet(context),
                    icon: const LucideIcon(Lucide.clipboardCheck, size: 16),
                    label: Text(context.t('recordHeatCheck')),
                  )
                : OutlinedButton.icon(
                    key: const Key('recordHeatCheck'),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.emerald700,
                      side: BorderSide(color: recordButtonOff(status) ? AppColors.neutral200 : AppColors.emerald200),
                    ),
                    onPressed: !recordButtonOff(status) && !busy ? () => _openSheet(context) : null,
                    icon: const LucideIcon(Lucide.clipboardCheck, size: 16),
                    label: Text(context.t('recordHeatCheck')),
                  ),
          ),
          // You just saved a check: Undo, right here, for 5 minutes.
          if (_undo != null && currentUid != null)
            _UndoLine(
              checks: [
                for (final c in mine)
                  if (c.checkedByUid == currentUid) c,
              ],
              onUndo: busy ? null : _undo!,
            ),
          if (saw != null)
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text(
                context.t(saw.late ? 'sawHeatLateLine' : 'sawHeatDoneLine', {
                  'round': context.t(saw.round == 2 ? 'heatRowSecond' : 'heatRowFirst'),
                  'date': _short(context, saw.check.checkDate),
                  'name': saw.check.checkedByName,
                  'until': _short(context, status.windows.second.to),
                }),
                key: const Key('sawHeatLine'),
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w500, color: AppColors.neutral500),
              ),
            ),
          if (onAssign != null && decided)
            whoLineRow(value: context.t('heatWhoDone'), valueColor: AppColors.neutral500)
          else if (onAssign != null)
            // Owner: who checks her — you, unless you give it to a caretaker
            // (your own task moves to them — no second task).
            whoLineRow(
              value: openTask != null
                  ? whoLine(openTask!.assignedTo != null ? (openTask!.assigneeName ?? '—') : context.t('heatTaskYou'))
                  : hasCaretaker
                      ? context.t('heatWhoNobody')
                      : '${context.t('heatWhoNobody')} · ${context.t('heatNoCaretakerNote')}',
              valueColor: lateDays > 0
                  ? AppColors.red700
                  : givenToCaretaker
                      ? AppColors.emerald700
                      : AppColors.neutral900,
              link: openTask != null && onChangeTask != null && (givenToCaretaker || !hasCaretaker)
                  ? link(const Key('changeHeatTask'), context.t('changeLink'), busy ? null : onChangeTask)
                  : hasCaretaker && (openTask == null || onChangeTask != null)
                      ? link(
                          const Key('assignHeatCheck'),
                          caretakerName != null
                              ? context.t('farrowingGiveTo', {'name': caretakerName!})
                              : context.t('heatWhoChoose'),
                          busy ? null : (openTask != null ? onChangeTask : onAssign),
                          give: true,
                        )
                      : null,
            )
          else if (caretakerView && !decided && openTaskKnown)
            // Caretaker: from their side — "You" for their own task, the
            // other caretaker's name for theirs, else the farm owner.
            // Read-only (the owner decides).
            whoLineRow(
              value: myTask
                  ? whoLine(context.t('heatWhoNobody'))
                  : givenToCaretaker
                      ? whoLine(othersName!)
                      : othersName!,
              valueColor: givenToCaretaker && lateDays > 0
                  ? AppColors.red700
                  : myTask
                      ? AppColors.emerald700
                      : AppColors.neutral900,
            )
          else if (openTask != null && !decided)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(
                context.t('heatTaskLine', {
                  'name': openTask!.assignedTo != null ? (openTask!.assigneeName ?? '—') : context.t('heatTaskYou'),
                  'date': short(openTask!.dueDate),
                }),
                key: const Key('heatOpenTask'),
                style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w500, color: AppColors.neutral600),
              ),
            ),
          if (block != null && block.key != 'recordAvailableFrom')
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text(
                context.t(block.key, {'date': block.date == null ? '' : short(block.date!)}),
                key: const Key('recordHeatCheckReason'),
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
              ),
            ),
          Padding(
            key: const Key('heatReminderLine'),
            padding: const EdgeInsets.only(top: 4),
            child: InkWell(
              // Owner: tap to change the reminder time (all sows), or her
              // task's time when the reminder is the task's.
              onTap: onAssign != null && !decided && (openTask == null || onChangeTask != null)
                  ? () => openTask != null ? onChangeTask!() : openHeatReminderQuickSheet(context)
                  : null,
              child: Row(
              children: [
                LucideIcon(!decided && !remindersOff && reminder != null ? Lucide.bell : Lucide.bellOff,
                    size: 14, color: AppColors.neutral500),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    '${!decided && remindersOff ? context.t('heatReminderOff') : !decided && reminder != null ? reminder : !decided && othersName != null ? (givenToCaretaker ? context.t('heatRemindersGoTo', {'name': othersName}) : context.t('heatRemindersGoToOwner')) : context.t('heatNoMoreReminders')}'
                    ' · ${mine.isEmpty ? context.t('heatNoResultShort') : context.t('heatChecksDoneCount', {'n': checksDoneOf(breeding.breedingDate, mine)})}',
                    style: TextStyle(
                      fontSize: 11,
                      color: AppColors.neutral500,
                      decoration: onAssign != null && !decided ? TextDecoration.underline : null,
                      decorationStyle: TextDecorationStyle.dotted,
                    ),
                  ),
                ),
              ],
            ),
            ),
          ),
          // A caretaker who can't decide: say who does, after the checks.
          if (caretakerView && onConfirm == null)
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: Text(
                context.t('heatOwnerDecides'),
                key: const Key('heatOwnerDecides'),
                style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
              ),
            ),
          if (onConfirm != null && onUnsuccessful != null) ...[
            const SizedBox(height: 12),
            if (todayString().compareTo(confirmFromDate(breeding.breedingDate)) < 0) ...[
              Text(
                context.t('confirmFromDay', {'date': context.fmtDate(confirmFromDate(breeding.breedingDate))}),
                key: const Key('caretakerConfirmFromDay'),
                style: const TextStyle(fontSize: 12, color: AppColors.amber700),
              ),
              const SizedBox(height: 8),
            ],
            Row(
              children: [
                Expanded(
                  child: status.suggestion == 'confirm'
                      ? ElevatedButton.icon(
                          key: const Key('caretakerConfirmPregnant'),
                          style: ElevatedButton.styleFrom(minimumSize: const Size.fromHeight(44)),
                          onPressed: busy || todayString().compareTo(confirmFromDate(breeding.breedingDate)) < 0
                              ? null
                              : () => _confirm(context, mine.isEmpty, status.phase == 'heat-seen' ? mine.lastWhere((c) => c.notPregnantSign, orElse: () => mine.last) : null),
                          icon: const LucideIcon(Lucide.circleCheck, size: 16),
                          label: Text(context.t('confirmPregnant')),
                        )
                      : OutlinedButton.icon(
                          key: const Key('caretakerConfirmPregnant'),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: AppColors.emerald700,
                            side: const BorderSide(color: AppColors.emerald600, width: 1.5),
                            minimumSize: const Size.fromHeight(44),
                          ),
                          onPressed: busy || todayString().compareTo(confirmFromDate(breeding.breedingDate)) < 0
                              ? null
                              : () => _confirm(context, mine.isEmpty, status.phase == 'heat-seen' ? mine.lastWhere((c) => c.notPregnantSign, orElse: () => mine.last) : null),
                          icon: const LucideIcon(Lucide.circleCheck, size: 16),
                          label: Text(context.t('confirmPregnant')),
                        ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: status.suggestion == 'unsuccessful'
                      ? ElevatedButton.icon(
                          key: const Key('caretakerUnsuccessful'),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppColors.red600,
                            foregroundColor: AppColors.white,
                            minimumSize: const Size.fromHeight(44),
                          ),
                          onPressed: busy ? null : onUnsuccessful,
                          icon: const LucideIcon(Lucide.circleX, size: 16),
                          label: Text(context.t('notPregnantButton')),
                        )
                      : OutlinedButton.icon(
                          key: const Key('caretakerUnsuccessful'),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: AppColors.red700,
                            backgroundColor: AppColors.red50,
                            side: const BorderSide(color: AppColors.red200),
                            minimumSize: const Size.fromHeight(44),
                          ),
                          onPressed: busy ? null : onUnsuccessful,
                          icon: const LucideIcon(Lucide.circleX, size: 16),
                          label: Text(context.t('notPregnantButton')),
                        ),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

/// "You saved No heat just now · Undo · 4:59" — your newest check, while it
/// can still be undone (5 minutes); gone after that. Same as Web.
class _UndoLine extends StatefulWidget {
  const _UndoLine({required this.checks, required this.onUndo});

  /// The viewer's own checks on this sow.
  final List<PregnancyCheck> checks;
  final Future<void> Function(PregnancyCheck check)? onUndo;

  @override
  State<_UndoLine> createState() => _UndoLineState();
}

class _UndoLineState extends State<_UndoLine> {
  Timer? _tick;

  PregnancyCheck? get _justSaved {
    for (final c in widget.checks.reversed) {
      if (undoLeft(c.createdAt) > Duration.zero) return c;
    }
    return null;
  }

  @override
  void initState() {
    super.initState();
    _tick = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted && _justSaved != null) setState(() {});
    });
  }

  @override
  void dispose() {
    _tick?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = _justSaved;
    if (c == null) return const SizedBox.shrink();
    return Container(
      key: const Key('heatUndoLine'),
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      decoration: BoxDecoration(
        color: AppColors.emerald50,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppColors.emerald200),
      ),
      child: Row(
        children: [
          Expanded(
            child: Text(
              context.t('heatUndoSavedLine', {'result': context.t(checkResultKeys[c.result] ?? 'heatResultNoHeatShort')}),
              style: const TextStyle(fontSize: 12, color: AppColors.emerald800),
            ),
          ),
          OutlinedButton(
            key: const Key('heatUndo'),
            onPressed: widget.onUndo == null ? null : () => widget.onUndo!(c),
            style: OutlinedButton.styleFrom(
              foregroundColor: AppColors.emerald700,
              backgroundColor: AppColors.white,
              side: const BorderSide(color: AppColors.emerald200),
              minimumSize: const Size(0, 30),
              padding: const EdgeInsets.symmetric(horizontal: 10),
              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              visualDensity: VisualDensity.compact,
              textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
            ),
            child: Text(context.t('heatUndoButton', {'time': undoClock(undoLeft(c.createdAt))})),
          ),
        ],
      ),
    );
  }
}
