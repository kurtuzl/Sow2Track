import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/owner_work.dart';
import '../../core/task_categories.dart';
import '../../i18n/t.dart';
import '../../models/task.dart';
import '../../models/vaccination_record.dart';
import '../../sow_condition/vaccination/vax_record_card.dart' show vaxCategoryStyle;
import '../../state/auth_controller.dart';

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
  });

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
    Color tint(Color c) => Color.alphaBlend(c.withValues(alpha: 0.3), AppColors.white);
    final (Color background, Color borderColor) = done
        ? (tint(AppColors.emerald50), AppColors.emerald100)
        : red
            ? (tint(AppColors.red50), AppColors.red200)
            : amber
                ? (tint(AppColors.amber50), AppColors.amber200)
                : (AppColors.white, AppColors.neutral200);
    final dueColor = red
        ? AppColors.red600
        : amber
            ? AppColors.amber600
            : AppColors.neutral500;
    String short(String d) => formatReadableDate(d, language).replaceFirst(RegExp(r',? \d{4}$'), '');

    final w = work;
    final String title;
    final IconData catIcon;
    final String catLabel;
    final CategoryConfig cfg;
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
        cfg = categoryConfig(TaskCategory.vaccination);
        title = r.name;
        catIcon = vax.icon;
        catLabel = context.t(vax.labelKey);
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
                ? context.t(days == -1 ? 'dueDaysAgoOne' : 'dueDaysAgoMany', {'n': -days})
                : days > 1 && days <= 30
                    ? context.t('dueInDaysMany', {'n': days})
                    : null;
        dueText = relative == null ? dateText : '$dateText ($relative)';
        subline = done && (r.completedBy != null || r.completedDate != null)
            ? (r.completedBy != null
                ? context.t('completedByNameOnDate', {'name': r.completedBy!, 'date': formatDate(r.completedDate)})
                : context.t('completedOnDateLabel', {'date': formatDate(r.completedDate)}))
            : null;
        canToggle = w.writable && !busy && (done || w.notBefore == null);
        if (!done && w.writable) {
          action = FilledButton.icon(
            key: Key('workMarkDone-${r.id}'),
            onPressed: canToggle ? onTogglePlan : null,
            icon: const Icon(Icons.check_circle_rounded, size: 16),
            label: Text(context.t('markDone')),
            style: _primary,
          );
          if (w.notBefore != null) {
            note = context.t('vaxCompletableFromLabel', {'date': formatDate(w.notBefore)});
          }
        }
      case HeatWork():
        final h = w.heat;
        cfg = categoryConfig(TaskCategory.heatCheck);
        title = context.t(h.round == 1 ? 'heatRowFirst' : 'heatRowSecond');
        catIcon = cfg.icon;
        catLabel = context.t(cfg.labelKey);
        sowLabel = h.sowNumber;
        final range = context.t('workCheckAnyDay', {'from': short(h.from), 'to': short(h.to)});
        dueText = done
            ? formatReadableDate(h.date, language)
            : h.state == 'missed'
                ? '$range · ${context.t('heatRowMissed')}'
                : h.state == 'due' && h.to == todayString()
                    ? '$range · ${context.t('workLastDayToday')}'
                    : range;
        subline = done && h.doneKey != null ? context.t(h.doneKey!, {'day': h.doneDay ?? 0}) : null;
        final canRecord = h.state == 'due' || h.state == 'missed';
        canToggle = canRecord && !busy;
        if (!done) {
          if (canRecord) {
            action = FilledButton.icon(
              key: Key('workRecordHeat-${h.breedingId}'),
              onPressed: busy ? null : onRecordHeat,
              icon: const Icon(Icons.fact_check_rounded, size: 16),
              label: Text(context.t('recordHeatCheck')),
              style: _primary,
            );
          } else {
            note = context.t('heatCalRecordFrom', {'date': short(h.from)});
          }
        }
    }

    final showEdit = w is PlanWork && !done && w.writable;
    return Container(
      key: Key('work-${w.id}'),
      padding: const EdgeInsets.fromLTRB(14, 14, 8, 14),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: borderColor),
        boxShadow: const [BoxShadow(color: Color(0x0A000000), blurRadius: 3, offset: Offset(0, 1))],
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.only(top: 2),
            child: InkWell(
              onTap: canToggle ? (w is PlanWork ? onTogglePlan : onRecordHeat) : null,
              customBorder: const CircleBorder(),
              child: Icon(
                done ? Icons.check_circle : Icons.circle_outlined,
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
                          color: done ? AppColors.neutral500 : AppColors.neutral900,
                          decoration: done ? TextDecoration.lineThrough : null,
                        ),
                      ),
                    ),
                    // A heat check: ✏️ only — it goes away by itself once recorded.
                    if (w is HeatWork && !done && onEditHeat != null)
                      _IconAction(
                        key: Key('workEditHeat-${w.heat.breedingId}-${w.heat.round}'),
                        icon: Icons.edit_rounded,
                        tooltip: context.t('edit'),
                        onTap: busy ? null : onEditHeat,
                      ),
                    if (showEdit) ...[
                      _IconAction(
                        icon: Icons.edit_rounded,
                        tooltip: context.t('edit'),
                        onTap: busy ? null : onEditPlan,
                      ),
                      const SizedBox(width: 4),
                      _IconAction(
                        icon: Icons.delete_rounded,
                        tooltip: context.t('delete'),
                        onTap: busy ? null : onDeletePlan,
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Icon(Icons.calendar_today_outlined, size: 13, color: dueColor),
                    const SizedBox(width: 4),
                    Flexible(
                      child: Text(
                        dueText,
                        key: const Key('workDueLine'),
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: red || amber ? FontWeight.w500 : FontWeight.w400,
                          color: dueColor,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    _Chip(label: catLabel, icon: catIcon, foreground: cfg.foreground, background: cfg.background, border: cfg.border),
                    _Chip(
                      label: sowLabel,
                      foreground: const Color(0xFFEC4899),
                      background: const Color(0xFFFDF2F8),
                      border: const Color(0xFFF9A8D4),
                    ),
                  ],
                ),
                if (subline != null) ...[
                  const SizedBox(height: 8),
                  Text(subline, style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
                ],
                if (action != null) ...[const SizedBox(height: 10), action],
                if (note != null) ...[
                  const SizedBox(height: 6),
                  Text(note, style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

final ButtonStyle _primary = FilledButton.styleFrom(
  backgroundColor: AppColors.emerald600,
  visualDensity: VisualDensity.compact,
  textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
);

class _Chip extends StatelessWidget {
  const _Chip({
    required this.label,
    required this.foreground,
    required this.background,
    required this.border,
    this.icon,
  });

  final String label;
  final IconData? icon;
  final Color foreground;
  final Color background;
  final Color border;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 12, color: foreground),
            const SizedBox(width: 4),
          ],
          Flexible(
            child: Text(label, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: foreground)),
          ),
        ],
      ),
    );
  }
}

class _IconAction extends StatelessWidget {
  const _IconAction({super.key, required this.icon, required this.tooltip, required this.onTap});

  final IconData icon;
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
          child: Icon(icon, size: 16, color: AppColors.neutral400),
        ),
      ),
    );
  }
}
