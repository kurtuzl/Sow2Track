import 'package:flutter/material.dart';

import '../../../core/app_colors.dart';
import '../../../shared/widgets/app_logo.dart';
import '../../../shared/widgets/session_transitions.dart';
import 'caretaker_notification_bell.dart';
import '../../../shared/widgets/lucide_icons.dart';

/// Caretaker's app bar — visually matches the Owner `AppScaffold`'s `AppBar`
/// (`shared/widgets/app_scaffold.dart`) exactly: white background, no
/// elevation, centred Sow2Track branding, notification bell, and now a
/// hamburger that opens the Caretaker's own `CaretakerDrawer`.
class CaretakerAppBar extends StatelessWidget implements PreferredSizeWidget {
  const CaretakerAppBar({super.key, this.showBack = false});

  /// ← instead of the menu (a page opened from a task).
  final bool showBack;

  @override
  Widget build(BuildContext context) {
    return AppBar(
      backgroundColor: AppColors.white,
      surfaceTintColor: AppColors.white,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: true,
      titleSpacing: 0,
      leading: showBack
          // Opened from a task: back where you came from.
          ? IconButton(
              key: const Key('appBarBack'),
              icon: const LucideIcon(
                Lucide.arrowLeft,
                color: AppColors.neutral700,
              ),
              tooltip: MaterialLocalizations.of(context).backButtonTooltip,
              onPressed: () => Navigator.of(context).maybePop(),
            )
          : Builder(
              builder: (context) => IconButton(
                icon: const LucideIcon(Lucide.menu, color: AppColors.neutral700),
                onPressed: () => Scaffold.of(context).openDrawer(),
              ),
            ),
      title: const Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          HeaderLogoAnchor(child: AppLogo(size: 32, borderRadius: 8)),
          SizedBox(width: 8),
          Text(
            'Sow2Track',
            style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w700,
              color: AppColors.neutral900,
            ),
          ),
        ],
      ),
      actions: const [CaretakerNotificationBell(), SizedBox(width: 4)],
      bottom: const PreferredSize(
        preferredSize: Size.fromHeight(1),
        child: Divider(height: 1, thickness: 1, color: AppColors.neutral200),
      ),
    );
  }

  @override
  Size get preferredSize => const Size.fromHeight(kToolbarHeight + 1);
}
