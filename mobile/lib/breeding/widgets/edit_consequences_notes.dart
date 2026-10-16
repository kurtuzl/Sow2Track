import 'package:flutter/material.dart';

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
    final blue = [
      if (p.realGestation == null)
        context.t('editEfdMoves', {
          'from': formatDate(p.efdFrom),
          'to': formatDate(p.efdTo),
          'move': moveText(context, p.days),
        })
      else
        context.t('editRealGestation', {'n': p.realGestation!}),
      if (p.plansMoving > 0)
        context.t('editPlansMove', {
          'n': p.plansMoving,
          'move': moveText(context, p.days),
        }),
      if (p.tasksMoving > 0) context.t('editTasksMove', {'n': p.tasksMoving}),
      if (p.heatTasksMoving > 0)
        context.t('editHeatTasksMove', {'n': p.heatTasksMoving}),
      context.t('editAssessDays'),
      context.t('editDoneStays'),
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
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 8),
        FieldNote(
          key: const Key('editBreedingMoves'),
          tone: NoteTone.tip,
          text: '${context.t('editIfSave')}\n${_bullets(blue)}',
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

/// What a corrected farrowing date changes.
class FarrowingEditNotes extends StatelessWidget {
  const FarrowingEditNotes({super.key, required this.preview});

  final FarrowingEditPreview? preview;

  @override
  Widget build(BuildContext context) {
    final p = preview;
    if (p == null) return const SizedBox.shrink();
    final blue = [
      context.t('editWeaningMoves', {
        'from': formatDate(p.weaningFrom),
        'to': formatDate(p.weaningTo),
      }),
      if (p.plansMoving > 0)
        context.t('editLitterPlansMove', {
          'n': p.plansMoving,
          'move': moveText(context, p.days),
        }),
      if (p.tasksMoving > 0) context.t('editTasksMove', {'n': p.tasksMoving}),
      context.t('editDoneStays'),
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
          text: '${context.t('editIfSave')}\n${_bullets(blue)}',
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
