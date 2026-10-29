import 'package:flutter/material.dart';

import '../../shared/widgets/lucide_icons.dart';
import '../../pregnancy_check/heat_task_title.dart';

import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/owner_work.dart';
import '../../core/vaccination_timeline.dart' show isLockedPlan, isWeaningPlan;
import '../../i18n/t.dart';
import '../../models/task.dart';
import '../../models/vaccination_record.dart';
import '../../sow_condition/vaccination/vax_record_card.dart'
    show vaxCategoryStyle;
import '../../state/auth_controller.dart';
import 'task_card_parts.dart';

/// One of the Owner's own care items on the Tasks screen — a planned
/// vaccine / medication / practice, or a heat check — looking like a task
/// card. Same as Web's `OwnerWorkCard`.
class OwnerWorkCard extends StatelessWidget {
  const OwnerWorkCard({
    super.key,
    required this.work,
    required this.busy,
    required this.onTogglePlan,
    required this.onEditPlan,
    required this.onDeletePlan,
    required this.onRecordHeat,
    this.onEditHeat,
    this.onOpen,
    this.onRecordDone,
  });

  /// The link at the bottom: a heat check → its page (only her card, the
  /// banner); a plan → her Vaccination & Care page with it outlined.
  final VoidCallback? onOpen;

  /// A plan from a cycle that ended: record it as done (asks the day).
  final VoidCallback? onRecordDone;

  final OwnerWork work;
  final bool busy;

  /// A plan: Mark done / Undo.
  final VoidCallback onTogglePlan;
  final VoidCallback onEditPlan;
  final VoidCallback onDeletePlan;

  /// A heat check: record it for her, right here.
  final VoidCallback onRecordHeat;

  /// A heat check: ✏️ — who will do it.
  final VoidCallback? onEditHeat;

