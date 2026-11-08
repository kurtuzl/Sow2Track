import 'package:flutter/material.dart';
import '../core/motion.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/assessment.dart';
import '../core/assessment_rules.dart';
import '../core/date_utils.dart';
import '../i18n/t.dart';
import '../models/health_assessment.dart';
import '../state/auth_controller.dart';
import '../shared/widgets/lucide_icons.dart';
import 'action_taken.dart';
import 'widgets/health_search.dart';

/// The signs to show, translated, with whether each can be normal for her
/// stage. Falls back to the stored English labels (older records).
List<({String code, String label, bool soft})> assessmentSigns(BuildContext context, HealthAssessment a) {
  if (a.indicatorCodes.isEmpty) {
    // Older records kept only the English label: show it in her language too.
    return [
      for (final label in a.riskIndicators)
        if (signCodeOfLabel(label) case final code?)
          (code: code, label: context.t(signLabelKeys[code]!), soft: false)
        else
          (code: label, label: label, soft: false),
    ];
  }
  return [
    for (final code in a.indicatorCodes)
      (
        code: code,
        label: signLabelKeys[code] != null ? context.t(signLabelKeys[code]!) : code,
        soft: a.advice.softCodes.contains(code),
      ),
  ];
}

/// A sign's label (as answered — no interpretation added).
String signText(BuildContext context, ({String code, String label, bool soft}) sign) => sign.label;

/// Whether the viewer is the farm owner (else a caretaker) — the Suggested
/// next step is written for who's reading it.
bool viewerIsOwner(BuildContext context) {
  final auth = context.read<AuthController?>();
  return auth == null ? true : !auth.isCaretaker;
}

/// The Suggested next step: the main line for her result written for the
/// viewer, the practical tips, and the "guide, not a diagnosis" note.
class SuggestedNextStep extends StatelessWidget {
  const SuggestedNextStep({super.key, required this.assessment, this.compact = false});

  final HealthAssessment assessment;

