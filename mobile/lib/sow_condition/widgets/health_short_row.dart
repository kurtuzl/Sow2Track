import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/assessment.dart';
import '../../core/date_utils.dart';
import '../../core/vaccination_timeline.dart' show vaxDaysBetween;
import '../../i18n/t.dart';
import '../../models/health_assessment.dart';
import '../../shared/widgets/pen_controls.dart';
import '../../shared/widgets/short_list.dart';
import 'health_card_parts.dart';

/// The Health card's stage dot and words (HealthCardHeader) — a test keeps
/// them the same as the card.
(Color fg, Color dot) _stageColours(String stage) => switch (stage) {
  'gestation' => (AppColors.emerald700, AppColors.emerald500),
  'lactating' => (const Color(0xFFBE185D), const Color(0xFFEC4899)),
  'bred' => (AppColors.amber800, const Color(0xFFFBBF24)),
  _ => (AppColors.blue700, AppColors.blue500),
};

/// Her short row on Health (Short list on): the card's own frame (the red /
/// amber edge), her stage, last check and the same Normal / Monitoring /
/// Attention badge. Tap: her card. Owner's and caretaker's. Same as Web.
class HealthShortRow extends StatelessWidget {
  const HealthShortRow({
    super.key,
    required this.sowId,
    required this.sowNumber,
    required this.stage,
    required this.needsRebreeding,
    required this.latest,
    required this.assessedToday,
    required this.onOpen,
  });

  final String sowId;
  final String sowNumber;

  /// 'lactating', 'gestation', 'bred' or anything else (Open).
  final String stage;
  final bool needsRebreeding;
  final HealthAssessment? latest;
  final bool assessedToday;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    final (fg, dot) = _stageColours(stage);
    final label = switch (stage) {
      'gestation' => context.t('inGestation'),
      'lactating' => context.t('lactatingSectionTitle'),
      'bred' => context.t('awaitingCheckGroup'),
      _ => context.t(needsRebreeding ? 'stageNeedsRebreeding' : 'stageOpen'),
    };
    final a = latest;
    final ago = a == null
        ? null
        : vaxDaysBetween(a.assessmentDate, todayString());
    final cfg = a == null ? null : riskStyle(a.riskLevel);
    return HealthCardFrame(
      key: Key('healthRow-$sowId'),
      latest: latest,
      child: InkWell(
        onTap: onOpen,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(14, 10, 10, 10),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      sowNumber,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w600,
                        color: AppColors.neutral900,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Wrap(
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Container(
                          key: const Key('healthRowDot'),
                          width: 6,
                          height: 6,
                          decoration: BoxDecoration(
                            color: dot,
                            shape: BoxShape.circle,
                          ),
                        ),
                        const SizedBox(width: 5),
                        Text(
                          label,
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w500,
                            color: fg,
                          ),
                        ),
                      ],
                    ),
                    PenTag(
                      pen: sowPenOf(context, sowId),
                      farmHasPens: farmPensOf(context).isNotEmpty,
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${context.t('lastCheckLabel')}: ${a == null || ago == null
                          ? context.t('lastCheckNever')
                          : assessedToday || ago == 0
                          ? context.t('planCheckToday')
                          : ago == 1
                          ? context.t('yesterdayWord')
                          : context.t('daysAgoShort', {'n': ago})}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.neutral500,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              // The card's status badge.
              Container(
                key: const Key('healthRowBadge'),
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 4,
                ),
                decoration: BoxDecoration(
                  color: cfg?.bg ?? AppColors.neutral50,
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(
                    color: cfg?.border ?? AppColors.neutral200,
                  ),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 7,
                      height: 7,
                      decoration: BoxDecoration(
                        color: cfg?.dot ?? AppColors.neutral400,
                        shape: BoxShape.circle,
                      ),
                    ),
                    const SizedBox(width: 6),
                    Text(
                      cfg != null
                          ? context.t(cfg.shortLabelKey)
                          : context.t('notAssessed'),
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: cfg?.text ?? AppColors.neutral500,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 6),
              const RowChevron(),
            ],
          ),
        ),
      ),
    );
  }
}
