import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/owner_work.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/sow.dart';
import '../../models/task.dart';
import '../../models/vaccination_record.dart';

/// On track / due today / overdue — the colour of a caretaker's card edge,
/// pill and To do tile. Same as Web's `caretakerTone`.
enum CaretakerTone { ok, today, late }

CaretakerTone caretakerToneOf(int overdue, int dueToday) => overdue > 0
    ? CaretakerTone.late
    : dueToday > 0
        ? CaretakerTone.today
        : CaretakerTone.ok;

/// Their pen cleaning / pen move for the sows they farrow — counted with
/// their tasks, as on their phone and on Web.
List<PlanWork> caretakerPenWork({
  required List<VaccinationRecord> records,
  required List<Sow> sows,
  required List<Breeding> breedings,
  required String caretakerId,
  required String today,
}) =>
    ownerPlanWork(records, sows, breedings, today, caretakerId: caretakerId);

bool penIsOpen(PlanWork w) =>
    w.state == WorkState.overdue || w.state == WorkState.dueToday || w.state == WorkState.upcoming;

/// A caretaker's workload in numbers — their tasks plus their pen work.
class CaretakerCounts {
  CaretakerCounts({required List<Task> tasks, required List<PlanWork> pen, required String today})
      : open = tasks.where((t) => !t.completed).length + pen.where(penIsOpen).length,
        done = tasks.where((t) => t.completed).length + pen.where((w) => w.state == WorkState.completed).length,
        overdue = tasks.where((t) => !t.completed && t.dueDate.compareTo(today) < 0).length +
            pen.where((w) => w.state == WorkState.overdue).length,
        dueToday = tasks.where((t) => !t.completed && t.dueDate == today).length +
            pen.where((w) => w.state == WorkState.dueToday).length,
        upcoming = tasks.where((t) => !t.completed && t.dueDate.compareTo(today) > 0).length +
            pen.where((w) => w.state == WorkState.upcoming).length,
        nextDate = [
          for (final t in tasks)
            if (!t.completed) t.dueDate,
          for (final w in pen)
            if (penIsOpen(w)) w.date,
        ].fold<String?>(null, (a, d) => a == null || d.compareTo(a) < 0 ? d : a);

  final int open;
  final int done;
  final int overdue;
  final int dueToday;
  final int upcoming;

  /// Their soonest open task's day.
  final String? nextDate;

  CaretakerTone get tone => caretakerToneOf(overdue, dueToday);
}

/// On track (green) / Due today (amber) / N overdue (red).
class CaretakerStatusPill extends StatelessWidget {
  const CaretakerStatusPill({super.key, required this.counts});

  final CaretakerCounts counts;

  @override
  Widget build(BuildContext context) {
    final tone = counts.tone;
    final (bg, border, fg, dot) = switch (tone) {
      CaretakerTone.late => (AppColors.red50, AppColors.red200, AppColors.red700, AppColors.red500),
      CaretakerTone.today => (AppColors.amber50, AppColors.amber200, AppColors.amber700, AppColors.amber500),
      CaretakerTone.ok => (AppColors.emerald50, AppColors.emerald200, AppColors.emerald700, AppColors.emerald500),
    };
    return Container(
      key: const Key('team-member-status'),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(width: 6, height: 6, decoration: BoxDecoration(color: dot, shape: BoxShape.circle)),
          const SizedBox(width: 6),
          Text(
            tone == CaretakerTone.late
                ? context.t('vaxOverdueCount', {'n': counts.overdue})
                : tone == CaretakerTone.today
                    ? context.t('ctStatusDueToday')
                    : context.t('ctStatusOnTrack'),
            style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: fg),
          ),
        ],
      ),
    );
  }
}

/// The green circle with their first letter (a white ring).
class CaretakerAvatar extends StatelessWidget {
  const CaretakerAvatar({super.key, required this.name, this.size = 40});

  final String name;
  final double size;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: AppColors.emerald600,
        shape: BoxShape.circle,
        border: Border.all(color: AppColors.white, width: 3),
      ),
      child: Text(
        name.isNotEmpty ? name[0].toUpperCase() : '?',
        style: TextStyle(fontSize: size * 0.4, fontWeight: FontWeight.w600, color: AppColors.white),
      ),
    );
  }
}
