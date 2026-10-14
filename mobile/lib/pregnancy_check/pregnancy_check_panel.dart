import 'package:flutter/material.dart';

import '../core/app_colors.dart';
import '../core/date_utils.dart';
import '../core/pregnancy_check.dart';
import '../i18n/t.dart';
import '../models/breeding.dart';
import '../shared/widgets/app_bottom_sheet.dart';
import '../shared/widgets/confirm_dialog.dart';
import 'heat_check_sheet.dart';
import '../core/gestation.dart';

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
    this.openTask,
    this.onChangeTask,
    this.onConfirm,
    this.onUnsuccessful,
    this.busy = false,
  });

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

  /// Her open Heat Check task (one per sow) — shown instead of Assign.
  final OpenHeatTask? openTask;

  /// "Change" on her open task's line — reassign it (caretaker / yourself)
  /// or move its date, without making a second task. Null = not shown.
  final VoidCallback? onChangeTask;

  /// A caretaker with the Owner's "Decide Pregnancy" switch on.
  final Future<void> Function()? onConfirm;
  final Future<void> Function()? onUnsuccessful;
  final bool busy;

  static ({Color bg, Color fg}) _tone(String tone) => switch (tone) {
        'due' => (bg: AppColors.blue50, fg: AppColors.blue800),
        'missed' => (bg: AppColors.amber50, fg: AppColors.amber900),
        'good' => (bg: AppColors.emerald50, fg: AppColors.emerald800),
        'bad' => (bg: AppColors.red50, fg: AppColors.red700),
        _ => (bg: AppColors.neutral100, fg: AppColors.neutral700),
      };

  Future<void> _openSheet(BuildContext context) async {
    final input = await showAppBottomSheet<HeatCheckInput>(
      context,
      title: '${context.tRead('recordHeatCheck')} · ${breeding.sowNumber}',
      child: HeatCheckSheet(breedingDate: breeding.breedingDate),
    );
    if (input == null || !context.mounted) return;
    await onRecord(input);
  }

  /// Confirm with no heat check recorded: allowed, after a soft note.
  Future<void> _confirm(BuildContext context, bool noChecks) async {
    if (noChecks) {
      final ok = await showConfirmDialog(
        context,
        icon: Icons.help_outline_rounded,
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
    final tone = _tone(display.tone);
    String short(String d) => _short(context, d);
    final block = recordBlockOf(status);
    final givenToCaretaker = openTask?.assignedTo != null;
    // The next reminder: her task's (before its time), else the heat check one.
    final line = reminderLineOf(status, today);
    final reminder = openTask != null
        ? context.t('heatTaskReminderLine', {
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
    final remindersOff = remindersOn == false && openTask == null;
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

    return Container(
      key: Key('pregnancyCheck-${breeding.id}'),
      margin: const EdgeInsets.only(top: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  context.t('pregnancyCheckTitle').toUpperCase(),
                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, letterSpacing: 0.4, color: AppColors.neutral500),
                ),
              ),
              Text(
                context.t('heatCheckDayLine', {'day': status.day}),
                style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.neutral500),
              ),
            ],
          ),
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
                  Text(
                    rowText(r),
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: rowColor(r)),
                  ),
                ],
              ),
            ),
          Container(
            key: Key('pregnancyCheckStatus-${status.phase}'),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
            decoration: BoxDecoration(color: tone.bg, borderRadius: BorderRadius.circular(8)),
            child: Text(
              context.t(display.key, {
                'date': short(status.phase == 'before-first' ? status.windows.first.from : status.windows.second.from),
              }),
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: tone.fg),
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
                      icon: const Icon(Icons.delete_outline_rounded),
                    ),
                ],
              ),
            ),
          if (decided) ...[
            const SizedBox(height: 6),
            Text(context.t('heatCheckSuggestionNote'), style: const TextStyle(fontSize: 11, color: AppColors.neutral400)),
          ],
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
                  icon: const Icon(Icons.assignment_turned_in_outlined, size: 16),
                  label: Text(context.t('recordHeatCheck')),
                ),
              ),
            ],
          ),
          if (onAssign != null && !decided)
            // Owner: who checks her — you, unless you give it to her caretaker.
            // White = yours; green = given to her caretaker.
            Container(
              key: const Key('heatWho'),
              margin: const EdgeInsets.only(top: 8),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: givenToCaretaker ? AppColors.emerald50 : AppColors.white,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: givenToCaretaker ? AppColors.emerald300 : AppColors.neutral200),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    context.t('heatWhoTitle'),
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: givenToCaretaker ? AppColors.emerald800 : AppColors.neutral600,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      if (givenToCaretaker) ...[
                        const Icon(Icons.person_outline_rounded, size: 18, color: AppColors.emerald700),
                        const SizedBox(width: 6),
                      ],
                      Expanded(
                        child: Text(
                          openTask != null
                              ? context.t('heatWhoLine', {
                                  'name': openTask!.assignedTo != null
                                      ? (openTask!.assigneeName ?? '—')
                                      : context.t('heatTaskYou'),
                                  'date': short(openTask!.dueDate),
                                })
                              : hasCaretaker
                                  ? context.t('heatWhoNobody')
                                  : '${context.t('heatWhoNobody')} · ${context.t('heatNoCaretakerNote')}',
                          key: const Key('heatOpenTask'),
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: givenToCaretaker ? AppColors.emerald800 : AppColors.neutral900,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      if (openTask != null && onChangeTask != null)
                        // Calm grey: not something you need to do.
                        OutlinedButton.icon(
                          key: const Key('changeHeatTask'),
                          onPressed: busy ? null : onChangeTask,
                          style: OutlinedButton.styleFrom(
                            foregroundColor: AppColors.neutral700,
                            backgroundColor: AppColors.white,
                            side: const BorderSide(color: AppColors.neutral300),
                            minimumSize: const Size(0, 36),
                            padding: const EdgeInsets.symmetric(horizontal: 12),
                            textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                          ),
                          icon: const Icon(Icons.edit_outlined, size: 16),
                          label: Text(context.t('changeLink')),
                        )
                      else if (openTask == null && hasCaretaker)
                        FilledButton.icon(
                          key: const Key('assignHeatCheck'),
                          onPressed: busy ? null : onAssign,
                          style: FilledButton.styleFrom(
                            backgroundColor: AppColors.emerald600,
                            foregroundColor: AppColors.white,
                            minimumSize: const Size(0, 36),
                            padding: const EdgeInsets.symmetric(horizontal: 12),
                            textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                          ),
                          icon: const Icon(Icons.person_add_alt_1_rounded, size: 16),
                          label: Text(context.t('heatWhoChoose')),
                        ),
                    ],
                  ),
                  // Always one note line — so every card's box is the same height.
                  Padding(
                    padding: const EdgeInsets.only(top: 2),
                    child: Text(
                      givenToCaretaker
                          ? context.t('heatGivenNote', {'name': openTask!.assigneeName ?? '—'})
                          : context.t('heatMineNote'),
                      key: const Key('heatWhoNote'),
                      style: TextStyle(
                        fontSize: 11,
                        color: givenToCaretaker ? AppColors.emerald700 : AppColors.neutral500,
                      ),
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
          if (!decided && (remindersOff || reminder != null))
            Padding(
              key: const Key('heatReminderLine'),
              padding: const EdgeInsets.only(top: 8),
              child: Row(
                children: [
                  Icon(remindersOff ? Icons.notifications_off_outlined : Icons.notifications_none_rounded,
                      size: 14, color: AppColors.neutral500),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      remindersOff ? context.t('heatReminderOff') : reminder!,
                      style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
                    ),
                  ),
                ],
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
                          icon: const Icon(Icons.check_circle_rounded, size: 16),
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
                          icon: const Icon(Icons.check_circle_rounded, size: 16),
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
                          icon: const Icon(Icons.cancel_rounded, size: 16),
                          label: Text(context.t('unsuccessful')),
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
                          icon: const Icon(Icons.cancel_rounded, size: 16),
                          label: Text(context.t('unsuccessful')),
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
