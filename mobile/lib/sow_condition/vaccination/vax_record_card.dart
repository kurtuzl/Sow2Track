import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';
import '../../models/vaccination_record.dart';

/// Category → icon + label key. Neutral, icon-only distinction — same rule
/// as Web's `categoryStyles.ts` (Syringe / Heart / Activity): color is
/// reserved for completion/urgency status, never for category.
({IconData icon, String labelKey}) vaxCategoryStyle(String category) =>
    switch (category) {
      VaccinationRecord.categoryMedication =>
        (icon: Icons.favorite_rounded, labelKey: 'medicationCategory'),
      VaccinationRecord.categoryPractice =>
        (icon: Icons.show_chart_rounded, labelKey: 'practiceCategory'),
      _ => (icon: Icons.vaccines_rounded, labelKey: 'vaccineCategory'),
    };

const List<String> vaxCategoryOrder = [
  VaccinationRecord.categoryVaccine,
  VaccinationRecord.categoryMedication,
  VaccinationRecord.categoryPractice,
];

/// Compact, tap-to-expand card for one record — Mobile port of Web's
/// `VaxRecordCard`: a planned card leads with category + urgency status, a
/// completed card leads with a checkmark + name and always shows its
/// completion date/by-whom. Expanding reveals notes and the actions.
class VaxRecordCard extends StatefulWidget {
  const VaxRecordCard({
    super.key,
    required this.record,
    required this.busy,
    required this.onComplete,
    required this.onUndo,
    required this.onEdit,
    required this.onDelete,
    this.readOnly = false,
    this.completableFrom,
    this.awaitingFarrowing = false,
  });

  /// An After Farrowing record planned during gestation: no date yet, and it
  /// can't be marked done until she farrows.
  final bool awaitingFarrowing;

  /// View-only (sow not in gestation/lactating, or a past cycle): no Mark
  /// Done / Undo / Edit / Delete — the server refuses them too.
  final bool readOnly;

  /// Earliest date Mark Done is allowed (the timing window's start); before
  /// it the button is disabled with "Can be done from {date}".
  final String? completableFrom;

  final VaccinationRecord record;
  final bool busy;
  final VoidCallback onComplete;
  final VoidCallback onUndo;
  final VoidCallback onEdit;
  final VoidCallback onDelete;

  @override
  State<VaxRecordCard> createState() => _VaxRecordCardState();
}

class _VaxRecordCardState extends State<VaxRecordCard> {
  bool _open = false;

