import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/assessment.dart';
import '../../i18n/t.dart';
import '../../models/health_assessment.dart';

/// Shared building blocks for the Sow Condition sheets — Figma Make
/// `HealthAssessmentModal` / `AssessmentViewModal` / `AssessmentHistoryModal`
/// and the `SowDetails` per-cycle "Health Assessments" modal.

/// A pill showing the risk band — `text-xs px-2.5 py-1 rounded-full border`.
class RiskBadge extends StatelessWidget {
  const RiskBadge({super.key, required this.riskLevel});

  final String riskLevel;

  @override
  Widget build(BuildContext context) {
    final cfg = riskStyle(riskLevel);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: cfg.bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: cfg.border),
      ),
      child: Text(
        context.t(cfg.labelKey),
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w600,
          color: cfg.text,
        ),
      ),
    );
  }
}

/// The "Risk Indicators" block: one tinted row per indicator, or an emerald
/// "No risk indicators observed" row when the list is empty.
class RiskIndicators extends StatelessWidget {
  const RiskIndicators({
    super.key,
    required this.riskLevel,
    required this.indicators,
  });

  final String riskLevel;
  final List<String> indicators;

  @override
  Widget build(BuildContext context) {
    if (indicators.isEmpty) {
      return _Row(
        icon: Icons.check_circle_outline,
        color: AppColors.emerald700,
        iconColor: AppColors.emerald600,
        background: AppColors.emerald50,
        border: AppColors.emerald200,
        text: context.t('noRiskIndicatorsObserved'),
      );
    }
    final cfg = riskStyle(riskLevel);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (var i = 0; i < indicators.length; i++) ...[
          if (i != 0) const SizedBox(height: 8),
          _Row(
            icon: cfg.icon,
            color: cfg.text,
            iconColor: cfg.text,
            background: cfg.bg,
            border: cfg.border,
            text: indicators[i],
          ),
        ],
      ],
    );
  }
}

class _Row extends StatelessWidget {
  const _Row({
    required this.icon,
    required this.color,
    required this.iconColor,
    required this.background,
    required this.border,
    required this.text,
  });

  final IconData icon;
  final Color color;
  final Color iconColor;
  final Color background;
  final Color border;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: border),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 16, color: iconColor),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              text,
              style: TextStyle(fontSize: 14, color: color),
            ),
          ),
        ],
      ),
    );
  }
}

/// Blue "Recommendation" card — `bg-blue-50 border border-blue-100 rounded-xl
/// p-4`, italic `text-blue-900`.
class RecommendationCard extends StatelessWidget {
  const RecommendationCard({super.key, required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.blue50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.blue200),
      ),
      child: Text(
        '"$text"',
        style: const TextStyle(
          fontSize: 14,
          height: 1.5,
          fontStyle: FontStyle.italic,
          color: AppColors.blue900,
        ),
      ),
    );
  }
}

/// A 2-column label/value grid of the six checklist answers — Figma
/// `SowDetails` per-cycle Health Assessments modal.
class ObservationGrid extends StatelessWidget {
  const ObservationGrid({super.key, required this.assessment});

  final HealthAssessment assessment;

  @override
  Widget build(BuildContext context) {
    final cells = <Widget>[
      _cell(context.t('qAppetite'),
          context.t(assessmentOptionLabelKey('appetite', assessment.appetite))),
      _cell(
          context.t('qActivityLevel'),
          context.t(assessmentOptionLabelKey(
              'activityLevel', assessment.activityLevel))),
      _cell(context.t('qMovement'),
          context.t(assessmentOptionLabelKey('movement', assessment.movement))),
      _cell(
          context.t('qPhysicalCondition'),
          context.t(assessmentOptionLabelKey(
              'physicalCondition', assessment.physicalCondition))),
      _cell(context.t('qBehavior'),
          context.t(assessmentOptionLabelKey('behavior', assessment.behavior))),
      _cell(
          context.t('qOtherSigns'),
          context.t(
              assessmentOptionLabelKey('otherSigns', assessment.otherSigns))),
    ];

    final rows = <Widget>[];
    for (var i = 0; i < cells.length; i += 2) {
      rows.add(Padding(
        padding: EdgeInsets.only(top: i == 0 ? 0 : 10),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(child: cells[i]),
            const SizedBox(width: 16),
            Expanded(
              child: i + 1 < cells.length
                  ? cells[i + 1]
                  : const SizedBox.shrink(),
            ),
          ],
        ),
      ));
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: rows,
    );
  }

  Widget _cell(String label, String value) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
          const SizedBox(height: 2),
          Text(
            value,
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w500,
              color: AppColors.neutral800,
            ),
          ),
        ],
      );
}

/// A grid of the assessment photos (base64 `data:image/...` URLs). Renders
/// nothing when there are no photos.
class AssessmentPhotoGrid extends StatelessWidget {
  const AssessmentPhotoGrid({
    super.key,
    required this.photos,
    this.columns = 3,
  });

  final List<String> photos;
  final int columns;

  @override
  Widget build(BuildContext context) {
    if (photos.isEmpty) return const SizedBox.shrink();
    return GridView.count(
      crossAxisCount: columns,
      mainAxisSpacing: 8,
      crossAxisSpacing: 8,
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      children: [
        for (final photo in photos)
          ClipRRect(
            borderRadius: BorderRadius.circular(12),
            child: DecoratedBox(
              decoration: BoxDecoration(
                border: Border.all(color: AppColors.neutral200),
                borderRadius: BorderRadius.circular(12),
                color: AppColors.neutral100,
              ),
              child: AssessmentPhoto(dataUrl: photo),
            ),
          ),
      ],
    );
  }
}

/// Decodes a `data:image/...;base64,...` URL to its bytes, or `null` if it is
/// not a base64 image data URL. Shared by every assessment photo view and the
/// capture field.
Uint8List? decodeAssessmentPhoto(String dataUrl) {
  final comma = dataUrl.indexOf(',');
  if (comma < 0 || !dataUrl.startsWith('data:image/')) return null;
  try {
    return base64Decode(dataUrl.substring(comma + 1));
  } catch (_) {
    return null;
  }
}

/// A square thumbnail for one photo data URL, with a broken-image fallback.
class AssessmentPhoto extends StatelessWidget {
  const AssessmentPhoto({super.key, required this.dataUrl});

  final String dataUrl;

  @override
  Widget build(BuildContext context) {
    final bytes = decodeAssessmentPhoto(dataUrl);
    if (bytes == null) {
      return const AspectRatio(
        aspectRatio: 1,
        child: Icon(Icons.broken_image_outlined, color: AppColors.neutral400),
      );
    }
    return AspectRatio(
      aspectRatio: 1,
      child: Image.memory(bytes, fit: BoxFit.cover),
    );
  }
}

/// A short section label — `text-sm font-semibold text-neutral-800`.
class AssessmentSectionLabel extends StatelessWidget {
  const AssessmentSectionLabel(this.text, {super.key, this.uppercase = false});

  final String text;
  final bool uppercase;

  @override
  Widget build(BuildContext context) {
    return Text(
      uppercase ? text.toUpperCase() : text,
      style: TextStyle(
        fontSize: uppercase ? 12 : 14,
        fontWeight: FontWeight.w600,
        letterSpacing: uppercase ? 0.5 : 0,
        color: uppercase ? AppColors.neutral500 : AppColors.neutral800,
      ),
    );
  }
}
