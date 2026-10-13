import 'package:flutter/material.dart';

import '../../breeding/sheets/create_breeding_sheet.dart';
import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import 'awaiting_confirmation_section.dart';
import 'empty_gestations.dart';
import 'gestation_card.dart';

enum GestationView { gestation, awaiting }

/// Owner Home lists — same as Web's Sow in Gestation page: one list at a
/// time behind counted tabs: "In Gestation (N)" | "Awaiting (N)". A non-zero
/// Awaiting count is highlighted (amber) so pending decisions aren't missed.
/// "New Breeding" is the Home screen's floating button.
class GestationLists extends StatefulWidget {
  const GestationLists({
    super.key,
    required this.pending,
    required this.confirmed,
  });

  final List<Breeding> pending;
  final List<Breeding> confirmed;

  @override
  State<GestationLists> createState() => _GestationListsState();
}

class _GestationListsState extends State<GestationLists> {
  GestationView _view = GestationView.gestation;

  /// Sows in Gestation: 'all' / 'caretaker' (a caretaker records it) / 'owner'.
  String _farrowFilter = 'all';

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // Two equal tabs across the full width (short labels so both always
        // fit on a phone).
        Row(
          key: const Key('gestationViewTabs'),
          children: [
            Expanded(
              child: _ViewTab(
                key: const Key('gestationTab-gestation'),
                label: context.t('tabInGestation'),
                count: widget.confirmed.length,
                active: _view == GestationView.gestation,
                onTap: () => setState(() => _view = GestationView.gestation),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: _ViewTab(
                key: const Key('gestationTab-awaiting'),
                label: context.t('tabAwaiting'),
                count: widget.pending.length,
                active: _view == GestationView.awaiting,
                attention: widget.pending.isNotEmpty,
                onTap: () => setState(() => _view = GestationView.awaiting),
              ),
            ),
          ],
        ),
        const SizedBox(height: 16),
        if (_view == GestationView.awaiting)
          AwaitingConfirmationSection(pending: widget.pending)
        else if (widget.confirmed.isEmpty)
          EmptyGestations(onCreate: () => openCreateBreedingSheet(context))
        else ...[
          Wrap(
            key: const Key('farrowFilter'),
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final (key, label) in [
                ('all', '${context.t('filterAll')} (${widget.confirmed.length})'),
                (
                  'caretaker',
                  context.t('caretakerRecordsGroup',
                      {'n': widget.confirmed.where((b) => b.farrowingCaretakerId != null).length})
                ),
                ('owner', context.t('youRecordGroup', {'n': widget.confirmed.where((b) => b.farrowingCaretakerId == null).length})),
              ])
                ChoiceChip(
                  key: Key('farrowFilter-$key'),
                  label: Text(label),
                  selected: _farrowFilter == key,
                  showCheckmark: false,
                  selectedColor: AppColors.emerald600,
                  labelStyle: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: _farrowFilter == key ? AppColors.white : AppColors.neutral700,
                  ),
                  onSelected: (_) => setState(() => _farrowFilter = key),
                ),
            ],
          ),
          const SizedBox(height: 12),
          for (final b in widget.confirmed)
            if (_farrowFilter == 'all' ||
                (_farrowFilter == 'caretaker') == (b.farrowingCaretakerId != null)) ...[
              GestationCard(breeding: b),
              const SizedBox(height: 12),
            ],
        ],
      ],
    );
  }
}

/// Counted view tab — emerald when selected; same style as Web's tabs.
class _ViewTab extends StatelessWidget {
  const _ViewTab({
    super.key,
    required this.label,
    required this.count,
    required this.active,
    required this.onTap,
    this.attention = false,
  });

  final String label;
  final int count;
  final bool active;

  /// Highlights the count (amber) while inactive — something needs a decision.
  final bool attention;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final (Color badgeBg, Color badgeFg) = active
        ? (AppColors.white.withValues(alpha: 0.2), AppColors.white)
        : attention
            ? (AppColors.amber100, AppColors.amber700)
            : (AppColors.neutral100, AppColors.neutral600);
    return Material(
      color: active ? AppColors.emerald600 : AppColors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(
          color: active ? AppColors.emerald600 : AppColors.neutral200,
        ),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Container(
          height: 40,
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: active ? FontWeight.w600 : FontWeight.w500,
                    color: active ? AppColors.white : AppColors.neutral600,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 1),
                decoration: BoxDecoration(
                  color: badgeBg,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  '$count',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: badgeFg,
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
