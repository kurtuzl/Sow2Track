import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/pig_icons.dart';
import '../../shared/widgets/lucide_icons.dart';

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
    this.pig,
  });

  final LucideGlyph icon;

  /// A pig head icon (sow / boar / sow with piglet) instead of [icon].
  final PigIconKind? pig;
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
        // Same as Web: a 2px border in the card's soft colour.
        border: Border.all(color: border, width: 2),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              pig != null ? PigIcon(pig!, size: 20, color: soft) : LucideIcon(icon, size: 20, color: soft),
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
            // Grey caption, same as Web.
            style: const TextStyle(fontSize: 12, height: 1.35, color: AppColors.neutral500),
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
    this.awaiting,
  });

  final int inGestation;
  final int open;

  /// Sows nursing a litter (farrowed within 37 days) — its own card.
  final int? lactating;

  /// Bred and waiting for her pregnancy check (the Owner's list) — its own
  /// card, so Open is only the sows ready for breeding. With it, the cards
  /// sit in a 2×2 grid (four in a row is too tight on a phone).
  final int? awaiting;

  @override
  Widget build(BuildContext context) {
    final gestation = SowStatCard(
      icon: Lucide.piggyBank,
      pig: PigIconKind.sow,
      label: context.t('inGestation'),
      value: inGestation,
      caption: context.t('activePregnanciesCaption'),
      background: AppColors.emerald50,
      border: AppColors.emerald200,
      strong: AppColors.emerald700,
      soft: AppColors.emerald600,
    );
    final nursing = lactating == null
        ? null
        : SowStatCard(
            key: const Key('sowStatLactating'),
            icon: Lucide.baby,
            pig: PigIconKind.sowWithPiglet,
            label: context.t('lactatingSectionTitle'),
            value: lactating!,
            caption: context.t('nursingPigletsCaption'),
            background: AppColors.pink50,
            border: AppColors.pink200,
            strong: AppColors.pink700,
            soft: AppColors.pink600,
          );
    final openCard = SowStatCard(
      key: const Key('sowStatOpen'),
      icon: Lucide.circle,
      label: context.t('openStatus'),
      value: open,
      caption: context.t('readyForBreeding'),
      background: AppColors.blue50,
      border: AppColors.blue200,
      strong: AppColors.blue700,
      soft: AppColors.blue600,
    );

    Widget row(List<Widget> cards) => IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (var i = 0; i < cards.length; i++) ...[
                if (i > 0) const SizedBox(width: 12),
                Expanded(child: cards[i]),
              ],
            ],
          ),
        );

    if (awaiting == null) {
      return row([gestation, ?nursing, openCard]);
    }
    final waiting = SowStatCard(
      key: const Key('sowStatAwaiting'),
      icon: Lucide.clock,
      label: context.t('awaitingCheckGroup'),
      value: awaiting!,
      caption: context.t('awaitingCheckCaption'),
      background: AppColors.amber50,
      border: AppColors.amber200,
      strong: AppColors.amber700,
      soft: AppColors.amber600,
    );
    return Column(
      children: [
        row([gestation, waiting]),
        const SizedBox(height: 12),
        row([?nursing, openCard]),
      ],
    );
  }
}
