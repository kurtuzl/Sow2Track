import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../shared/widgets/lucide_icons.dart';

import '../../core/date_utils.dart';
import '../../core/heat_calendar.dart';
import '../../core/pregnancy_check.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../pregnancy_check/assign_heat_check_sheet.dart';
import '../../pregnancy_check/record_heat_check.dart';
import '../../state/my_caretaker_controller.dart';
import '../../state/pregnancy_check_controller.dart';
import '../calendar_event.dart';
import 'cal_detail.dart';

/// A heat check window on the calendar: which check, when, who checks her,
/// and — while she's waiting — Record (for this sow, right here) / Assign.
/// Same as Web's heat detail.
Future<void> openHeatWindowSheet(
  BuildContext context, {
  required HeatWindowEntry heat,
  required Breeding? breeding,
  required bool hasCaretaker,
  required List<PregnancyCheck> checks,
  required bool canRecord,
  required bool canAssign,
  // Records the check (Owner's or the caretaker's controller).
  PregnancyCheckController? checkController,
  Future<void> Function()? onRecorded,
  // "Open in Breeding & Farrowing": her card, just her.
  VoidCallback? onOpenIn,
}) => showAppBottomSheet<void>(
  context,
  title: heat.sowNumber,
  child: _HeatWindowDetail(
    heat: heat,
    breeding: breeding,
    hasCaretaker: hasCaretaker,
    checks: checks,
    canRecord: canRecord && checkController != null,
    canAssign: canAssign,
    checkController: checkController,
    onRecorded: onRecorded,
    onOpenIn: onOpenIn,
    // The calendar's own context: this sheet closes before the form opens.
    hostContext: context,
  ),
);

class _HeatWindowDetail extends StatelessWidget {
  const _HeatWindowDetail({
    required this.heat,
    required this.breeding,
    required this.hasCaretaker,
    required this.checks,
    required this.canRecord,
    required this.canAssign,
    this.checkController,
    this.onRecorded,
    this.onOpenIn,
    required this.hostContext,
  });

  final VoidCallback? onOpenIn;

  final PregnancyCheckController? checkController;
  final Future<void> Function()? onRecorded;
  final BuildContext hostContext;

  final HeatWindowEntry heat;
  final Breeding? breeding;

  /// Any active caretaker on the farm (one can be given her check).
  final bool hasCaretaker;
  final List<PregnancyCheck> checks;
  final bool canRecord;
  final bool canAssign;

  /// Who checks her, from a caretaker's side: "You" for their own task,
  /// another caretaker's name for theirs, else the farm owner.
  String _caretakerSideWho(BuildContext context) {
    final task = checkController
        ?.openTasksFor(heat.sowId)
        .where((t) => t.round == heat.round)
        .firstOrNull;
    if (task?.assignedTo == null) return context.t('heatWhoOwner');
    final me = context.read<MyCaretakerController?>()?.record?.id;
    if (task!.assignedTo == me) return context.t('heatWhoNobody');
    return (task.assigneeName ?? '').isEmpty ? '—' : task.assigneeName!;
  }

  @override
  Widget build(BuildContext context) {
    final done = heat.state == 'done';
    final waiting =
        !done && breeding?.pregnancyStatus == Breeding.statusPending;
    PregnancyCheck? recorded;
    if (done) {
      for (final c in checks) {
        if (c.breedingId == heat.breedingId && c.day == heat.doneDay) {
          recorded = c;
        }
      }
    }
    final b = breeding;
    final cfg = calCategoryConfig(CalCategory.heatCheck);
    String short(String d) =>
        context.fmtDate(d).replaceFirst(RegExp(r',? \d{4}$'), '');
    final round = context.t(heat.round == 1 ? 'heatRowFirst' : 'heatRowSecond');
    // You check her unless you give it to a caretaker (none: nothing to give).
    final showAssign = waiting && b != null && canAssign && hasCaretaker;
    final showRecord =
        waiting && b != null && canRecord && heat.state != 'upcoming';
    return CalDetail(
      key: const Key('calHeatDetail'),
      onOpenIn: onOpenIn,
      openInPageKey: 'navHome',
      icon: cfg.glyph,
      foreground: cfg.pillForeground,
      background: cfg.pillBackground,
      what: '${context.t(cfg.labelKey)} · $round',
      when: done
          ? context.fmtDate(heat.date)
          : '${short(heat.from)} – ${short(heat.to)}',
      status: done
          ? CalStatusChip(
              tone: CalTone.done,
              icon: Lucide.circleCheck,
              label: context.t('filterCompleted'),
            )
          : heat.state == 'missed'
          ? CalStatusChip(
              tone: CalTone.overdue,
              icon: Lucide.circleAlert,
              label: context.t('heatRowMissed'),
            )
          : heat.state == 'due'
          ? CalStatusChip(
              tone: CalTone.info,
              icon: Lucide.clock,
              label: context.t('heatRowDue'),
            )
          : CalStatusChip(
              tone: CalTone.planned,
              icon: Lucide.clock,
              label: context.t('heatRowUpcoming'),
            ),
      rows: [
        CalRow.text(
          label: context.t('calRowCheck'),
          value: heatEventLabel(context, heat),
        ),
        if (!done && b != null)
          CalRow.text(
            label: context.t('calRowToday'),
            value: context.t('heatCheckDayLine', {
              'day': checkDayOf(b.breedingDate, todayString()),
            }),
          ),
        // The Owner's calendar draws a given check as its task, so here
        // nobody has it: "You". A caretaker's calendar draws only their own
        // tasks: another caretaker's shows here, with that caretaker's name.
        if (!done)
          CalRow.text(
            label: context.t('calRowWho'),
            value: canAssign
                ? context.t('heatWhoNobody')
                : _caretakerSideWho(context),
          ),
        if (recorded != null)
          CalRow.text(
            label: context.t('calRowRecordedBy'),
            value: recorded.checkedByName.isEmpty
                ? '—'
                : recorded.checkedByName,
          ),
      ],
      actions: [
        if (showAssign)
          OutlinedButton.icon(
            key: const Key('calHeatAssign'),
            onPressed: () {
              Navigator.of(context).pop();
              openAssignHeatCheckSheet(context, breeding: b, checks: checks);
            },
            icon: const LucideIcon(Lucide.userPlus, size: 16),
            label: Text(context.t('assignHeatCheck')),
            style: calSecondaryStyle(),
          ),
        if (showRecord)
          ElevatedButton.icon(
            key: const Key('calHeatRecord'),
            // For THIS sow, right here (her name is on the form).
            onPressed: () {
              final controller = checkController!;
              Navigator.of(context).pop();
              recordHeatCheckFor(
                hostContext,
                breeding: b,
                checks: controller,
                onRecorded: onRecorded,
              );
            },
            icon: const LucideIcon(Lucide.clipboardCheck, size: 16),
            // Her heat check already has "No heat": the button says "Saw heat?".
            label: Text(
              context.t(
                sawHeatOf(
                          b.breedingDate,
                          attemptChecks(checks, b.id, b.breedingDate),
                          todayString(),
                        ) !=
                        null
                    ? 'sawHeatButton'
                    : 'recordHeatCheck',
              ),
            ),
            style: calPrimaryStyle(),
          ),
      ],
      footerNote: waiting && canRecord && heat.state == 'upcoming'
          ? context.t('heatCalRecordFrom', {'date': short(heat.from)})
          : null,
    );
  }
}
