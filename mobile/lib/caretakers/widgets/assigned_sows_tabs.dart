import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/sow.dart';
import '../../state/sow_controller.dart';

/// The sow lists' four groups, in the same order and colours as Sows & Boars.
enum AssignedSowGroup { gestation, awaiting, lactating, open }

/// Her group from her breeding records — bred and waiting for her pregnancy
/// check is its own group, so Open is only the sows ready for breeding.
AssignedSowGroup assignedSowGroupOf(Sow sow, List<Breeding> breedings, String today) {
  final stage = sowStageOrSaved(
    [for (final b in breedings) if (b.sowId == sow.id) b],
    today,
    savedInGestation: sow.isInGestation,
  );
  if (stage == SowStage.awaiting) return AssignedSowGroup.awaiting;
  return switch (sowStageGroupOf(stage)) {
    SowStageGroup.gestation => AssignedSowGroup.gestation,
    SowStageGroup.lactating => AssignedSowGroup.lactating,
    SowStageGroup.open => AssignedSowGroup.open,
  };
}

({String label, String empty, Color dot, Color text}) _style(AssignedSowGroup g) => switch (g) {
  AssignedSowGroup.gestation => (
      label: 'inGestation',
      empty: 'noAssignedSowsInGestation',
      dot: AppColors.emerald500,
      text: AppColors.emerald600,
    ),
  AssignedSowGroup.awaiting => (
      label: 'awaitingCheckGroup',
      empty: 'noAssignedSowsAwaiting',
      dot: AppColors.amber500,
      text: AppColors.amber700,
    ),
  AssignedSowGroup.lactating => (
      label: 'lactatingSectionTitle',
      empty: 'noAssignedSowsLactating',
      dot: AppColors.pink500,
      text: AppColors.pink600,
    ),
  AssignedSowGroup.open => (
      label: 'openStatus',
      empty: 'noAssignedSowsOpen',
      dot: AppColors.blue500,
      text: AppColors.blue600,
    ),
};

/// A caretaker's Assigned Sows: In Gestation / Awaiting Check / After
/// Farrowing / Open tabs (from the farm's breedings) over their sows. Used by
/// the Caretaker card and Caretaker Details — same as Web's AssignedSowsTabs.
class AssignedSowsTabs extends StatefulWidget {
  const AssignedSowsTabs({super.key, required this.sows});

  final List<Sow> sows;

  @override
  State<AssignedSowsTabs> createState() => _AssignedSowsTabsState();
}

class _AssignedSowsTabsState extends State<AssignedSowsTabs> {
  AssignedSowGroup _tab = AssignedSowGroup.gestation;

  @override
  Widget build(BuildContext context) {
    final breedings = context.watch<SowController?>()?.breedings ?? const <Breeding>[];
    final today = todayString();
    AssignedSowGroup groupOf(Sow s) => assignedSowGroupOf(s, breedings, today);
    final shown = widget.sows.where((s) => groupOf(s) == _tab).toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // Wraps onto a second line on a narrow phone.
        Container(
          padding: const EdgeInsets.all(3),
          decoration: BoxDecoration(color: AppColors.neutral100, borderRadius: BorderRadius.circular(10)),
          child: Wrap(
            spacing: 2,
            runSpacing: 2,
            children: [
              for (final g in AssignedSowGroup.values)
                _TabChip(
                  key: Key('assignedSowsTab-${g.name}'),
                  label: '${context.t(_style(g).label)} (${widget.sows.where((s) => groupOf(s) == g).length})',
                  dot: _style(g).dot,
                  active: _tab == g,
                  onTap: () => setState(() => _tab = g),
                ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        if (shown.isEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: Text(
              context.t(_style(_tab).empty),
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 12, color: AppColors.neutral400),
            ),
          )
        else
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [for (final sow in shown) AssignedSowMiniCard(sow: sow, group: _tab)],
          ),
      ],
    );
  }
}

class _TabChip extends StatelessWidget {
  const _TabChip({super.key, required this.label, required this.dot, required this.active, required this.onTap});

  final String label;
  final Color dot;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(
          color: active ? AppColors.white : Colors.transparent,
          borderRadius: BorderRadius.circular(8),
          boxShadow: active
              ? const [BoxShadow(color: Color(0x14000000), blurRadius: 2, offset: Offset(0, 1))]
              : null,
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(width: 6, height: 6, decoration: BoxDecoration(color: dot, shape: BoxShape.circle)),
            const SizedBox(width: 5),
            Text(
              label,
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: active ? AppColors.neutral900 : AppColors.neutral500,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Compact assigned-sow card — tag / breed / stage dot, matching
/// `SowListCard`'s visual language (not a pink-dominant chip).
class AssignedSowMiniCard extends StatelessWidget {
  const AssignedSowMiniCard({super.key, required this.sow, required this.group});

  final Sow sow;
  final AssignedSowGroup group;

  @override
  Widget build(BuildContext context) {
    final style = _style(group);
    return Container(
      width: 150,
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            sow.tagId,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.neutral900),
          ),
          Text(
            sow.breed.isEmpty ? '—' : sow.breed,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
          ),
          const SizedBox(height: 4),
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(width: 6, height: 6, decoration: BoxDecoration(color: style.dot, shape: BoxShape.circle)),
              const SizedBox(width: 5),
              Flexible(
                child: Text(
                  context.t(style.label),
                  style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: style.text),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
