import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/highlight_frame.dart' show JustDone;
import '../../shared/widgets/snack.dart';
import '../../sow/widgets/archive_sow_flow.dart';
import '../../state/sow_controller.dart';

/// "Sow died?" — a small grey link under a Sows in Gestation card's buttons
/// (never mistaken for her main action). Opens her Archive window right
/// here, Died already picked — the farmer stays on this tab — and the
/// message has Undo. Same as Web's SowDiedLink.
class SowDiedLink extends StatelessWidget {
  const SowDiedLink({super.key, required this.sowId});

  final String sowId;

  Future<void> _ask(BuildContext context) async {
    final sow = context.read<SowController>().sowById(sowId);
    if (sow == null) return;
    final overlay = Overlay.of(context, rootOverlay: true);
    final undo = await archiveSowFlow(context, sow, preset: 'died');
    if (undo == null || !context.mounted) return;
    final undone = context.tRead('archiveUndone', {'tag': sow.tagId});
    final failed = context.tRead('couldNotRestoreSow');
    showSnack(
      context,
      context.tRead('sowArchivedToast', {'tag': sow.tagId}),
      actionLabel: context.tRead('undoAction'),
      onAction: () async {
        try {
          await undo();
          showSnackIn(overlay, undone);
          // Back on this tab: her card outlined.
          JustDone.mark([JustDone.sow(sowId)], '');
        } catch (_) {
          showSnackIn(overlay, failed, tone: SnackTone.error);
        }
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return Center(
      child: TextButton(
        key: const Key('sowDied'),
        style: TextButton.styleFrom(
          foregroundColor: AppColors.neutral500,
          textStyle: const TextStyle(fontSize: 12),
        ),
        onPressed: () => _ask(context),
        child: Text(context.t('sowDiedLink')),
      ),
    );
  }
}
