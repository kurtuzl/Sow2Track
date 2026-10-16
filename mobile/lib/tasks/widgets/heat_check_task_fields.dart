import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/pregnancy_check.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../models/sow.dart';

/// Heat Check task: the sow first (only sows waiting for their check; one
/// with an open Heat Check task can't be picked), then who will do it — her
/// caretaker (or each sow's) or Me (Owner). Same as Web.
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

  /// 'caretaker' | 'me'
  final String who;
  final ValueChanged<String> onWho;
  final ({int round, String from, String to})? windowHint;
  final int? Function(String sowId) dayOf;
  final String? error;
  final bool enabled;

  Caretaker? _caretakerOf(Sow sow) {
    for (final c in caretakers) {
      if (c.id == sow.assignedTo && c.status == CaretakerStatus.active) {
        return c;
      }
    }
    return null;
  }

  OpenHeatTask? _openFor(String sowId) {
    for (final t in openTasks) {
      if (t.sowId == sowId) return t;
    }
    return null;
  }

  static String _short(BuildContext context, String date) =>
      context.fmtDate(date).replaceFirst(RegExp(r',? \d{4}$'), '');

  Widget _who(
    BuildContext context,
    String value,
    String label, {
    bool disabled = false,
  }) => Expanded(
    child: InkWell(
      key: Key('heatWho-$value'),
      onTap: disabled || !enabled ? null : () => onWho(value),
      borderRadius: BorderRadius.circular(12),
      child: Opacity(
        opacity: disabled ? 0.5 : 1,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
          decoration: BoxDecoration(
            color: who == value ? AppColors.emerald50 : AppColors.white,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: who == value ? AppColors.emerald600 : AppColors.neutral200,
              width: 2,
            ),
          ),
          child: Text(
            label,
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w500,
              color: who == value ? AppColors.emerald800 : AppColors.neutral700,
            ),
          ),
        ),
      ),
    ),
  );

  @override
  Widget build(BuildContext context) {
    final selected = [
      for (final s in sows)
        if (selectedIds.contains(s.id)) s,
    ];
    final withCaretaker = [
      for (final s in selected)
        if (_caretakerOf(s) != null) s,
    ];
    final single = selected.length == 1 ? selected.first : null;
    final singleCaretaker = single == null ? null : _caretakerOf(single);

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
                      final caretaker = _caretakerOf(sow);
                      final day = dayOf(sow.id);
                      final line = open != null
                          ? context.t('heatCheckTaskExists', {
                              'name': open.assignedTo != null
                                  ? (open.assigneeName ?? '—')
                                  : context.t('heatTaskYou'),
                              'date': _short(context, open.dueDate),
                            })
                          : [
                              if (day != null)
                                context.t('heatCheckDayLine', {'day': day}),
                              caretaker?.name ??
                                  context.t(
                                    who == 'caretaker'
                                        ? 'heatNoCaretakerYou'
                                        : 'sowNotAssignedBadge',
                                  ),
                            ].join(' · ');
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
                        subtitle: Text(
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
          Row(
            children: [
              _who(
                context,
                'caretaker',
                singleCaretaker != null
                    ? context.t('heatWhoHer', {'name': singleCaretaker.name})
                    : context.t('heatWhoEach'),
                disabled: selected.isNotEmpty && withCaretaker.isEmpty,
              ),
              const SizedBox(width: 8),
              _who(context, 'me', context.t('taskWhoMe')),
            ],
          ),
          if (who == 'caretaker' && selected.length > withCaretaker.length)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(
                context.t('heatWhoNoCaretakerNote'),
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.neutral500,
                ),
              ),
            ),
        ],
      ],
    );
  }
}
