import 'package:flutter/material.dart';

import 'app_colors.dart';

/// Health-assessment checklist + scoring — a direct port of the Figma Make
/// prototype's `src/app/utils/assessmentUtils.ts` (and the identical
/// `web/src/lib/assessment.ts`). The backend recomputes and stores the
/// authoritative risk result; this local copy drives the instant "complete?"
/// gate and the live risk preview in the assessment sheet.

/// One checklist question: its stored key, its label, and its radio options.
class AssessmentQuestion {
  const AssessmentQuestion({
    required this.key,
    required this.label,
    required this.options,
  });

  final String key;
  final String label;
  final List<({String value, String label})> options;
}

/// The six questions, in Figma order, with their radio options.
const List<AssessmentQuestion> assessmentQuestions = [
  AssessmentQuestion(
    key: 'appetite',
    label: 'Appetite',
    options: [
      (value: 'normal', label: 'Normal'),
      (value: 'reduced', label: 'Reduced'),
      (value: 'no-appetite', label: 'No appetite'),
    ],
  ),
  AssessmentQuestion(
    key: 'activityLevel',
    label: 'Activity Level',
    options: [
      (value: 'normal', label: 'Normal'),
      (value: 'less-active', label: 'Less active'),
      (value: 'very-inactive', label: 'Very inactive'),
    ],
  ),
  AssessmentQuestion(
    key: 'movement',
    label: 'Movement',
    options: [
      (value: 'normal', label: 'Normal'),
      (value: 'difficulty-walking', label: 'Difficulty walking'),
    ],
  ),
  AssessmentQuestion(
    key: 'physicalCondition',
    label: 'Physical Condition',
    options: [
      (value: 'no-concern', label: 'No visible concern'),
      (value: 'swelling', label: 'Swelling'),
      (value: 'wound-or-injury', label: 'Wound or injury'),
    ],
  ),
  AssessmentQuestion(
    key: 'behavior',
    label: 'Behavior',
    options: [
      (value: 'normal', label: 'Normal'),
      (value: 'unusual', label: 'Unusual behavior'),
    ],
  ),
  AssessmentQuestion(
    key: 'otherSigns',
    label: 'Other Signs',
    options: [
      (value: 'none', label: 'None'),
      (value: 'unusual-discharge', label: 'Unusual discharge'),
      (value: 'other-concern', label: 'Other concern'),
    ],
  ),
];

/// Human label for one stored answer value (used by the read-only views'
/// observation grids). Falls back to the raw value.
String assessmentOptionLabel(String key, String value) {
  for (final q in assessmentQuestions) {
    if (q.key != key) continue;
    for (final o in q.options) {
      if (o.value == value) return o.label;
    }
  }
  return value;
}

/// True for the "nothing wrong" answer of a field — drives the neutral vs.
/// amber tint in the observation grid (Figma `SowDetails` / `SowGestationCard`).
bool isNormalAnswer(String value) =>
    value == 'normal' || value == 'no-concern' || value == 'none';

/// The checklist form as edited in the sheet (`''` = unanswered).
class AssessmentForm {
  AssessmentForm({
    this.appetite = '',
    this.activityLevel = '',
    this.movement = '',
    this.physicalCondition = '',
    this.behavior = '',
    this.otherSigns = '',
    this.notes = '',
  });

  String appetite;
  String activityLevel;
  String movement;
  String physicalCondition;
  String behavior;
  String otherSigns;
  String notes;

  String valueOf(String key) => switch (key) {
        'appetite' => appetite,
        'activityLevel' => activityLevel,
        'movement' => movement,
        'physicalCondition' => physicalCondition,
        'behavior' => behavior,
        'otherSigns' => otherSigns,
        _ => '',
      };

  void setValue(String key, String value) {
    switch (key) {
      case 'appetite':
        appetite = value;
      case 'activityLevel':
        activityLevel = value;
      case 'movement':
        movement = value;
      case 'physicalCondition':
        physicalCondition = value;
      case 'behavior':
        behavior = value;
      case 'otherSigns':
        otherSigns = value;
    }
  }

  /// True once every question has an answer.
  bool get isComplete =>
      appetite.isNotEmpty &&
      activityLevel.isNotEmpty &&
      movement.isNotEmpty &&
      physicalCondition.isNotEmpty &&
      behavior.isNotEmpty &&
      otherSigns.isNotEmpty;
}

