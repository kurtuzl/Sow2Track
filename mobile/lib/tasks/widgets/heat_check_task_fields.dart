import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/pregnancy_check.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../models/sow.dart';
import 'task_form_fields.dart';

/// Heat Check task: the sow first (only sows waiting for their check; one
/// with an open Heat Check task can't be picked), then who will do it — Me
/// (Owner) or any active caretaker (no sow assignment). Same as Web.
class HeatCheckTaskFields extends StatelessWidget {
  const HeatCheckTaskFields({
    super.key,
    required this.sows,
    required this.caretakers,
    required this.openTasks,
    required this.selectedIds,
    required this.onChanged,
    required this.who,
    required this.onWho,
    required this.windowHint,
    required this.dayOf,
    this.error,
    this.enabled = true,
  });

  /// Sows waiting for their pregnancy check.
  final List<Sow> sows;
  final List<Caretaker> caretakers;
  final List<OpenHeatTask> openTasks;
  final List<String> selectedIds;
  final ValueChanged<List<String>> onChanged;

  /// The caretaker picked, or null = Me (Owner).
  final String? who;
  final ValueChanged<String?> onWho;
  final ({int round, String from, String to})? windowHint;
  final int? Function(String sowId) dayOf;
  final String? error;
  final bool enabled;

  OpenHeatTask? _openFor(String sowId) {
    for (final t in openTasks) {
      if (t.sowId == sowId) return t;
    }
    return null;
  }

  static String _short(BuildContext context, String date) =>
      context.fmtDate(date).replaceFirst(RegExp(r',? \d{4}$'), '');

  @override
  Widget build(BuildContext context) {
    final selected = [
      for (final s in sows)
        if (selectedIds.contains(s.id)) s,
    ];

    return Column(
      key: const Key('heatCheckTaskFields'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text.rich(
          TextSpan(
            children: [
              TextSpan(text: context.t('heatSowLabel')),
              const TextSpan(
                text: ' *',
                style: TextStyle(color: AppColors.red500),
              ),
            ],
          ),
          style: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w500,
            color: AppColors.neutral700,
          ),
        ),
        const SizedBox(height: 6),
        if (sows.isEmpty)
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.neutral200),
            ),
            child: Text(
              context.t('heatNoWaitingSows'),
              style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
            ),
          )
        else
          Container(
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.neutral200),
            ),
            child: Column(
              children: [
                for (final sow in sows)
                  Builder(
                    builder: (context) {
                      final open = _openFor(sow.id);
                      final checked = selectedIds.contains(sow.id);
                      final day = dayOf(sow.id);
                      final line = open != null
                          ? context.t('heatCheckTaskExists', {
                              'name': open.assignedTo != null
                                  ? (open.assigneeName ?? '—')
                                  : context.t('heatTaskYou'),
                              'date': _short(context, open.dueDate),
                            })
                          : day != null
                          ? context.t('heatCheckDayLine', {'day': day})
                          : '';
                      return CheckboxListTile(
                        key: Key('heatSow-${sow.id}'),
                        dense: true,
                        value: checked,
                        onChanged: open != null || !enabled
                            ? null
                            : (v) => onChanged(
                                v == true
                                    ? [...selectedIds, sow.id]
                                    : [
                                        for (final id in selectedIds)
                                          if (id != sow.id) id,
                                      ],
                              ),
                        controlAffinity: ListTileControlAffinity.leading,
                        title: Text(
                          sow.tagId,
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                        subtitle: line.isEmpty
                            ? null
                            : Text(
                                line,
                                style: TextStyle(
                                  fontSize: 12,
                                  color: open != null
                                      ? AppColors.amber700
                                      : AppColors.neutral500,
                                ),
                              ),
                      );
                    },
                  ),
              ],
            ),
          ),
        if (windowHint != null)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(
              context.t(
                windowHint!.round == 1 ? 'heatWindowHint1' : 'heatWindowHint2',
                {
                  'from': _short(context, windowHint!.from),
                  'to': _short(context, windowHint!.to),
                },
              ),
              key: const Key('heatWindowHint'),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
          ),
        if (error != null)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(
              error!,
              style: const TextStyle(fontSize: 12, color: AppColors.red600),
            ),
          ),
        if (selected.isNotEmpty) ...[
          const SizedBox(height: 16),
          Text(
            context.t('heatWhoLabel'),
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w500,
              color: AppColors.neutral700,
            ),
          ),
          const SizedBox(height: 6),
          CaretakerAssigneeDropdown(
            caretakers: caretakers,
            value: who,
            enabled: enabled,
            onChanged: onWho,
          ),
        ],
      ],
    );
  }
}
