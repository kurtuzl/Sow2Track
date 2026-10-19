import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/edit_consequences.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/form_notes.dart';

/// "3 days earlier" / "1 day later".
String moveText(BuildContext context, int days, {bool listen = true}) {
  final n = days.abs();
  final key = days < 0
      ? (n == 1 ? 'oneDayEarlier' : 'nDaysEarlier')
      : (n == 1 ? 'oneDayLater' : 'nDaysLater');
  return listen ? context.t(key, {'n': n}) : context.tRead(key, {'n': n});
}

/// "Saved · 4 care items moved 3 days earlier", or null when nothing moved.
String? movedSnack(
  BuildContext context,
  ({int plans, int heatTasks, int days})? moved,
) {
  if (moved == null || moved.days == 0) return null;
  final n = moved.plans + moved.heatTasks;
  if (n == 0) return null;
  return context.tRead('editMovedToast', {
    'n': n,
    'move': moveText(context, moved.days, listen: false),
  });
}

String _bullets(List<String> lines) => lines.map((l) => '• $l').join('\n');

/// What a corrected breeding date changes: blue (what moves), amber (look).
class BreedingEditNotes extends StatelessWidget {
  const BreedingEditNotes({super.key, required this.preview});

  final BreedingEditPreview? preview;

  @override
  Widget build(BuildContext context) {
    final p = preview;
    if (p == null) return const SizedBox.shrink();
    String short(String iso) =>
        context.fmtDate(iso).replaceFirst(RegExp(r',? \d{4}$'), '');
    // "Nov 1 – 7" within a month; "Oct 28 – Nov 3" across two.
    String range(({String from, String to}) w) {
      final a = short(w.from), b = short(w.to);
      final am = a.split(' ').first, bm = b.split(' ').first;
      return am == bm ? '$a – ${b.substring(bm.length + 1)}' : '$a – $b';
    }
    // Before → after, one row each: expected farrowing, then her heat checks.
    final rows = <({String label, String from, String to, String? note})>[
      if (p.realGestation == null)
        (
          label: context.t('editRowFarrowing'),
          from: short(p.efdFrom),
          to: short(p.efdTo),
          note: moveText(context, p.days),
        ),
      if (p.heatWindows case final w?) ...[
        (label: context.t('heatRowFirst'), from: range(w.before.first), to: range(w.after.first), note: null),
        (label: context.t('heatRowSecond'), from: range(w.before.second), to: range(w.after.second), note: null),
      ],
    ];
    // Not possible: the date would be after a recorded check.
    if (p.block case final block?) {
      return Padding(
        padding: const EdgeInsets.only(top: 8),
        child: FieldNote(
          key: const Key('editBreedingBlocked'),
          tone: NoteTone.error,
          text: context.t(
            block.kind == 'heat' ? 'editAfterHeatCheck' : 'editAfterHealthCheck',
            {'date': formatDate(block.date)},
          ),
        ),
      );
    }
    final blue = [
      if (p.realGestation != null)
        context.t('editRealGestation', {'n': p.realGestation!}),
      if (p.plansMoving > 0)
        context.t('editPlansMove', {
          'n': p.plansMoving,
          'move': moveText(context, p.days),
        }),
      if (p.tasksMoving > 0) context.t('editTasksMove', {'n': p.tasksMoving}),
      if (p.heatTasksMoving > 0)
        context.t('editHeatTasksMove', {'n': p.heatTasksMoving}),
      if (p.hasHealthChecks) context.t('editAssessDays'),
      if (p.hasDoneCare) context.t('editDoneStays'),
    ];
    final amber = [
      if (p.pastPlans.isNotEmpty)
        context.t('editPastPlans', {
          'n': p.pastPlans.length,
          'list': p.pastPlans
              .map((x) => '${x.name} → ${formatDate(x.date)}')
              .join(', '),
        }),
      if (p.checkDays.isNotEmpty)
        context.t('editChecksDays', {
          'list': p.checkDays
              .map((d) => context.t('vaxDayN', {'n': d}))
              .join(', '),
        }),
      if (p.otherBefore.isNotEmpty)
        context.t('editOtherBefore', {'list': p.otherBefore.join(', ')}),
      if (p.firstMissedNow case final w?)
        context.t('editFirstCheckMissed', {'from': short(w.from), 'to': short(w.to)}),
      for (final c in p.checksTooEarly)
        context.t('editCheckTooEarly', {'date': short(c.date), 'day': c.day}),
      if (p.confirmedTooEarlyDay != null)
        context.t('editConfirmedTooEarly', {'day': p.confirmedTooEarlyDay!}),
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 8),
        FieldNote(
          key: const Key('editBreedingMoves'),
          tone: NoteTone.tip,
          text: context.t('editIfSave'),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (rows.isNotEmpty) ...[
                const SizedBox(height: 6),
                _DatesTable(
                  key: const Key('editBreedingDates'),
                  now: context.t('editColNow'),
                  next: context.t('editColNew'),
                  rows: rows,
                ),
              ],
              if (p.heatWindows != null) ...[
                const SizedBox(height: 4),
                Text(context.t('editRemindersFollow'), style: const TextStyle(fontSize: 12, color: AppColors.blue600)),
              ],
              if (blue.isNotEmpty) ...[
                const SizedBox(height: 6),
                Text(_bullets(blue), style: const TextStyle(fontSize: 13, color: AppColors.blue700, height: 1.35)),
              ],
            ],
          ),
        ),
        if (amber.isNotEmpty) ...[
          const SizedBox(height: 8),
          FieldNote(
            key: const Key('editBreedingWarns'),
            tone: NoteTone.warn,
            text: _bullets(amber),
          ),
        ],
      ],
    );
  }
}

