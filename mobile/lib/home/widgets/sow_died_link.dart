import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/highlight_frame.dart' show JustDone;
import '../../sow/sow_details_screen.dart' show OpenArchiveLaunch;

/// "Sow died?" — a small grey link under a Sows in Gestation card's buttons
/// (never mistaken for her main action). Opens her page with Archive asked
/// right away, Died already picked. Same as Web's SowDiedLink.
class SowDiedLink extends StatelessWidget {
  const SowDiedLink({super.key, required this.sowId});

  final String sowId;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: TextButton(
        key: const Key('sowDied'),
        style: TextButton.styleFrom(
          foregroundColor: AppColors.neutral500,
          textStyle: const TextStyle(fontSize: 12),
        ),
        onPressed: () async {
          await GoRouter.maybeOf(
            context,
          )?.push('/sow/$sowId', extra: const OpenArchiveLaunch(reason: 'died'));
          // Back on the same tab: her card outlined (if she's still here).
          JustDone.mark([JustDone.sow(sowId)], '');
        },
        child: Text(context.t('sowDiedLink')),
      ),
    );
  }
}
