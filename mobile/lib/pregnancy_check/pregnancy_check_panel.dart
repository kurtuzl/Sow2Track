import 'package:flutter/material.dart';

import '../core/app_colors.dart';
import '../core/date_utils.dart';
import '../core/pregnancy_check.dart';
import '../i18n/t.dart';
import '../models/breeding.dart';
import '../shared/widgets/app_bottom_sheet.dart';
import '../shared/widgets/confirm_dialog.dart';
import 'heat_check_sheet.dart';
import 'heat_meaning_box.dart';
import '../core/gestation.dart';
import '../shared/widgets/lucide_icons.dart';
import '../shared/widgets/already_checked_dialog.dart';
import '../shared/widgets/who_box.dart';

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
  });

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
  final String? currentUid;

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
    // Someone already checked her today: ask before a second one.
    final today = todayString();
    final todays = checks.where((c) => c.breedingId == breeding.id && c.checkDate == today).lastOrNull;
    if (todays != null) {
      final ok = await confirmAlreadyCheckedToday(
        context,
        sow: breeding.sowNumber,
        byName: todays.checkedByName,
        byMe: currentUid != null && todays.checkedByUid == currentUid,
        heat: true,
      );
      if (!ok || !context.mounted) return;
    }
    final input = await showAppBottomSheet<HeatCheckInput>(
      context,
      title: '${context.tRead('recordHeatCheck')} · ${breeding.sowNumber}',
      child: HeatCheckSheet(
        breedingDate: breeding.breedingDate,
        checks: attemptChecks(checks, breeding.id, breeding.breedingDate),
        taskLine: openTask == null
            ? null
            : context.tRead('heatSheetTaskLine', {'date': _short(context, openTask!.dueDate)}),
      ),
    );
    if (input == null || !context.mounted) return;
    await onRecord(input);
  }

  /// Confirm with no heat check recorded: allowed, after a soft note.
  Future<void> _confirm(BuildContext context, bool noChecks) async {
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
    final givenToCaretaker = openTask?.assignedTo != null;
    final caretakerView = viewerCaretakerId != null;
    // The caretaker's own task (from their side).
    final myTask = caretakerView && openTask?.assignedTo == viewerCaretakerId;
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
          'missed' => AppColors.amber700,
          _ => AppColors.neutral400,
        };

    // One big number — her day — in an amber box, the same look as the Sows &
    // Boars card: what to do now, her two heat check windows on a line (done
    // ✓ green, heat seen red, open now amber) and each one's result.
    return Container(
      key: Key('pregnancyCheck-${breeding.id}'),
      margin: const EdgeInsets.only(top: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppColors.amber50,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.amber100),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Expanded(
                child: Text(
                  context.t('heatCheckDayLine', {'day': status.day}),
                  style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700, color: AppColors.amber900),
                ),
              ),
              Text(
                context.t('sowCardBredOn', {'date': short(breeding.breedingDate)}),
                style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.neutral600),
              ),
            ],
          ),
          const SizedBox(height: 2),
          Text(
            context.t(display.key, {
              'date': short(status.phase == 'before-first' ? status.windows.first.from : status.windows.second.from),
            }),
            key: Key('pregnancyCheckStatus-${status.phase}'),
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w500,
              color: display.tone == 'good'
                  ? AppColors.emerald700
                  : display.tone == 'bad'
                      ? AppColors.red700
                      : AppColors.amber900,
            ),
          ),
          const SizedBox(height: 10),
          _HeatWindowsLine(day: status.day, rows: rows),
          const SizedBox(height: 8),
          for (final r in rows)
            Padding(
              key: Key('heatRow-${r.round}-${r.kind}'),
              padding: const EdgeInsets.only(bottom: 6),
              child: Row(
                children: [
                  Text(
                    context.t(r.round == 1 ? 'heatRowFirst' : 'heatRowSecond'),
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.neutral700),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      '${short(r.window.from)} – ${short(r.window.to)}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
                    ),
                  ),
                  const SizedBox(width: 6),
                  // Wraps on a narrow phone rather than spilling off the edge.
                  Flexible(
                    child: Text(
                      rowText(r),
                      textAlign: TextAlign.end,
                      style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: rowColor(r)),
                    ),
                  ),
                ],
              ),
            ),
              ],
            ),
          ),
          // Her result so far, in plain words. Every section is always there
          // (with a "nothing yet" line), so cards never shift. Same as Web.
          const SizedBox(height: 8),
          if (meaningOfChecks(breeding.breedingDate, mine, today) case final meaning?)
            HeatMeaningBox(
              key: const Key('heatCheckResult'),
              meaning: meaning,
              title: context.t('heatResultSoFar'),
              text: context.t(meaning.key, {
                if (meaning.next != null) 'from': _short(context, meaning.next!.from),
                if (meaning.next != null) 'to': _short(context, meaning.next!.to),
              }),
            )
          else
            Container(
              key: const Key('heatCheckResultNone'),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              decoration: BoxDecoration(
                color: AppColors.neutral50,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppColors.neutral200),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    context.t('heatResultSoFar').toUpperCase(),
                    style: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      letterSpacing: 0.5,
                      color: AppColors.neutral500,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    status.phase == 'before-first' || status.phase == 'first-due'
                        ? context.t('heatNoResultYet', {
                            'from': short(status.windows.first.from),
                            'to': short(status.windows.first.to),
                          })
                        : context.t('heatNoResultYetSecond', {
                            'from': short(status.windows.second.from),
                            'to': short(status.windows.second.to),
                          }),
                    style: const TextStyle(fontSize: 14, color: AppColors.neutral600),
                  ),
                ],
              ),
            ),
          // Heat checks recorded — or "none yet".
          if (mine.isEmpty)
            Padding(
              key: const Key('heatCheckListNone'),
              padding: const EdgeInsets.only(top: 6),
              child: Row(
                children: [
                  Container(
                    width: 6,
                    height: 6,
                    decoration: const BoxDecoration(shape: BoxShape.circle, color: AppColors.neutral300),
                  ),
                  const SizedBox(width: 8),
                  Text(context.t('heatNoChecksYet'), style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
                ],
              ),
            ),
          for (final c in mine)
            Padding(
              key: Key('heatCheck-${c.id}'),
              padding: const EdgeInsets.only(top: 6),
              child: Row(
                children: [
                  Container(
                    width: 6,
                    height: 6,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: c.notPregnantSign ? AppColors.red500 : AppColors.emerald500,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      '${context.t('heatCheckDayLine', {'day': c.day})} · '
                      '${context.t(checkResultKeys[c.result] ?? 'heatResultNoHeatShort')} · '
                      '${context.t(checkMethodKeys[c.method] ?? 'heatMethodBoar')} · '
                      '${c.checkedByUid != null && c.checkedByUid == currentUid ? context.t('heatCheckByYou') : context.t('heatCheckByLine', {'name': c.checkedByName})}',
                      style: const TextStyle(fontSize: 12, color: AppColors.neutral700),
                    ),
                  ),
                  if (onDelete != null)
                    IconButton(
                      key: Key('removeHeatCheck-${c.id}'),
                      tooltip: context.t('removeHeatCheck'),
                      visualDensity: VisualDensity.compact,
                      iconSize: 16,
                      color: AppColors.neutral400,
                      onPressed: () => onDelete!(c),
                      icon: const LucideIcon(Lucide.trash2),
                    ),
                ],
              ),
            ),
          const SizedBox(height: 6),
          Text(context.t('heatCheckSuggestionNote'), style: const TextStyle(fontSize: 11, color: AppColors.neutral400)),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  key: const Key('recordHeatCheck'),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppColors.emerald700,
                    side: BorderSide(color: block == null ? AppColors.emerald200 : AppColors.neutral200),
                    minimumSize: const Size.fromHeight(40),
                  ),
                  onPressed: block == null && !busy ? () => _openSheet(context) : null,
                  icon: const LucideIcon(Lucide.clipboardCheck, size: 16),
                  label: Text(context.t('recordHeatCheck')),
                ),
              ),
            ],
          ),
          if (onAssign != null && decided)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: WhoBox(
                key: const Key('heatWho'),
                title: context.t('heatWhoTitle'),
                given: false,
                muted: true,
                valueKey: const Key('heatWhoDone'),
                value: context.t('heatWhoDone'),
              ),
            )
          else if (onAssign != null)
            // Owner: who checks her — the shared box: white = yours, green =
            // given to a caretaker. By WHO, not whether there's a task: You →
            // green "Give to caretaker" (your own task moves to them — no
            // second task); a caretaker → calm grey "Change". Same as "Next
            // check" and "Farrows her".
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: WhoBox(
                key: const Key('heatWho'),
                title: context.t('heatWhoTitle'),
                given: givenToCaretaker,
                late: lateDays > 0,
                valueKey: const Key('heatOpenTask'),
                value: openTask != null
                    ? whoLine(openTask!.assignedTo != null
                        ? (openTask!.assigneeName ?? '—')
                        : context.t('heatTaskYou'))
                    : hasCaretaker
                        ? context.t('heatWhoNobody')
                        : '${context.t('heatWhoNobody')} · ${context.t('heatNoCaretakerNote')}',
                noteKey: const Key('heatWhoNote'),
                // Giving it decides who is reminded; any caretaker can still record it.
                note: givenToCaretaker
                    ? context.t('heatGivenNoteAny', {'name': openTask!.assigneeName ?? '—'})
                    : context.t('heatMineNoteAny'),
                button: openTask != null && onChangeTask != null && (givenToCaretaker || !hasCaretaker)
                    ? WhoBoxButton(
                        buttonKey: const Key('changeHeatTask'),
                        label: context.t('changeLink'),
                        onPressed: busy ? null : onChangeTask,
                      )
                    : hasCaretaker && (openTask == null || onChangeTask != null)
                        ? WhoBoxButton(
                            buttonKey: const Key('assignHeatCheck'),
                            give: true,
                            label: caretakerName != null
                                ? context.t('farrowingGiveTo', {'name': caretakerName!})
                                : context.t('heatWhoChoose'),
                            onPressed: busy ? null : (openTask != null ? onChangeTask : onAssign),
                          )
                        : null,
              ),
            )
          else if (caretakerView && !decided && openTaskKnown)
            // Caretaker: the same box, from their side — "You" only for their
            // own task, else the farm owner. Read-only (the owner decides).
            Container(
              key: const Key('heatWho'),
              margin: const EdgeInsets.only(top: 8),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: myTask ? AppColors.emerald50 : AppColors.white,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: myTask ? AppColors.emerald300 : AppColors.neutral200),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    context.t('heatWhoTitle'),
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: myTask ? AppColors.emerald800 : AppColors.neutral600,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      if (myTask) ...[
                        const LucideIcon(Lucide.user, size: 18, color: AppColors.emerald700),
                        const SizedBox(width: 6),
                      ],
                      Expanded(
                        child: Text(
                          myTask ? whoLine(context.t('heatWhoNobody')) : context.t('heatWhoOwner'),
                          key: const Key('heatOpenTask'),
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: myTask && lateDays > 0
                                ? AppColors.red700
                                : myTask
                                    ? AppColors.emerald800
                                    : AppColors.neutral900,
                          ),
                        ),
                      ),
                    ],
                  ),
                  Padding(
                    padding: const EdgeInsets.only(top: 2),
                    child: Text(
                      context.t(myTask ? 'heatMineNote' : 'heatOwnerListNote'),
                      key: const Key('heatWhoNote'),
                      style: TextStyle(fontSize: 11, color: myTask ? AppColors.emerald700 : AppColors.neutral500),
                    ),
                  ),
                ],
              ),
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
            padding: const EdgeInsets.only(top: 8),
            child: Row(
              children: [
                LucideIcon(!decided && !remindersOff && reminder != null ? Lucide.bell : Lucide.bellOff,
                    size: 14, color: AppColors.neutral500),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    !decided && remindersOff
                        ? context.t('heatReminderOff')
                        : !decided && reminder != null
                            ? reminder
                            : context.t('heatNoMoreReminders'),
                    style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
                  ),
                ),
              ],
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
                              : () => _confirm(context, mine.isEmpty),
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
                              : () => _confirm(context, mine.isEmpty),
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