/// Before → after dates, one row each — easy to compare at a glance.
class _DatesTable extends StatelessWidget {
  const _DatesTable({super.key, required this.now, required this.next, required this.rows});

  final String now;
  final String next;
  final List<({String label, String from, String to, String? note})> rows;

  @override
  Widget build(BuildContext context) {
    // Same-width digits and fixed columns: nothing shifts when the date changes.
    const digits = [FontFeature.tabularFigures()];
    const head = TextStyle(fontSize: 10, fontWeight: FontWeight.w600, letterSpacing: 0.4, color: AppColors.blue600);
    const label = TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.blue700);
    const was = TextStyle(fontSize: 12, color: AppColors.blue600, fontFeatures: digits);
    const isNow = TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.blue700, fontFeatures: digits);
    TableRow line(List<Widget> cells, {bool top = true}) => TableRow(
      decoration: top
          ? const BoxDecoration(border: Border(top: BorderSide(color: AppColors.blue200)))
          : null,
      children: [for (final c in cells) Padding(padding: const EdgeInsets.symmetric(vertical: 4), child: c)],
    );
    return Table(
      columnWidths: const {0: FractionColumnWidth(0.38), 1: FractionColumnWidth(0.28), 2: FractionColumnWidth(0.34)},
      defaultVerticalAlignment: TableCellVerticalAlignment.top,
      children: [
        line([const SizedBox.shrink(), Text(now.toUpperCase(), style: head), Text(next.toUpperCase(), style: head)], top: false),
        for (final r in rows)
          line([
            Text(r.label, style: label),
            Text(r.from, style: was),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(r.to, style: isNow),
                if (r.note != null) Text(r.note!, style: const TextStyle(fontSize: 11, color: AppColors.blue600)),
              ],
            ),
          ]),
      ],
    );
  }
}

/// What a corrected farrowing date changes.
class FarrowingEditNotes extends StatelessWidget {
  const FarrowingEditNotes({super.key, required this.preview});

  final FarrowingEditPreview? preview;

  @override
  Widget build(BuildContext context) {
    final p = preview;
    if (p == null) return const SizedBox.shrink();
    String short(String iso) =>
        context.fmtDate(iso).replaceFirst(RegExp(r',? \d{4}$'), '');
    final blue = [
      if (p.plansMoving > 0)
        context.t('editLitterPlansMove', {
          'n': p.plansMoving,
          'move': moveText(context, p.days),
        }),
      if (p.tasksMoving > 0) context.t('editTasksMove', {'n': p.tasksMoving}),
      if (p.doneCount > 0) context.t('editDoneLitterStays', {'n': p.doneCount}),
    ];
    final amber = [
      if (p.pastPlans.isNotEmpty)
        context.t('editPastPlans', {
          'n': p.pastPlans.length,
          'list': p.pastPlans
              .map((x) => '${x.name} → ${formatDate(x.date)}')
              .join(', '),
        }),
      if (p.doneBefore > 0) context.t('editDoneBefore', {'n': p.doneBefore}),
      if (p.closes) context.t('editCloses'),
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 8),
        FieldNote(
          key: const Key('editFarrowingMoves'),
          tone: NoteTone.tip,
          text: context.t('editIfSave'),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SizedBox(height: 6),
              _DatesTable(
                key: const Key('editFarrowingDates'),
                now: context.t('editColNow'),
                next: context.t('editColNew'),
                rows: [
                  (
                    label: context.t('editRowWeaning'),
                    from: short(p.weaningFrom),
                    to: short(p.weaningTo),
                    note: moveText(context, p.days),
                  ),
                ],
              ),
              if (blue.isNotEmpty) ...[
                const SizedBox(height: 6),
                Text(_bullets(blue), style: const TextStyle(fontSize: 13, color: AppColors.blue700, height: 1.35)),
              ],
            ],
          ),
        ),
        if (amber.isNotEmpty) ...[
          const SizedBox(height: 8),
          FieldNote(
            key: const Key('editFarrowingWarns'),
            tone: NoteTone.warn,
            text: _bullets(amber),
          ),
        ],
      ],
    );
  }
}
