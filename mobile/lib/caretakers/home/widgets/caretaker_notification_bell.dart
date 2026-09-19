import 'package:flutter/material.dart';

import '../../../core/app_colors.dart';

/// Visual-only counterpart to the Owner app bar's `_NotificationBell`
/// (`shared/widgets/app_scaffold.dart`). Caretaker Notifications are a later,
/// deferred phase, so this never reads `NotificationController` (that
/// controller is never populated for a Caretaker session anyway — nothing
/// calls its `load()`) and never opens the Owner's notification sheet, which
/// hits an Owner-only endpoint. The icon matches Owner's exactly; tapping it
/// does nothing.
class CaretakerNotificationBell extends StatelessWidget {
  const CaretakerNotificationBell({super.key});

  @override
  Widget build(BuildContext context) {
    return IconButton(
      onPressed: () {},
      icon: const Icon(Icons.notifications_none, color: AppColors.neutral700),
    );
  }
}
