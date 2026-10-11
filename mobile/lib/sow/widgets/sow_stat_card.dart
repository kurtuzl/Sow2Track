import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';

/// One of the two summary cards on Sow Management — Figma `SowProfile.tsx`
/// (`bg-emerald-50 border-emerald-200` / `bg-blue-50 border-blue-200`, icon +
/// label row, `text-3xl` value, caption).
class SowStatCard extends StatelessWidget {
  const SowStatCard({
    super.key,
    required this.icon,
    required this.label,
    required this.value,
    required this.caption,
    required this.background,
    required this.border,
    required this.strong,
    required this.soft,
  });

  final IconData icon;
  final String label;
  final int value;
  final String caption;
  final Color background;
  final Color border;

  /// Value + label colour (`*-700` in the Figma).
  final Color strong;

  /// Icon + caption colour (`*-600` in the Figma).
  final Color soft;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 20, color: soft),
              const SizedBox(width: 8),
              Flexible(
                child: Text(
                  label,
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w500,
                    color: strong,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            '$value',
            style: TextStyle(
              fontSize: 30,
              fontWeight: FontWeight.w700,
              color: strong,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            caption,
            style: TextStyle(fontSize: 12, color: soft),
          ),
        ],
      ),
    );
  }
}

/// The two concrete cards, so the screen and its tests agree on wording/colour.
class SowStatCards extends StatelessWidget {
  const SowStatCards({
    super.key,
    required this.inGestation,
    required this.open,
    this.lactating,
  });

  final int inGestation;
  final int open;

  /// Sows nursing a litter (farrowed within 37 days) — its own card.
  final int? lactating;

  @override
  Widget build(BuildContext context) {
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(
            child: SowStatCard(
              icon: Icons.savings_rounded,
              label: context.t('inGestation'),
              value: inGestation,
              caption: context.t('activePregnanciesCaption'),
              background: AppColors.emerald50,
              border: AppColors.emerald200,
              strong: AppColors.emerald700,
              soft: AppColors.emerald600,
            ),
          ),
          if (lactating != null) ...[
            const SizedBox(width: 12),
            Expanded(
              child: SowStatCard(
                key: const Key('sowStatLactating'),
                icon: Icons.child_friendly_rounded,
                label: context.t('lactatingSectionTitle'),
                value: lactating!,
                caption: context.t('nursingPigletsCaption'),
                background: AppColors.pink50,
                border: AppColors.pink100,
                strong: AppColors.pink700,
                soft: AppColors.pink700,
              ),
            ),
          ],
          const SizedBox(width: 12),
          Expanded(
            child: SowStatCard(
              icon: Icons.circle_outlined,
              label: context.t('openStatus'),
              value: open,
              caption: context.t('readyForBreeding'),
              background: AppColors.blue50,
              border: AppColors.blue200,
              strong: AppColors.blue700,
              soft: AppColors.blue600,
            ),
          ),
        ],
      ),
    );
  }
}
