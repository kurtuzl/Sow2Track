import '../../shared/widgets/pen_controls.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/assessment.dart';
import '../../core/date_utils.dart';
import '../../core/gestation.dart';
import '../../core/vaccination_timeline.dart' show vaxDaysBetween;
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/health_assessment.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../state/auth_controller.dart';
import '../assessment_display.dart';
import 'health_stage_filter.dart';

// The Health card's parts, the same on the Owner's and the caretaker's cards
// (and Web): name with breed · stage, one status badge, a coloured box only
// when there's a problem, the progress bar when there is one, a 3-column
// panel (Last check · Checked by · This cycle), and the buttons.

/// The card's frame: white, a thin grey border, and a coloured bar on the
/// left for Attention (red) / Monitoring (amber).
class HealthCardFrame extends StatelessWidget {
  const HealthCardFrame({super.key, required this.latest, required this.child});

  final HealthAssessment? latest;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final accent = switch (latest?.riskLevel) {
      HealthAssessment.riskHigh => AppColors.red500,
      HealthAssessment.riskMedium => const Color(0xFFF59E0B),
      _ => null,
    };
    return Container(
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral200),
        boxShadow: const [BoxShadow(color: Color(0x0A101828), blurRadius: 2, offset: Offset(0, 1))],
      ),
      clipBehavior: Clip.antiAlias,
      child: Stack(
        children: [
          child,
          if (accent != null) Positioned(left: 0, top: 0, bottom: 0, width: 3, child: ColoredBox(color: accent)),
        ],
      ),
    );
  }
}

/// Name; "Landrace · ● In Gestation · Day 78"; one status badge on the right.
class HealthCardHeader extends StatelessWidget {
  const HealthCardHeader({
    super.key,
    required this.sowId,
    required this.sowNumber,
    required this.breed,
    required this.stage,
    required this.day,
    required this.needsRebreeding,
    required this.latest,
  });

  final String sowId;
  final String sowNumber;
  final String breed;

  /// 'lactating', 'gestation', 'bred' or anything else (Open).
  final String stage;
  final int day;
  final bool needsRebreeding;
  final HealthAssessment? latest;

  @override
  Widget build(BuildContext context) {
    final (Color fg, Color dot, String label) = switch (stage) {
      'gestation' => (
        AppColors.emerald700,
        AppColors.emerald500,
        '${context.t('inGestation')} · ${context.t('heatCheckDayLine', {'day': day})}',
      ),
      'lactating' => (const Color(0xFFBE185D), const Color(0xFFEC4899), context.t('lactatingSectionTitle')),
      'bred' => (
        AppColors.amber800,
        const Color(0xFFFBBF24),
        '${context.t('awaitingCheckGroup')} · ${context.t('heatCheckDayLine', {'day': day})}',
      ),
      _ => (AppColors.blue700, AppColors.blue500, context.t(needsRebreeding ? 'stageNeedsRebreeding' : 'stageOpen')),
    };
    final cfg = latest == null ? null : riskStyle(latest!.riskLevel);
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                sowNumber,
                style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: AppColors.neutral900),
              ),
              const SizedBox(height: 2),
              Wrap(
                key: Key('healthStageLine-$sowId'),
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text(
                    '${breed.isEmpty ? '—' : breed}  ·  ',
                    style: const TextStyle(fontSize: 12.5, color: AppColors.neutral500),
                  ),
                  Container(width: 6, height: 6, decoration: BoxDecoration(color: dot, shape: BoxShape.circle)),
                  const SizedBox(width: 5),
                  Text(label, style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500, color: fg)),
                ],
              ),
              // Where she is (farms that record pens). Same as Web.
              PenTag(pen: sowPenOf(context, sowId), farmHasPens: farmPensOf(context).isNotEmpty),
            ],
          ),
        ),
        const SizedBox(width: 8),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
          decoration: BoxDecoration(
            color: cfg?.bg ?? AppColors.neutral50,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: cfg?.border ?? AppColors.neutral200),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 7,
                height: 7,
                decoration: BoxDecoration(color: cfg?.dot ?? AppColors.neutral400, shape: BoxShape.circle),
              ),
              const SizedBox(width: 6),
              Text(
                cfg != null ? context.t(cfg.shortLabelKey) : context.t('notAssessed'),
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: cfg?.text ?? AppColors.neutral500),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// A coloured box only when there's a problem (Monitoring / Attention): her
/// signs ("See all" as before) and where the follow-up stands.
class HealthProblemBox extends StatelessWidget {
  const HealthProblemBox({super.key, required this.sowId, required this.sowNumber, required this.latest});

