import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';

/// Translation key for a sow stage — the same words everywhere.
String sowStageLabelKey(SowStage stage) => switch (stage) {
  SowStage.gestation => 'inGestationSectionTitle',
  SowStage.lactating => 'lactatingSectionTitle',
  SowStage.awaiting => 'awaitingCheckGroup',
  SowStage.none => 'notInGestationSectionTitle',
};

/// The same stage chip — same name, same colour — wherever a sow is shown
/// (Owner and Caretaker). Same as Web's SowStageChip.
class SowStageChip extends StatelessWidget {
  const SowStageChip({super.key, required this.stage});

  final SowStage stage;

  @override
  Widget build(BuildContext context) {
    final (bg, fg) = switch (stage) {
      SowStage.gestation => (AppColors.emerald50, AppColors.emerald700),
      SowStage.lactating => (AppColors.pink50, AppColors.pink700),
      SowStage.awaiting => (AppColors.amber50, AppColors.amber700),
      SowStage.none => (AppColors.blue50, AppColors.blue700),
    };
    return Container(
      key: Key('sowStage-${stage.name}'),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 6,
            height: 6,
            decoration: BoxDecoration(color: fg, shape: BoxShape.circle),
          ),
          const SizedBox(width: 6),
          Text(
            context.t(sowStageLabelKey(stage)),
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: fg,
            ),
          ),
        ],
      ),
    );
  }
}