/// Her two heat check windows (Day 18–24, 38–45) on a line from breeding to
/// the decision day, with a dot for today: done ✓ green (red when heat was
/// seen), open now amber, missed red outline, upcoming amber outline. Same
/// as Web's and the Sows & Boars card.
class _HeatWindowsLine extends StatelessWidget {
  const _HeatWindowsLine({required this.day, required this.rows});

  final int day;
  final List<CheckRow> rows;

  static const double _days = secondWindowTo + 1;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      key: const Key('heatTimeline'),
      height: 16,
      child: LayoutBuilder(
        builder: (context, box) {
          final w = box.maxWidth;
          double x(num d) => (d / _days).clamp(0, 1) * w;
          return Stack(
            clipBehavior: Clip.none,
            children: [
              Positioned(
                left: 0,
                right: 0,
                top: 6,
                height: 4,
                child: Container(
                  decoration: BoxDecoration(color: AppColors.amber100, borderRadius: BorderRadius.circular(999)),
                ),
              ),
              for (final r in rows)
                Positioned(
                  left: x(r.round == 1 ? firstWindowFrom : secondWindowFrom),
                  width: x((r.round == 1 ? firstWindowTo - firstWindowFrom : secondWindowTo - secondWindowFrom) + 1),
                  top: 2,
                  height: 12,
                  child: Container(
                    decoration: BoxDecoration(
                      color: r.kind == 'done'
                          ? (r.bad ? AppColors.red500 : AppColors.emerald500)
                          : r.kind == 'due'
                              ? AppColors.amber500
                              : AppColors.white,
                      borderRadius: BorderRadius.circular(999),
                      border: r.kind == 'done' || r.kind == 'due'
                          ? null
                          : Border.all(color: r.kind == 'missed' ? AppColors.red200 : AppColors.amber200),
                    ),
                  ),
                ),
              Positioned(
                left: x(day.clamp(0, _days)) - 7,
                top: 1,
                child: Container(
                  width: 14,
                  height: 14,
                  decoration: BoxDecoration(
                    color: AppColors.amber700,
                    shape: BoxShape.circle,
                    border: Border.all(color: AppColors.white, width: 2),
                    boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 2)],
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}