const Map<String, String> _recommendations = {
  'low':
      'Sow appears to be in good condition. Continue regular care and ensure clean water is always available.',
  'medium':
      'Continue monitoring the sow closely. Check her appetite and activity again during the next assessment. Inform the farm owner if the condition worsens.',
  'high':
      'Immediate attention is needed. Inform the farm owner right away and consider consulting a veterinarian. Closely observe the sow and document any changes.',
};

/// Derived risk result — `riskLevel` is `low` | `medium` | `high`.
class AssessmentRisk {
  const AssessmentRisk({
    required this.riskLevel,
    required this.riskIndicators,
    required this.recommendation,
  });

  final String riskLevel;
  final List<String> riskIndicators;
  final String recommendation;
}

/// Weighting mirrors the Figma prototype / backend exactly.
AssessmentRisk calculateAssessmentRisk(AssessmentForm form) {
  final indicators = <String>[];
  var score = 0;

  if (form.appetite == 'reduced') {
    score += 1;
    indicators.add('Reduced appetite');
  } else if (form.appetite == 'no-appetite') {
    score += 2;
    indicators.add('No appetite');
  }

  if (form.activityLevel == 'less-active') {
    score += 1;
    indicators.add('Less active than usual');
  } else if (form.activityLevel == 'very-inactive') {
    score += 2;
    indicators.add('Very inactive');
  }

  if (form.movement == 'difficulty-walking') {
    score += 2;
    indicators.add('Difficulty walking');
  }

  if (form.physicalCondition == 'swelling') {
    score += 1;
    indicators.add('Visible swelling');
  } else if (form.physicalCondition == 'wound-or-injury') {
    score += 2;
    indicators.add('Wound or injury observed');
  }

  if (form.behavior == 'unusual') {
    score += 1;
    indicators.add('Unusual behavior');
  }

  if (form.otherSigns == 'unusual-discharge') {
    score += 2;
    indicators.add('Unusual discharge');
  } else if (form.otherSigns == 'other-concern') {
    score += 1;
    indicators.add('Other concern noted');
  }

  final level = score == 0 ? 'low' : (score <= 3 ? 'medium' : 'high');
  return AssessmentRisk(
    riskLevel: level,
    riskIndicators: indicators,
    recommendation: _recommendations[level]!,
  );
}

/// Risk-band colour + label tokens shared by the Sow Condition screen and its
/// sheets. Pinned to the Figma Make prototype's inline `RISK_CONFIG` maps.
class RiskStyle {
  const RiskStyle({
    required this.label,
    required this.shortLabel,
    required this.icon,
    required this.text,
    required this.bg,
    required this.border,
    required this.dot,
    required this.headerBg,
  });

  /// Full band label — "Normal" / "Needs Monitoring" / "Needs Attention".
  final String label;

  /// Compact label for chips / stat cards — "Normal" / "Monitoring" /
  /// "Attention".
  final String shortLabel;
  final IconData icon;
  final Color text;
  final Color bg;
  final Color border;
  final Color dot;

  /// Solid header background (the AssessmentView hero block).
  final Color headerBg;
}

const RiskStyle _lowStyle = RiskStyle(
  label: 'Normal',
  shortLabel: 'Normal',
  icon: Icons.check_circle_outline,
  text: AppColors.emerald700,
  bg: AppColors.emerald50,
  border: AppColors.emerald200,
  dot: AppColors.emerald500,
  headerBg: AppColors.emerald600,
);

const RiskStyle _mediumStyle = RiskStyle(
  label: 'Needs Monitoring',
  shortLabel: 'Monitoring',
  icon: Icons.warning_amber_outlined,
  text: AppColors.amber700,
  bg: AppColors.amber50,
  border: AppColors.amber200,
  dot: AppColors.amber500,
  headerBg: AppColors.amber500,
);

const RiskStyle _highStyle = RiskStyle(
  label: 'Needs Attention',
  shortLabel: 'Attention',
  icon: Icons.error_outline,
  text: AppColors.red700,
  bg: AppColors.red50,
  border: AppColors.red200,
  dot: AppColors.red500,
  headerBg: AppColors.red600,
);

/// Style tokens for a `low` | `medium` | `high` risk level (any other value
/// falls back to the `low` band).
RiskStyle riskStyle(String riskLevel) => switch (riskLevel) {
      'high' => _highStyle,
      'medium' => _mediumStyle,
      _ => _lowStyle,
    };