  final String sowId;
  final String sowNumber;
  final HealthAssessment latest;

  @override
  Widget build(BuildContext context) {
    final cfg = riskStyle(latest.riskLevel);
    return Container(
      decoration: BoxDecoration(
        color: cfg.bg,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: cfg.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (latest.riskIndicators.isNotEmpty) CardSignsLine(assessment: latest, sowNumber: sowNumber),
          Padding(
            padding: const EdgeInsets.fromLTRB(8, 4, 8, 6),
            child: latest.actionTaken.isNotEmpty
                ? CardFollowUpLine(sowId: sowId, latest: latest)
                : Row(
                    key: Key('sowNoAction-$sowId'),
                    children: [
                      Container(
                        width: 6,
                        height: 6,
                        decoration: const BoxDecoration(color: Color(0xFFF59E0B), shape: BoxShape.circle),
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          context.t('noActionRecordedYet'),
                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.amber900),
                        ),
                      ),
                    ],
                  ),
          ),
        ],
      ),
    );
  }
}

/// "Due Dec 3 · Week 11 of 17 · 67%" with its bar, or after farrowing the
/// weaning date and her lactation bar. Nothing for the other stages.
class HealthCardProgress extends StatelessWidget {
  const HealthCardProgress({
    super.key,
    required this.sowId,
    required this.assessStage,
    required this.breeding,
    required this.lactation,
    required this.gestationDay,
    required this.progressPercent,
  });

  final String sowId;
  final String assessStage;
  final Breeding? breeding;
  final ({int day, int total, String weaningDate})? lactation;
  final int gestationDay;
  final int progressPercent;

  /// Whether there's a bar to show at all.
  static bool shows(String assessStage, Breeding? b, Object? lactation) =>
      b != null && (lactation != null || assessStage == 'gestation');

  @override
  Widget build(BuildContext context) {
    final b = breeding;
    final l = lactation;
    if (b == null) return const SizedBox.shrink();
    const small = TextStyle(fontSize: 12, color: AppColors.neutral500);
    if (l != null) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            context.t('weaningOnLabel', {'date': formatDate(l.weaningDate)}),
            key: Key('healthSubLine-$sowId'),
            style: small,
          ),
          const SizedBox(height: 6),
          LactationProgress(key: ValueKey('lactation-${b.id}'), lactation: l),
        ],
      );
    }
    if (assessStage != 'gestation') return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                context.t('dueOnShort', {'date': formatDate(b.expectedFarrowingDate)}),
                key: Key('healthSubLine-$sowId'),
                style: small,
              ),
            ),
            Text(
              '${context.t('weekOfTotalWeeks', {
                'week': gestationWeek(cappedGestationDay(gestationDay, b.gestationDays)),
                'total': totalGestationWeeks(b.gestationDays),
              })} · $progressPercent%',
              style: small,
            ),
          ],
        ),
        const SizedBox(height: 6),
        ClipRRect(
          borderRadius: BorderRadius.circular(999),
          child: LinearProgressIndicator(
            value: (progressPercent / 100).clamp(0, 1).toDouble(),
            minHeight: 6,
            backgroundColor: AppColors.neutral100,
            valueColor: const AlwaysStoppedAnimation<Color>(AppColors.emerald500),
          ),
        ),
      ],
    );
  }
}

/// One neat panel: LAST CHECK (5 days ago / Oct 21) · CHECKED BY (You /
/// Owner) · THIS CYCLE (3 checks / ●●●).
class HealthStatsPanel extends StatelessWidget {
  const HealthStatsPanel({
    super.key,
    required this.sowId,
    required this.latest,
    required this.assessedToday,
    required this.cycleChecks,
  });

  final String sowId;
  final HealthAssessment? latest;
  final bool assessedToday;
  final List<HealthAssessment> cycleChecks;

