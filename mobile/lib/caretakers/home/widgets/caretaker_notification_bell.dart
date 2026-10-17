import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/app_colors.dart';
import '../../../state/my_notification_controller.dart';
import '../../notifications/caretaker_notification_center_sheet.dart';
import '../../../notifications/notification_look.dart';
import '../../../shared/widgets/lucide_icons.dart';

/// Phase 10 — real Caretaker counterpart to the Owner app bar's
/// `_NotificationBell` (`shared/widgets/app_scaffold.dart`): reads
/// [MyNotificationController]'s unread count and opens the Caretaker's own
/// notification center on tap. Previously a visual-only stub (deferred
/// pre-Phase-10) that never read any controller and did nothing on tap.
class CaretakerNotificationBell extends StatelessWidget {
  const CaretakerNotificationBell({super.key});

  @override
  Widget build(BuildContext context) {
    // The red badge: how many things need you (not how much news is unread).
    final count = context.select<MyNotificationController, int>(
      (c) => c.notifications.where(notificationToDo).length,
    );

    return Stack(
      alignment: Alignment.center,
      children: [
        IconButton(
          onPressed: () => openCaretakerNotificationCenterSheet(context),
          icon: const LucideIcon(Lucide.bell, color: AppColors.neutral700),
        ),
        if (count > 0)
          Positioned(
            top: 8,
            right: 6,
            child: Container(
              width: 16,
              height: 16,
              alignment: Alignment.center,
              decoration: const BoxDecoration(
                color: AppColors.red500,
                shape: BoxShape.circle,
              ),
              child: Text(
                count > 9 ? '9+' : '$count',
                style: const TextStyle(
                  color: AppColors.white,
                  fontSize: 10,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ),
      ],
    );
  }
}