  @override
  Widget build(BuildContext context) {
    final language = context.watch<AuthController>().language;
    final done = work.state == WorkState.completed;
    final red = work.state == WorkState.overdue;
    final amber = work.state == WorkState.dueToday;
    final ended = work.state == WorkState.ended;
    Color tint(Color c) =>
        Color.alphaBlend(c.withValues(alpha: 0.3), AppColors.white);
    final (Color background, Color borderColor) = done
        ? (tint(AppColors.emerald50), AppColors.emerald100)
        : red
        ? (tint(AppColors.red50), AppColors.red200)
        : amber
        ? (tint(AppColors.amber50), AppColors.amber200)
        : ended
        ? (AppColors.neutral50, AppColors.neutral200)
        : (AppColors.white, AppColors.neutral200);
    final status = done
        ? CardStatus.completed
        : red
        ? CardStatus.overdue
        : amber
        ? CardStatus.dueToday
        : ended
        ? CardStatus.ended
        : CardStatus.upcoming;
    String short(String d) =>
        formatReadableDate(d, language).replaceFirst(RegExp(r',? \d{4}$'), '');

    final w = work;
    final String title;
    final Widget kindChip;
    final String sowLabel;
    final String dueText;
    final String? subline;
    final bool canToggle;
    Widget? action;
    String? note;
    switch (w) {
      case PlanWork():
        final r = w.record;
        final vax = vaxCategoryStyle(r.category);
        title = r.name;
        kindChip = KindChip(
          category: TaskCategory.vaccination,
          icon: vax.glyph,
          labelKey: vax.labelKey,
        );
        sowLabel = r.type == VaccinationRecord.typePiglet
            ? '${w.sow.tagId} · ${context.t('vaxPigletViewLabel')}'
            : w.sow.tagId;
        final days = daysFromToday(w.date);
        final dateText = !done && days == 0
            ? context.t('dueDateToday')
            : !done && days == 1
            ? context.t('dueDateTomorrow')
            : formatReadableDate(w.date, language);
        final relative = done
            ? null
            : days < 0 && days >= -30
            ? context.t(days == -1 ? 'dueDaysAgoOne' : 'dueDaysAgoMany', {
                'n': -days,
              })
            : days > 1 && days <= 30
            ? context.t('dueInDaysMany', {'n': days})
            : null;
        dueText = relative == null ? dateText : '$dateText ($relative)';
        // Done by the person looking at it: "Completed by you on …".
        final mine =
            r.completedByUid != null &&
            r.completedByUid == context.read<AuthController>().user?.uid;
        subline = done && (r.completedBy != null || r.completedDate != null)
            ? (mine
                  ? context.t('completedByYouOnDate', {
                      'date': formatDate(r.completedDate),
                    })
                  : r.completedBy != null
                  ? context.t('completedByNameOnDate', {
                      'name': r.completedBy!,
                      'date': formatDate(r.completedDate),
                    })
                  : context.t('completedOnDateLabel', {
                      'date': formatDate(r.completedDate),
                    }))
            : null;
        canToggle = w.writable && !busy && (done || w.notBefore == null);
        if (ended && onRecordDone != null) {
          action = FooterButton(
            key: Key('workRecordDone-${r.id}'),
            onPressed: busy ? null : onRecordDone,
            icon: Lucide.circleCheck,
            label: context.t('vaxRecordAsDone'),
          );
        } else if (!done && w.writable) {
          action = FooterButton(
            key: Key('workMarkDone-${r.id}'),
            onPressed: canToggle ? onTogglePlan : null,
            icon: Lucide.circleCheck,
            // Her Weaning: recorded in its window.
            label: context.t(
              isWeaningPlan(type: r.type, timingKey: r.timingKey, name: r.name)
                  ? 'recordWeaningButton'
                  : 'markDone',
            ),
          );
          if (w.notBefore != null) {
            note = context.t('vaxCompletableFromLabel', {
              'date': formatDate(w.notBefore),
            });
          }
        }
      case HeatWork():
        final h = w.heat;
        // Named like a heat check task: "2nd heat check - Bella".
        title = heatTaskTitle(context, h.sowNumber, h.round);
        kindChip = const KindChip(category: TaskCategory.heatCheck);
        sowLabel = h.sowNumber;
        final range = context.t('workCheckAnyDay', {
          'from': short(h.from),
          'to': short(h.to),
        });
        dueText = done
            ? formatReadableDate(h.date, language)
            : h.state == 'missed'
            ? '$range · ${context.t('heatRowMissed')}'
            : h.state == 'due' && h.to == todayString()
            ? '$range · ${context.t('workLastDayToday')}'
            : range;
        subline = done && h.doneKey != null
            ? context.t(h.doneKey!, {'day': h.doneDay ?? 0})
            : null;
        final canRecord = h.state == 'due' || h.state == 'missed';
        canToggle = canRecord && !busy;
        // Record it here — light grey until her window opens (like Mark
        // Done before its day). Not a plain "Mark Done": recording asks
        // whether she's in heat.
        if (!done) {
          action = FooterButton(
            key: Key(
              canRecord
                  ? 'workRecordHeat-${h.breedingId}'
                  : 'workRecordHeatLater-${h.breedingId}-${h.round}',
            ),
            onPressed: busy || !canRecord ? null : onRecordHeat,
            icon: Lucide.clipboardCheck,
            label: context.t('recordHeatCheck'),
          );
          if (!canRecord) {
            note = context.t('heatCalRecordFrom', {'date': short(h.from)});
          }
        }
    }

    // Planned automatically (pen cleaning / pen move / Weaning): no
    // Edit/Delete.
    final showEdit =
        w is PlanWork &&
        !done &&
        w.writable &&
        !isLockedPlan(
          type: w.record.type,
          timingKey: w.record.timingKey,
          name: w.record.name,
        );
    return Container(
      key: Key('work-${w.id}'),
      padding: const EdgeInsets.fromLTRB(14, 14, 8, 14),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: borderColor),
        boxShadow: const [
          BoxShadow(
            color: Color(0x0A000000),
            blurRadius: 3,
            offset: Offset(0, 1),
          ),
        ],
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.only(top: 2),
            child: InkWell(
              onTap: canToggle
                  ? (w is PlanWork ? onTogglePlan : onRecordHeat)
                  : null,
              customBorder: const CircleBorder(),
              child: LucideIcon(
                done ? Lucide.circleCheck : Lucide.circle,
                size: 24,
                color: done ? AppColors.emerald600 : AppColors.neutral300,
              ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Text(
                        title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 15,
                          height: 1.3,
                          fontWeight: FontWeight.w600,
                          color: done
                              ? AppColors.neutral500
                              : AppColors.neutral900,
                          decoration: done ? TextDecoration.lineThrough : null,
                        ),
                      ),
                    ),
                    StatusPill(status: status),
                    // A heat check: ✏️ only — it goes away by itself once recorded.
                    if (w is HeatWork && !done && onEditHeat != null)
                      _IconAction(
                        key: Key(
                          'workEditHeat-${w.heat.breedingId}-${w.heat.round}',
                        ),
                        icon: Lucide.squarePen,
                        tooltip: context.t('edit'),
                        onTap: busy ? null : onEditHeat,
                      ),
                    if (showEdit) ...[
                      _IconAction(
                        icon: Lucide.squarePen,
                        tooltip: context.t('edit'),
                        onTap: busy ? null : onEditPlan,
                      ),
                      const SizedBox(width: 4),
                      _IconAction(
                        icon: Lucide.trash2,
                        tooltip: context.t('delete'),
                        onTap: busy ? null : onDeletePlan,
                      ),
                    ],
                  ],
                ),
                // Line 1: kind + sow.
                const SizedBox(height: 10),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    kindChip,
                    SowTag(label: sowLabel),
                  ],
                ),
                // Line 2: when — calm grey (the status pill says if it's late).
                const SizedBox(height: 8),
                Row(
                  children: [
                    const LucideIcon(
                      Lucide.calendarDays,
                      size: 13,
                      color: AppColors.neutral500,
                    ),
                    const SizedBox(width: 4),
                    Flexible(
                      child: Text(
                        dueText,
                        key: const Key('workDueLine'),
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.neutral500,
                        ),
                      ),
                    ),
                  ],
                ),
                if (subline != null) ...[
                  const SizedBox(height: 6),
                  Text(
                    subline,
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.neutral500,
                    ),
                  ),
                ],
                // Line 3: a short note.
                if (note != null) ...[
                  const SizedBox(height: 6),
                  Text(
                    note,
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.neutral500,
                    ),
                  ),
                ],
                // Footer: one button left, the page link right.
                CardFooter(
                  action: action,
                  link: onOpen != null && !(w is HeatWork && done)
                      ? FooterLink(
                          key: Key('workOpen-${w.id}'),
                          label: context.t(
                            w is HeatWork ? 'openInGestation' : 'openInVaxCare',
                          ),
                          onTap: onOpen!,
                        )
                      : null,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _IconAction extends StatelessWidget {
  const _IconAction({
    super.key,
    required this.icon,
    required this.tooltip,
    required this.onTap,
  });

  final LucideGlyph icon;
  final String tooltip;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: InkWell(
        onTap: onTap,
        customBorder: const CircleBorder(),
        child: Padding(
          padding: const EdgeInsets.all(6),
          child: LucideIcon(icon, size: 16, color: AppColors.neutral400),
        ),
      ),
    );
  }
}