  @override
  Widget build(BuildContext context) {
    final a = latest;
    final ago = a == null ? null : vaxDaysBetween(a.assessmentDate, todayString());
    final uid = context.watch<AuthController?>()?.uid;
    String short(String d) => formatDate(d).replaceFirst(RegExp(r',? \d{4}$'), '');
    Widget cell(String head, String value, Color valueColor, Widget sub) => Expanded(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(10, 8, 8, 8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              head.toUpperCase(),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w600, letterSpacing: 0.6, color: AppColors.neutral400),
            ),
            const SizedBox(height: 2),
            Text(
              value,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: valueColor),
            ),
            const SizedBox(height: 1),
            SizedBox(height: 15, child: sub),
          ],
        ),
      ),
    );
    const subStyle = TextStyle(fontSize: 11.5, color: AppColors.neutral500);
    const divider = SizedBox(width: 1, child: ColoredBox(color: AppColors.neutral200));
    final shown = cycleChecks.length > 10 ? cycleChecks.sublist(cycleChecks.length - 10) : cycleChecks;
    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral200),
      ),
      child: IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            cell(
              context.t('lastCheckLabel'),
              a == null || ago == null
                  ? context.t('lastCheckNever')
                  : assessedToday || ago == 0
                  ? context.t('planCheckToday')
                  : ago == 1
                  ? context.t('yesterdayWord')
                  : context.t('daysAgoShort', {'n': ago}),
              a == null || ago == null
                  ? AppColors.neutral400
                  : ago == 0
                  ? AppColors.emerald700
                  : ago >= 7
                  ? AppColors.amber700
                  : AppColors.neutral900,
              Text(a == null ? '' : short(a.assessmentDate), style: subStyle),
            ),
            divider,
            cell(
              context.t('checkedByLabel'),
              a == null
                  ? '—'
                  : a.submittedBy == uid
                  ? context.t('youLabel')
                  : (a.submittedByName.isEmpty ? '—' : a.submittedByName),
              a == null ? AppColors.neutral400 : AppColors.neutral900,
              Text(
                a == null
                    ? ''
                    : a.ownerId.isNotEmpty && a.submittedBy != a.ownerId
                    ? context.t('caretakerRoleWord')
                    : context.t('roleOwnerWord'),
                style: subStyle,
              ),
            ),
            divider,
            cell(
              context.t('thisCycleLabel'),
              cycleChecks.isEmpty
                  ? context.t('checksNone')
                  : cycleChecks.length == 1
                  ? context.t('checksCountOne')
                  : context.t('checksCount', {'n': cycleChecks.length}),
              cycleChecks.isEmpty ? AppColors.neutral400 : AppColors.neutral900,
              // Her checks this cycle as dots, oldest → newest.
              Row(
                key: cycleChecks.length > 1 ? Key('healthTimeline-$sowId') : null,
                children: [
                  for (final c in shown)
                    Container(
                      margin: const EdgeInsets.only(right: 3),
                      width: 6,
                      height: 6,
                      decoration: BoxDecoration(color: riskStyle(c.riskLevel).dot, shape: BoxShape.circle),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Reassess (the main button), then View last check and History as two small
/// square buttons with their name under the icon — the same windows as before.
class HealthCardFooter extends StatelessWidget {
  const HealthCardFooter({
    super.key,
    required this.icon,
    required this.label,
    required this.onAssess,
    required this.onView,
    required this.onHistory,
  });

  final LucideGlyph icon;
  final String label;
  final VoidCallback onAssess;
  final VoidCallback? onView;
  final VoidCallback? onHistory;

  @override
  Widget build(BuildContext context) {
    Widget square(LucideGlyph glyph, String name, VoidCallback? onTap) {
      final color = onTap == null ? AppColors.neutral300 : AppColors.neutral600;
      return Tooltip(
        message: name,
        child: Material(
          color: onTap == null ? AppColors.neutral50 : AppColors.white,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
            side: const BorderSide(color: AppColors.neutral200),
          ),
          child: InkWell(
            onTap: onTap,
            borderRadius: BorderRadius.circular(12),
            child: SizedBox(
              width: 64,
              height: 46,
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  LucideIcon(glyph, size: 16, color: color),
                  const SizedBox(height: 2),
                  Text(
                    name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontSize: 9.5, fontWeight: FontWeight.w600, color: color),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    }

    return Row(
      children: [
        Expanded(
          child: Material(
            color: AppColors.emerald600,
            borderRadius: BorderRadius.circular(12),
            child: InkWell(
              onTap: onAssess,
              borderRadius: BorderRadius.circular(12),
              child: SizedBox(
                height: 46,
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    LucideIcon(icon, size: 16, color: AppColors.white),
                    const SizedBox(width: 8),
                    Flexible(
                      child: Text(
                        label,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.white),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
        const SizedBox(width: 8),
        square(Lucide.eye, context.t('viewLastCheckShort'), onView),
        const SizedBox(width: 8),
        square(Lucide.rotateCcwClock, context.t('history'), onHistory),
      ],
    );
  }
}