  /// Just the main line (lists, history cards).
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final main = context.t(suggestionKey(assessment.riskLevel, isOwner: viewerIsOwner(context)));
    final tips = [
      for (final tip in assessment.advice.tips)
        if (tipLabelKeys[tip] != null) context.t(tipLabelKeys[tip]!),
    ];
    return Container(
      key: const Key('assessmentRecommendation'),
      width: double.infinity,
      padding: EdgeInsets.all(compact ? 12 : 14),
      decoration: BoxDecoration(
        color: AppColors.neutral50,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              LucideIcon(Lucide.lightbulb, size: compact ? 16 : 18, color: AppColors.amber500),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  main,
                  style: TextStyle(fontSize: compact ? 13 : 14, height: 1.5, color: AppColors.neutral700),
                ),
              ),
            ],
          ),
          if (!compact && tips.isNotEmpty) ...[
            const SizedBox(height: 8),
            // Each tip its own key — the same key twice blanks the screen.
            for (final (i, tip) in tips.indexed)
              Padding(
                key: Key('assessmentTip-$i'),
                padding: const EdgeInsets.only(left: 28, bottom: 4),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('•  ', style: TextStyle(fontSize: 14, color: AppColors.neutral500)),
                    Expanded(
                      child: Text(tip, style: const TextStyle(fontSize: 14, height: 1.45, color: AppColors.neutral700)),
                    ),
                  ],
                ),
              ),
          ],
          if (!compact) ...[
            const SizedBox(height: 6),
            Padding(
              padding: const EdgeInsets.only(left: 28),
              child: Text(
                context.t('suggestDisclaimer'),
                style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// A card's signs on ONE line — "4 signs: Not eating · Limping · +2 more"
/// — with "See all" opening every sign (same as Web).
class CardSignsLine extends StatelessWidget {
  const CardSignsLine({super.key, required this.assessment, required this.sowNumber});

  final HealthAssessment assessment;
  final String sowNumber;

  @override
  Widget build(BuildContext context) {
    final cfg = riskStyle(assessment.riskLevel);
    // Searching a sign: the found one first, marked yellow (as Web).
    final q = HealthSearchScope.queryOf(context);
    final all = signsWithWords(context, assessment);
    bool hit(({String label, String words}) x) => q.isNotEmpty && x.words.contains(q);
    final labels = [
      for (final x in all) if (hit(x)) x.label,
      for (final x in all) if (!hit(x)) x.label,
    ];
    final more = labels.length - 2;
    return Container(
      key: const Key('cardSignsLine'),
      width: double.infinity,
      decoration: BoxDecoration(
        color: cfg.bg,
        border: Border(top: BorderSide(color: cfg.border)),
      ),
      padding: const EdgeInsets.fromLTRB(16, 6, 8, 6),
      child: Row(
        children: [
          LucideIcon(cfg.icon, size: 16, color: cfg.text),
          const SizedBox(width: 6),
          Expanded(
            child: Text.rich(
              TextSpan(
                children: [
                  TextSpan(
                    text: context.t(labels.length == 1 ? 'signsCountOne' : 'signsCount', {'n': labels.length}),
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                  const TextSpan(text: ' '),
                  ...highlightSpans(labels.take(2).join(' · '), q),
                  if (more > 0) TextSpan(text: ' · ${context.t('signsMore', {'n': more})}'),
                ],
              ),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(fontSize: 12, color: cfg.text),
            ),
          ),
          TextButton(
            key: const Key('cardSignsSeeAll'),
            onPressed: () => _showAll(context, labels),
            style: TextButton.styleFrom(
              foregroundColor: cfg.text,
              padding: const EdgeInsets.symmetric(horizontal: 8),
              minimumSize: const Size(0, 32),
              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(context.t('seeAllSigns')),
                LucideIcon(Lucide.chevronRight, size: 14, color: cfg.text),
              ],
            ),
          ),
        ],
      ),
    );
  }

  void _showAll(BuildContext context, List<String> labels) {
    final cfg = riskStyle(assessment.riskLevel);
    showModalBottomSheet<void>(
      context: context,
      sheetAnimationStyle: sheetAnimation,
      backgroundColor: AppColors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (sheetContext) => SafeArea(
        top: false,
        child: Padding(
          key: const Key('cardSignsSheet'),
          padding: const EdgeInsets.fromLTRB(24, 16, 16, 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          sowNumber,
                          style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600, color: AppColors.neutral900),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '${sheetContext.t('lastAssessed', {'date': formatDate(assessment.assessmentDate)})} · '
                          '${sheetContext.t(cfg.labelKey)}',
                          style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    onPressed: () => Navigator.of(sheetContext).pop(),
                    tooltip: sheetContext.t('close'),
                    icon: const LucideIcon(Lucide.x, size: 20, color: AppColors.neutral500),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Text(
                '${sheetContext.t('signsNoticedLabel').toUpperCase()} (${labels.length})',
                style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, letterSpacing: 0.6, color: AppColors.neutral500),
              ),
              const SizedBox(height: 8),
              Flexible(
                child: SingleChildScrollView(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      for (final label in labels)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Container(
                                margin: const EdgeInsets.only(top: 6),
                                width: 8,
                                height: 8,
                                decoration: BoxDecoration(color: cfg.dot, shape: BoxShape.circle),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Text(
                                  label,
                                  style: const TextStyle(fontSize: 14, color: AppColors.neutral800),
                                ),
                              ),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// The follow-up line on a sow card when it isn't "No action recorded yet":
/// "No health checks yet this cycle" (grey), "✓ No follow-up needed"
/// (Normal), or "✓ Action recorded: Called the vet · Gave medication".
class CardFollowUpLine extends StatelessWidget {
  const CardFollowUpLine({super.key, required this.sowId, required this.latest});

  final String sowId;
  final HealthAssessment? latest;

  @override
  Widget build(BuildContext context) {
    final a = latest;
    final (bg, fg, lead, text) = a == null
        ? (AppColors.neutral50, AppColors.neutral500, '•', context.t('noChecksThisCycle'))
        : a.riskLevel == HealthAssessment.riskLow
        ? (AppColors.emerald50, AppColors.emerald700, '✓', context.t('noFollowUpNeeded'))
        // "Nothing yet" isn't done — amber with an hourglass, no ✓.
        : isNothingYetAction(context, a.actionTaken)
        ? (AppColors.amber50, AppColors.amber800, '', '${context.t('actionRecordedShort')} ${a.actionTaken}')
        : (AppColors.emerald50, AppColors.emerald800, '✓', '${context.t('actionRecordedShort')} ${a.actionTaken.replaceAll('; ', ' · ')}');
    return Container(
      key: Key('sowFollowUp-$sowId'),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(8)),
      child: Row(
        children: [
          if (lead.isEmpty)
            LucideIcon(Lucide.hourglass, size: 12, color: fg)
          else
            Text(lead, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: fg)),
          const SizedBox(width: 6),
          Expanded(
            child: Text(
              text,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: fg),
            ),
          ),
        ],
      ),
    );
  }
}

/// The signs row when there are none to list: green "No warning signs"
/// for a Normal check, grey "Not assessed yet" if never checked — so every
/// card has its signs row in the same place.
class CardNoSignsLine extends StatelessWidget {
  const CardNoSignsLine({super.key, required this.assessed});

  final bool assessed;

  @override
  Widget build(BuildContext context) {
    return Container(
      key: const Key('cardNoSignsLine'),
      width: double.infinity,
      decoration: BoxDecoration(
        color: assessed ? AppColors.emerald50 : AppColors.neutral50,
        border: Border(top: BorderSide(color: assessed ? AppColors.emerald100 : AppColors.neutral100)),
      ),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 13),
      child: Row(
        children: [
          Container(
            width: 8,
            height: 8,
            decoration: BoxDecoration(
              color: assessed ? AppColors.emerald500 : AppColors.neutral300,
              shape: BoxShape.circle,
            ),
          ),
          const SizedBox(width: 8),
          Text(
            context.t(assessed ? 'noWarningSigns' : 'notAssessedYet'),
            style: TextStyle(fontSize: 12, color: assessed ? AppColors.emerald700 : AppColors.neutral500),
          ),
        ],
      ),
    );
  }
}

/// Her checks this cycle as dots, oldest → newest, coloured by result
/// (same as Web) — "This cycle: ● ● ●". Hold one for its date and result.
class HealthTimeline extends StatelessWidget {
  const HealthTimeline({super.key, required this.checks});

  final List<HealthAssessment> checks;

  @override
  Widget build(BuildContext context) {
    final shown = checks.length > 12 ? checks.sublist(checks.length - 12) : checks;
    return Row(
      children: [
        Text(
          context.t('healthTimelineLabel'),
          style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
        ),
        const SizedBox(width: 8),
        if (checks.length > 12)
          Padding(
            padding: const EdgeInsets.only(right: 4),
            child: Text(
              '+${checks.length - 12}',
              style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
            ),
          ),
        Flexible(
          child: Wrap(
            spacing: 4,
            runSpacing: 4,
            children: [
              for (final a in shown)
                Tooltip(
                  message: '${formatDate(a.assessmentDate)} · ${context.t(riskStyle(a.riskLevel).labelKey)}',
                  child: Container(
                    key: Key('healthTimelineDot-${a.riskLevel}'),
                    width: 10,
                    height: 10,
                    decoration: BoxDecoration(
                      color: riskStyle(a.riskLevel).dot,
                      shape: BoxShape.circle,
                    ),
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

/// A section header in a cycle's health history ("DURING GESTATION ……… 2").
class HistorySectionHeader extends StatelessWidget {
  const HistorySectionHeader({super.key, required this.section, required this.count});

  final String section;
  final int count;

  @override
  Widget build(BuildContext context) => Padding(
        key: Key('historySection-$section'),
        padding: const EdgeInsets.only(top: 4),
        child: Row(
          children: [
            Expanded(
              child: Text(
                context.t(historySectionLabelKeys[section]!).toUpperCase(),
                style: _sectionStyle,
              ),
            ),
            Text('$count', style: _sectionStyle),
          ],
        ),
      );

  static const _sectionStyle =
      TextStyle(fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 0.66, color: AppColors.neutral500);
}
