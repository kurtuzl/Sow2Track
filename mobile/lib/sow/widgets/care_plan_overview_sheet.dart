import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/care_summary.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';
import '../../models/vaccination_record.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/snack.dart';
import '../../state/vaccination_controller.dart';
import 'stage_care_card.dart' show CareStatusPill;
import '../../shared/widgets/lucide_icons.dart';

/// Tapping the care row on a sow card: her whole plan for this stage at a
/// glance — done ones ticked, the next one highlighted, overdue in red — with
/// Mark done on each one that can be done now. Everything else (edit, add,
/// undo) stays on her full plan. Same as Web's `CarePlanOverviewModal`.
/// [controller] is the Owner's or the caretaker's own (null = view only).
Future<void> openCarePlanOverviewSheet(
  BuildContext context, {
  required String sowLabel,
  required bool afterFarrowing,
  required List<CareItem> items,
  required VaccinationController? controller,
  VoidCallback? onOpenFull,
}) {
  final title =
      '$sowLabel · ${context.tRead(afterFarrowing ? 'careAfterTitle' : 'careBeforeTitle')}';
  return showAppBottomSheet<void>(
    context,
    title: title,
    child: _CarePlanOverview(items: items, controller: controller, onOpenFull: onOpenFull),
  );
}

class _CarePlanOverview extends StatefulWidget {
  const _CarePlanOverview({required this.items, required this.controller, this.onOpenFull});

  final List<CareItem> items;
  final VaccinationController? controller;
  final VoidCallback? onOpenFull;

  @override
  State<_CarePlanOverview> createState() => _CarePlanOverviewState();
}

class _CarePlanOverviewState extends State<_CarePlanOverview> {
  late List<CareItem> _items = widget.items;
  String? _busyId;

  Future<void> _markDone(CareItem item) async {
    final c = widget.controller;
    if (c == null) return;
    setState(() => _busyId = item.record.id);
    try {
      await c.complete(item.record);
      final updated = c.records.where((r) => r.id == item.record.id).firstOrNull;
      if (!mounted) return;
      setState(() {
        _items = [
          for (final i in _items)
            if (i.record.id == item.record.id && updated != null)
              CareItem(
                record: updated,
                group: i.group,
                timingLabel: i.timingLabel,
                date: i.date,
                status: vaxRecordStatus(updated, today: todayString()),
              )
            else
              i,
        ];
        _busyId = null;
      });
      showSnack(context, context.tRead('recordMarkedDone'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _busyId = null);
      showSnack(context, describeError(error), isError: true);
    }
  }

  LucideGlyph _icon(VaccinationRecord r) => switch (r.category) {
        VaccinationRecord.categoryMedication => Lucide.pill,
        VaccinationRecord.categoryPractice => Lucide.hand,
        _ => Lucide.syringe,
      };

  @override
  Widget build(BuildContext context) {
    final counts = careCountsOf(_items);
    final next = nextCareItem(_items);
    String short(String? d) => d == null ? '—' : context.fmtDate(d).replaceFirst(RegExp(r',? \d{4}$'), '');
    return Column(
      key: const Key('careOverview'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          context.t('careDoneCount', {'done': counts.done, 'total': counts.total}),
          style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
        ),
        const SizedBox(height: 8),
        for (final item in _items)
          Builder(builder: (context) {
            final r = item.record;
            final kind = item.status.kind;
            final done = kind == VaxStatusKind.done;
            final isNext = next?.record.id == r.id;
            // Can be done now (its timing window is open) — else its status.
            final canNow = widget.controller != null &&
                !done &&
                kind != VaxStatusKind.missed &&
                kind != VaxStatusKind.waiting &&
                item.status.blockedKey == null;
            final (iconBg, iconFg) = done
                ? (AppColors.emerald50, AppColors.emerald600)
                : kind == VaxStatusKind.overdue
                    ? (AppColors.red50, AppColors.red600)
                    : (AppColors.pink50, AppColors.pink600);
            return Container(
              key: Key('careOverview-${r.id}'),
              margin: const EdgeInsets.only(bottom: 6),
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
              decoration: BoxDecoration(
                color: isNext ? AppColors.emerald50 : AppColors.white,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: isNext ? AppColors.emerald100 : AppColors.neutral100),
              ),
              child: Row(
                children: [
                  Container(
                    width: 32,
                    height: 32,
                    decoration: BoxDecoration(color: iconBg, shape: BoxShape.circle),
                    child: LucideIcon(done ? Lucide.circleCheck : _icon(r), size: 17, color: iconFg),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          r.type == VaccinationRecord.typePiglet
                              ? '${r.name} (${context.t('vaxPigletViewLabel')})'
                              : r.name,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w500,
                            color: done ? AppColors.neutral400 : AppColors.neutral900,
                            decoration: done ? TextDecoration.lineThrough : null,
                          ),
                        ),
                        Text(
                          [
                            short(item.date),
                            if (item.timingLabel != null) item.timingLabel!,
                            if (!done && (r.task?.assigneeName ?? '').isNotEmpty) r.task!.assigneeName!,
                            if (isNext) context.t('careOverviewNext'),
                          ].join(' · '),
                          style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  if (canNow)
                    FilledButton.icon(
                      key: Key('careOverviewDone-${r.id}'),
                      onPressed: _busyId == r.id ? null : () => _markDone(item),
                      icon: const LucideIcon(Lucide.circleCheck, size: 15),
                      label: Text(context.t('markDone')),
                      style: FilledButton.styleFrom(
                        backgroundColor: AppColors.emerald600,
                        visualDensity: VisualDensity.compact,
                        padding: const EdgeInsets.symmetric(horizontal: 10),
                        textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                      ),
                    )
                  else
                    CareStatusPill(status: item.status),
                ],
              ),
            );
          }),
        if (widget.onOpenFull != null) ...[
          const SizedBox(height: 10),
          OutlinedButton(
            key: const Key('careOverviewOpenFull'),
            onPressed: () {
              Navigator.of(context).pop();
              widget.onOpenFull!();
            },
            style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(44)),
            child: Text(context.t('careOverviewOpenFull')),
          ),
        ],
      ],
    );
  }
}
