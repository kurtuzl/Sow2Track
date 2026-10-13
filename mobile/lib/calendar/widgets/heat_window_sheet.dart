import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/heat_calendar.dart';
import '../../core/pregnancy_check.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../pregnancy_check/assign_heat_check_sheet.dart';
import '../calendar_event.dart';

/// A heat check window on the calendar: which check, when, who checks her,
/// and — while she's waiting — Record (on Home → Awaiting) / Assign. Same as
/// Web's heat detail.
Future<void> openHeatWindowSheet(
  BuildContext context, {
  required HeatWindowEntry heat,
  required Breeding? breeding,
  required String? caretakerId,
  required String? caretakerName,
  required List<PregnancyCheck> checks,
  required bool canRecord,
  required bool canAssign,
}) =>
    showAppBottomSheet<void>(
      context,
      title: context.tRead('heatCalTitle'),
      child: _HeatWindowDetail(
        heat: heat,
        breeding: breeding,
        caretakerId: caretakerId,
        caretakerName: caretakerName,
        checks: checks,
        canRecord: canRecord,
        canAssign: canAssign,
      ),
    );

class _HeatWindowDetail extends StatelessWidget {
  const _HeatWindowDetail({
    required this.heat,
    required this.breeding,
    required this.caretakerId,
    required this.caretakerName,
    required this.checks,
    required this.canRecord,
    required this.canAssign,
  });

  final HeatWindowEntry heat;
  final Breeding? breeding;
  final String? caretakerId;
  final String? caretakerName;
  final List<PregnancyCheck> checks;
  final bool canRecord;
  final bool canAssign;

  @override
  Widget build(BuildContext context) {
    final done = heat.state == 'done';
    final waiting = !done && breeding?.pregnancyStatus == Breeding.statusPending;
    PregnancyCheck? recorded;
    if (done) {
      for (final c in checks) {
        if (c.breedingId == heat.breedingId && c.day == heat.doneDay) recorded = c;
      }
    }
    const body = TextStyle(fontSize: 14, color: AppColors.neutral600);
    final b = breeding;
    return Column(
      key: const Key('calHeatDetail'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(heat.sowNumber,
            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AppColors.neutral900)),
        const SizedBox(height: 4),
        Text(heatEventLabel(context, heat),
            style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: AppColors.neutral800)),
        if (!done) ...[
          const SizedBox(height: 6),
          Text(
            context.t(heat.state == 'missed'
                ? 'heatRowMissed'
                : heat.state == 'due'
                    ? 'heatRowDue'
                    : 'heatRowUpcoming'),
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: heat.state == 'missed'
                  ? AppColors.red600
                  : heat.state == 'due'
                      ? AppColors.blue700
                      : AppColors.neutral500,
            ),
          ),
          if (b != null) Text(context.t('heatCalToday', {'day': checkDayOf(b.breedingDate, todayString())}), style: body),
          Text(context.t('heatCalWho', {'name': caretakerName ?? context.t('heatTaskYou')}), style: body),
        ],
        if (recorded != null)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(context.t('heatCalDoneBy', {'name': recorded.checkedByName.isEmpty ? '—' : recorded.checkedByName}),
                style: body),
          ),
        if (waiting && b != null && (canAssign || (canRecord && heat.state != 'upcoming'))) ...[
          const SizedBox(height: 20),
          Row(
            children: [
              if (canAssign)
                Expanded(
                  child: OutlinedButton(
                    key: const Key('calHeatAssign'),
                    onPressed: () {
                      Navigator.of(context).pop();
                      openAssignHeatCheckSheet(context, breeding: b, sowCaretakerId: caretakerId, checks: checks);
                    },
                    style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                    child: Text(context.t('assignHeatCheck')),
                  ),
                ),
              if (canAssign && canRecord && heat.state != 'upcoming') const SizedBox(width: 12),
              if (canRecord && heat.state != 'upcoming')
                Expanded(
                  child: ElevatedButton.icon(
                    key: const Key('calHeatRecord'),
                    // Recorded on Home → Awaiting Confirmation.
                    onPressed: () {
                      Navigator.of(context).pop();
                      context.go('/');
                    },
                    icon: const Icon(Icons.fact_check_rounded, size: 16),
                    label: Text(context.t('recordHeatCheck')),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.emerald600,
                      foregroundColor: AppColors.white,
                      elevation: 0,
                      minimumSize: const Size.fromHeight(48),
                    ),
                  ),
                ),
            ],
          ),
        ],
      ],
    );
  }
}
