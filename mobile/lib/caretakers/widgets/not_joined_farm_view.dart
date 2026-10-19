import 'package:flutter/material.dart';

import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../state/auth_controller.dart';
import '../farm_invitation_screen.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Shown in place of a Caretaker screen's normal content when the signed-in
/// Caretaker has not yet joined any farm — `MyCaretakerController.record`
/// exists (an invitation was sent) but its status isn't `active` yet. Every
/// farm-scoped screen (Home/Calendar/Tasks/Sow Condition) would otherwise try
/// to load data that 404s ("No active caretaker relationship found for this
/// account.") and show that raw backend message inside a full dashboard
/// shell that still displays the target farm's name/stats as if they were
/// already a member. This makes "not part of a farm yet" the obvious,
/// intentional-looking state instead, with a direct way to act on the
/// pending invitation.
class NotJoinedFarmView extends StatelessWidget {
  const NotJoinedFarmView({super.key, required this.caretakerId});

  /// The pending invitation's `caretakers/{id}` doc id, or null if somehow
  /// unavailable (defensive only — `CaretakerRootScreen` never reaches a
  /// screen using this view without a loaded record).
  final String? caretakerId;

  @override
  Widget build(BuildContext context) {
    final id = caretakerId;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 72,
              height: 72,
              alignment: Alignment.center,
              decoration: const BoxDecoration(
                color: AppColors.neutral100,
                shape: BoxShape.circle,
              ),
              child: const LucideIcon(Lucide.mail, size: 36, color: AppColors.neutral400),
            ),
            const SizedBox(height: 20),
            Text(
              context.t('notJoinedFarmTitle'),
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w600,
                color: AppColors.neutral900,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              context.t('notJoinedFarmDesc'),
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
            ),
            // Signed up with a different email than the one invited: say which.
            if (context.watch<AuthController?>()?.user?.email != null) ...[
              const SizedBox(height: 12),
              Text(
                context.t('ctWrongEmailHint', {'email': context.watch<AuthController?>()!.user!.email!}),
                key: const Key('notJoinedWhichEmail'),
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500, color: AppColors.neutral700),
              ),
            ],
            if (id != null) ...[
              const SizedBox(height: 24),
              OutlinedButton(
                onPressed: () => showFarmInvitationSheet(context, caretakerId: id),
                child: Text(context.t('viewInvitationButton')),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
