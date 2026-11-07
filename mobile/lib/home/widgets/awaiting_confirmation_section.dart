import 'package:flutter/material.dart';
import '../../shared/widgets/rise_in.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import 'awaiting_confirmation_card.dart';
import 'breeding_short_rows.dart';
import '../../shared/widgets/short_list.dart';
import '../../models/notification.dart';
import '../../shared/widgets/highlight_frame.dart';

enum AwaitingGroup { needsRebreeding, awaitingCheck }

/// Owner Home "Awaiting Check" / "Needs Rebreeding" list (picked on the
/// switch above, which carries the count) — same as Web's: a one-line hint
/// for the decision it needs, then the cards. [pending] is already that
/// group's breedings.
class AwaitingConfirmationSection extends StatelessWidget {
  const AwaitingConfirmationSection({super.key, required this.pending, required this.group, this.highlight, this.short});

  final List<Breeding> pending;
  final AwaitingGroup group;

  /// "View all sows" from a heat check task: this sow's card is outlined.
  final AwaitingNotificationLaunch? highlight;

  /// Short list on: one row each; her card opened from its row.
  final ShortListModel? short;

  @override
  Widget build(BuildContext context) {
    const hintStyle = TextStyle(fontSize: 13, color: AppColors.neutral500);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          context.t(group == AwaitingGroup.needsRebreeding ? 'needsRebreedingHint' : 'awaitingCheckHint'),
          key: const Key('awaitingHint'),
          style: hintStyle,
        ),
        const SizedBox(height: 12),
        if (pending.isEmpty)
          Container(
            padding: const EdgeInsets.symmetric(vertical: 32, horizontal: 16),
            decoration: BoxDecoration(
              color: AppColors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.neutral100),
            ),
            child: Text(
              context.t('awaitingGroupEmpty'),
              key: const Key('awaitingGroupEmpty'),
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
            ),
          )
        else ...[
          if (short != null) ShortListTop(model: short!, count: pending.length),
          for (final (i, b) in pending.indexed)
            RiseIn(delay: listStep(i), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            if (short != null && short!.openId != b.id) ...[
              HighlightFrame(
                key: b.sowId == highlight?.highlightSowId ? ObjectKey(highlight) : null,
                on: b.sowId == highlight?.highlightSowId,
                markKey: JustDone.sow(b.sowId),
                child: AwaitingShortRow(breeding: b, onOpen: () => short!.toggle(b.id)),
              ),
              const SizedBox(height: 8),
            ] else ...[
            OpenCardIf(
              open: short != null,
              id: b.id,
              onHide: () => short?.close(),
              child: HighlightFrame(
              key: b.sowId == highlight?.highlightSowId ? ObjectKey(highlight) : null,
              on: b.sowId == highlight?.highlightSowId,
              markKey: JustDone.sow(b.sowId),
              child: AwaitingConfirmationCard(key: ValueKey('awaiting-${b.id}'), breeding: b, showSowDied: true),
            ),
            ),
            const SizedBox(height: 12),
            ],
            ])),
        ],
      ],
    );
  }
}
