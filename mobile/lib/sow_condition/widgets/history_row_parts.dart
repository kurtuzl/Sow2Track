import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/assessment.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../models/health_assessment.dart';
import '../action_taken.dart';
import '../assessed_by.dart';
import '../assessment_display.dart';
import 'assessment_audit_info.dart';
import 'assessment_view_body.dart';

const Map<String, int> _rank = {'low': 0, 'medium': 1, 'high': 2};

/// A History row's top line (same as Web): a dot, the date with her first
/// sign ("Not eating +5 more"), better / same / worse than the older check
/// below it, and the result.
class HistoryRowHeader extends StatelessWidget {
  const HistoryRowHeader({super.key, required this.assessment, this.older, required this.undone});

  final HealthAssessment assessment;

  /// The check below it in the same group (null: the oldest).
  final HealthAssessment? older;
  final bool undone;

  @override
  Widget build(BuildContext context) {
    final a = assessment;
    final signs = assessmentSigns(context, a);
    final sub = signs.isEmpty
        ? context.t('checkNoProblems')
        : signs.length == 1
            ? signs.first.label
            : context.t('signPlusMore', {'sign': signs.first.label, 'n': signs.length - 1});
    final o = older;
    final trend = o == null || undone
        ? null
        : (_rank[a.riskLevel] ?? 0) > (_rank[o.riskLevel] ?? 0)
            ? ('↘', 'trendShortWorse', AppColors.red700)
            : (_rank[a.riskLevel] ?? 0) < (_rank[o.riskLevel] ?? 0)
                ? ('↗', 'trendShortBetter', AppColors.emerald700)
                : ('→', 'trendShortSame', AppColors.amber700);
    return Row(
      children: [
        Container(
          width: 9,
          height: 9,
          decoration: BoxDecoration(color: riskStyle(a.riskLevel).dot, shape: BoxShape.circle),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                formatDate(a.assessmentDate),
                style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: AppColors.neutral900),
              ),
              Text(
                sub,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
              ),
            ],
          ),
        ),
        if (undone) ...[const HistoryUndoneChip(), const SizedBox(width: 6)],
        if (trend != null) ...[
          Text(
            '${trend.$1} ${context.t(trend.$2)}',
            key: const Key('historyTrend'),
            style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: trend.$3),
          ),
          const SizedBox(width: 6),
        ],
        Opacity(
          opacity: undone ? 0.6 : 1,
          child: checkSignChip(a.riskLevel, context.t(riskStyle(a.riskLevel).labelKey), size: 11),
        ),
      ],
    );
  }
}

/// An opened History row's summary (same as Web): her signs, "Checked by X ·
/// stage · Follow-up: …" (or "Follow-up: to do"), and "Open this check ›".
class HistoryRowSummary extends StatelessWidget {
  const HistoryRowSummary({super.key, required this.assessment, required this.undone, this.onOpen});

  final HealthAssessment assessment;
  final bool undone;
  final VoidCallback? onOpen;

  @override
  Widget build(BuildContext context) {
    final a = assessment;
    final signs = assessmentSigns(context, a);
    final hasAction = a.actionTaken.trim().isNotEmpty;
    // Risky, and nothing written about what was done.
    final todo = !undone && a.riskLevel != 'low' && !hasAction;
    final line = hasAction ? actionLine(context, a.actionTaken) : null;
    final done = line == null ? '' : [line.picks, line.note].where((p) => p.isNotEmpty).join(' — ');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (signs.isNotEmpty) ...[
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [for (final s in signs) checkSignChip(a.riskLevel, signText(context, s), size: 11.5)],
          ),
          const SizedBox(height: 7),
        ],
        Text.rich(
          TextSpan(
            style: const TextStyle(fontSize: 12.5, height: 1.5, color: AppColors.neutral700),
            children: [
              TextSpan(text: context.t('checkedByWho', {'who': ''})),
              TextSpan(
                text: assessedByText(context, a),
                style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.neutral900),
              ),
              TextSpan(
                text: ' · ${assessmentDayText(context, a)}',
                style: const TextStyle(color: AppColors.neutral500),
              ),
              if (line != null) ...[
                TextSpan(text: ' · ${context.t('historyFollowUp')} '),
                TextSpan(
                  text: done,
                  style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.emerald700),
                ),
              ] else if (todo) ...[
                const TextSpan(text: ' · '),
                WidgetSpan(
                  alignment: PlaceholderAlignment.middle,
                  child: Container(
                    key: const Key('historyNoAction'),
                    padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 1),
                    decoration: BoxDecoration(
                      color: AppColors.amber100,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      context.t('historyFollowUpTodo'),
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                        color: AppColors.amber800,
                      ),
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
        if (onOpen != null) ...[
          const SizedBox(height: 7),
          Align(
            alignment: Alignment.centerRight,
            child: OutlinedButton(
              key: const Key('historyOpenCheck'),
              onPressed: onOpen,
              style: OutlinedButton.styleFrom(
                foregroundColor: AppColors.emerald700,
                backgroundColor: AppColors.white,
                side: const BorderSide(color: AppColors.emerald200),
                minimumSize: const Size(0, 30),
                padding: const EdgeInsets.symmetric(horizontal: 10),
                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                visualDensity: VisualDensity.compact,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(9)),
                textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
              ),
              child: Text(context.t('openThisCheck')),
            ),
          ),
        ],
      ],
    );
  }
}