  @override
  Widget build(BuildContext context) {
    final r = widget.record;
    final cat = vaxCategoryStyle(r.category);
    final today = todayString();

    final Color bg;
    final Color border;
    final Color statusColor;
    final Color accent;
    String statusText = '';
    if (r.completed) {
      bg = AppColors.emerald50;
      border = _open ? AppColors.emerald500 : AppColors.emerald200;
      accent = AppColors.emerald500;
      statusColor = AppColors.emerald700;
    } else {
      final urgency = recordUrgency(r, today);
      final daysUntil = r.scheduledDate == null
          ? null
          : vaxDaysBetween(today, r.scheduledDate!);
      switch (urgency) {
        case RecordUrgency.overdue:
          bg = AppColors.red50;
          border = _open ? AppColors.red500 : AppColors.red200;
          accent = AppColors.red500;
          statusColor = AppColors.red600;
        case RecordUrgency.dueSoon:
          bg = AppColors.amber50;
          border = _open ? AppColors.amber500 : AppColors.amber200;
          accent = AppColors.amber500;
          statusColor = AppColors.amber700;
        default:
          bg = AppColors.white;
          border = _open ? AppColors.neutral400 : AppColors.neutral200;
          accent = AppColors.neutral200;
          statusColor = AppColors.neutral500;
      }
      statusText = widget.awaitingFarrowing
          ? context.t('vaxDateAfterFarrowing')
          : daysUntil == null
          ? context.t('vaxPlannedStatus')
          : daysUntil < 0
              ? context.t('vaxOverdueDaysLabel', {'n': -daysUntil})
              : daysUntil == 0
                  ? context.t('vaxTodayExclaim')
                  : daysUntil <= 3
                      ? context.t('vaxDueInDaysLabel', {'n': daysUntil})
                      : context.t('vaxPlannedStatus');
    }

    // Second line: category, then status/date (planned) or completion
    // date/by-whom (completed).
    final meta = [
      context.t(cat.labelKey),
      if (r.completed) ...[
        if ((r.completedDate ?? '').isNotEmpty) formatDate(r.completedDate),
        if ((r.completedBy ?? '').isNotEmpty) r.completedBy!,
      ] else ...[
        statusText,
        if ((r.scheduledDate ?? '').isNotEmpty) formatDate(r.scheduledDate),
      ],
    ].join(' · ');

    return Material(
      color: bg,
      borderRadius: BorderRadius.circular(12),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => setState(() => _open = !_open),
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: border),
          ),
          child: IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Status strip — the card's colour cue, matching the legend.
                Container(width: 4, color: accent),
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(10, 10, 8, 10),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Row(
                          children: [
                            Container(
                              width: 32,
                              height: 32,
                              decoration: BoxDecoration(
                                color: AppColors.white,
                                shape: BoxShape.circle,
                                border: Border.all(color: border),
                              ),
                              child: Icon(
                                r.completed
                                    ? Icons.check_rounded
                                    : cat.icon,
                                size: 16,
                                color: r.completed
                                    ? AppColors.emerald600
                                    : AppColors.neutral500,
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    r.name,
                                    style: const TextStyle(
                                      fontSize: 14,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.neutral800,
                                    ),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    meta,
                                    style: TextStyle(
                                      fontSize: 12,
                                      fontWeight: r.completed
                                          ? FontWeight.w400
                                          : FontWeight.w600,
                                      color: statusColor,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            AnimatedRotation(
                              turns: _open ? 0.5 : 0,
                              duration: const Duration(milliseconds: 150),
                              child: const Icon(
                                Icons.expand_more_rounded,
                                size: 20,
                                color: AppColors.neutral400,
                              ),
                            ),
                          ],
                        ),
                        if (_open) _actions(context, r),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _actions(BuildContext context, VaccinationRecord r) {
    final busy = widget.busy;
    final completableFrom = widget.completableFrom;
    final notYetCompletable = !r.completed &&
        (widget.awaitingFarrowing ||
            (completableFrom != null &&
                completableFrom.compareTo(todayString()) > 0));
    return Padding(
      padding: const EdgeInsets.only(top: 10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (r.notes.trim().isNotEmpty) ...[
            Text(
              r.notes,
              style: const TextStyle(fontSize: 13, color: AppColors.neutral600),
            ),
            const SizedBox(height: 8),
          ],
          if (r.completed && (r.completionNotes ?? '').trim().isNotEmpty) ...[
            Text(
              r.completionNotes!,
              style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
            ),
            const SizedBox(height: 8),
          ],
          // One compact action row: the primary action, then Edit/Delete as
          // labelled icon buttons. None of it on a view-only record.
          if (!widget.readOnly) Row(
            children: [
              Expanded(
                child: SizedBox(
                  height: 40,
                  child: r.completed
                      ? OutlinedButton.icon(
                          onPressed: busy ? null : widget.onUndo,
                          icon: const Icon(Icons.undo_rounded, size: 18),
                          label: Text(
                            context.t('undoCompletion'),
                            overflow: TextOverflow.ellipsis,
                          ),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: AppColors.neutral700,
                            side: const BorderSide(color: AppColors.neutral200),
                            backgroundColor: AppColors.white,
                            padding: const EdgeInsets.symmetric(horizontal: 10),
                          ),
                        )
                      : ElevatedButton.icon(
                          key: const Key('vaxMarkDone'),
                          onPressed: busy || notYetCompletable ? null : widget.onComplete,
                          icon: busy
                              ? const SizedBox(
                                  width: 16,
                                  height: 16,
                                  child: CircularProgressIndicator(
                                      strokeWidth: 2),
                                )
                              : const Icon(Icons.check_rounded, size: 18),
                          label: Text(
                            widget.awaitingFarrowing
                                ? context.t('vaxDoneAfterFarrowingLabel')
                                : notYetCompletable
                                ? context.t('vaxCompletableFromLabel',
                                    {'date': formatDate(widget.completableFrom)})
                                : context.t('markDone'),
                            overflow: TextOverflow.ellipsis,
                          ),
                          style: ElevatedButton.styleFrom(
                            padding: const EdgeInsets.symmetric(horizontal: 10),
                          ),
                        ),
                ),
              ),
              const SizedBox(width: 8),
              _IconAction(
                icon: Icons.edit_rounded,
                tooltip: context.t('edit'),
                color: AppColors.neutral700,
                background: AppColors.white,
                border: AppColors.neutral200,
                onTap: busy ? null : widget.onEdit,
              ),
              const SizedBox(width: 8),
              _IconAction(
                icon: Icons.delete_rounded,
                tooltip: context.t('delete'),
                color: AppColors.red600,
                background: AppColors.red50,
                border: AppColors.red200,
                onTap: busy ? null : widget.onDelete,
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _IconAction extends StatelessWidget {
  const _IconAction({
    required this.icon,
    required this.tooltip,
    required this.color,
    required this.background,
    required this.border,
    required this.onTap,
  });

  final IconData icon;
  final String tooltip;
  final Color color;
  final Color background;
  final Color border;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: Semantics(
        button: true,
        label: tooltip,
        child: Material(
          color: background,
          borderRadius: BorderRadius.circular(12),
          child: InkWell(
            borderRadius: BorderRadius.circular(12),
            onTap: onTap,
            child: Container(
              width: 44,
              height: 40,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: border),
              ),
              child: Icon(icon,
                  size: 18,
                  color: onTap == null ? color.withValues(alpha: 0.4) : color),
            ),
          ),
        ),
      ),
    );
  }
}
