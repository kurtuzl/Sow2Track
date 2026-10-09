import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import 'awaiting_confirmation_card.dart';

enum AwaitingGroup { needsRebreeding, awaitingCheck }

/// Owner Home "Awaiting Confirmation" view (the tab title carries its count)
/// — same as Web's: a one-line hint, then chips for the decision each
/// breeding needs: "Awaiting Check (N)" (pending) and "Needs Rebreeding
/// (N)" (unsuccessful). The first non-empty group is selected by default.
class AwaitingConfirmationSection extends StatefulWidget {
  const AwaitingConfirmationSection({super.key, required this.pending});

  final List<Breeding> pending;

  @override
  State<AwaitingConfirmationSection> createState() => _AwaitingConfirmationSectionState();
}

class _AwaitingConfirmationSectionState extends State<AwaitingConfirmationSection> {
  AwaitingGroup? _picked;

  @override
  Widget build(BuildContext context) {
    final pending = widget.pending;
    const hintStyle = TextStyle(fontSize: 13, color: AppColors.neutral500);
    if (pending.isEmpty) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(context.t('awaitingSectionHint'), style: hintStyle),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.symmetric(vertical: 32, horizontal: 16),
            decoration: BoxDecoration(
              color: AppColors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.neutral100),
            ),
            child: Text(
              context.t('awaitingEmpty'),
              key: const Key('awaitingEmpty'),
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
            ),
          ),
        ],
      );
    }

    final needsRebreeding =
        pending.where((b) => b.pregnancyStatus == Breeding.statusUnsuccessful).toList();
    final awaitingCheck =
        pending.where((b) => b.pregnancyStatus != Breeding.statusUnsuccessful).toList();
    final group = _picked ??
        (awaitingCheck.isNotEmpty ? AwaitingGroup.awaitingCheck : AwaitingGroup.needsRebreeding);
    final shown = group == AwaitingGroup.needsRebreeding ? needsRebreeding : awaitingCheck;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(context.t('awaitingSectionHint'), style: hintStyle),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final (value, labelKey, count) in [
              (AwaitingGroup.awaitingCheck, 'awaitingCheckGroup', awaitingCheck.length),
              (AwaitingGroup.needsRebreeding, 'needsRebreedingGroup', needsRebreeding.length),
            ])
              _GroupChip(
                key: Key('awaitingChip-${value.name}'),
                label: '${context.t(labelKey)} ($count)',
                active: group == value,
                onTap: () => setState(() => _picked = value),
              ),
          ],
        ),
        const SizedBox(height: 14),
        if (shown.isEmpty)
          Container(
            padding: const EdgeInsets.symmetric(vertical: 24, horizontal: 16),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.neutral200),
            ),
            child: Text(
              context.t('awaitingGroupEmpty'),
              key: const Key('awaitingGroupEmpty'),
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
            ),
          )
        else
          for (final b in shown) ...[
            AwaitingConfirmationCard(key: ValueKey('awaiting-${b.id}'), breeding: b),
            const SizedBox(height: 12),
          ],
      ],
    );
  }
}

/// Rounded filter chip — emerald when selected (same as Web's chips).
class _GroupChip extends StatelessWidget {
  const _GroupChip({super.key, required this.label, required this.active, required this.onTap});

  final String label;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: active ? AppColors.emerald50 : AppColors.white,
      shape: StadiumBorder(
        side: BorderSide(color: active ? AppColors.emerald200 : AppColors.neutral200),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
          child: Text(
            label,
            style: TextStyle(
              fontSize: 13,
              fontWeight: active ? FontWeight.w600 : FontWeight.w500,
              color: active ? AppColors.emerald700 : AppColors.neutral600,
            ),
          ),
        ),
      ),
    );
  }
}
