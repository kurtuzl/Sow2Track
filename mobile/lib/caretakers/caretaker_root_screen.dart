import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../i18n/t.dart';
import '../models/caretaker.dart';
import '../state/auth_controller.dart';
import '../state/my_caretaker_controller.dart';
import 'home/caretaker_home_screen.dart';
import '../shared/widgets/lucide_icons.dart';

/// The Caretaker's own app shell — a separate root from the Owner's
/// `createRouter`/`AppScaffold` (wired in `app.dart`, not `router.dart`).
/// Caretaker Tasks/Sow Condition/Settings/Notifications are later, deferred
/// phases; a Caretaker never sees the Owner's screens either way. An active
/// caretaker now lands on the real [CaretakerHomeScreen] (Phase 4) — the
/// throwaway "more features coming soon" placeholder is gone.
///
/// Phase 12 — a PENDING caretaker also lands on [CaretakerHomeScreen]
/// (Option A), not a full-screen [FarmInvitationScreen] takeover: they need
/// the normal app shell (app bar + notification bell + drawer) so a
/// farmInvitation notification is reachable. [CaretakerHomeScreen] itself is
/// untouched — its existing "no active caretaker relationship" error state
/// (from `MyHomeController`'s own 404 handling) is exactly what renders for
/// a pending caretaker with no active farm yet, satisfying "existing content
/// that requires an active farm may show its existing empty/error/
/// placeholder state" without any bespoke placeholder widget.
class CaretakerRootScreen extends StatefulWidget {
  const CaretakerRootScreen({super.key});

  @override
  State<CaretakerRootScreen> createState() => _CaretakerRootScreenState();
}

class _CaretakerRootScreenState extends State<CaretakerRootScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<MyCaretakerController>().load();
    });
  }

  @override
  Widget build(BuildContext context) {
    final c = context.watch<MyCaretakerController>();

    switch (c.status) {
      case MyCaretakerLoadStatus.idle:
      case MyCaretakerLoadStatus.loading:
        return const Scaffold(body: Center(child: CircularProgressIndicator()));

      case MyCaretakerLoadStatus.error:
        return _MessageScaffold(
          icon: Lucide.circleAlert,
          iconColor: AppColors.red600,
          iconBackground: AppColors.red50,
          title: c.error ?? context.t('couldNotLoadMyCaretakerStatus'),
          onRetry: () => context.read<MyCaretakerController>().load(),
        );

      case MyCaretakerLoadStatus.notFound:
        return _MessageScaffold(
          icon: Lucide.mail,
          iconColor: AppColors.neutral400,
          iconBackground: AppColors.neutral100,
          title: context.t('noCaretakerInvitationTitle'),
          subtitle: context.t('noCaretakerInvitationDesc'),
          onRetry: () => context.read<MyCaretakerController>().load(),
        );

      case MyCaretakerLoadStatus.ready:
        final record = c.record;
        if (record == null) {
          // Defensive — shouldn't happen when status is ready.
          return _MessageScaffold(
            icon: Lucide.mail,
            iconColor: AppColors.neutral400,
            iconBackground: AppColors.neutral100,
            title: context.t('noCaretakerInvitationTitle'),
            subtitle: context.t('noCaretakerInvitationDesc'),
            onRetry: () => context.read<MyCaretakerController>().load(),
          );
        }
        switch (record.status) {
          case CaretakerStatus.pending:
          case CaretakerStatus.active:
            return const CaretakerHomeScreen();
          case CaretakerStatus.declined:
            // A declined invitation has nothing further to do — treat it the
            // same as "no invitation." Defensive only: getMyCaretakerRecord's
            // own linked-doc lookup already skips declined relationships
            // (Issue 8), so this case is unreachable from the backend today.
            return _MessageScaffold(
              icon: Lucide.mail,
              iconColor: AppColors.neutral400,
              iconBackground: AppColors.neutral100,
              title: context.t('noCaretakerInvitationTitle'),
              subtitle: context.t('noCaretakerInvitationDesc'),
              onRetry: () => context.read<MyCaretakerController>().load(),
            );
        }
    }
  }
}

class _MessageScaffold extends StatelessWidget {
  const _MessageScaffold({
    required this.icon,
    required this.iconColor,
    required this.iconBackground,
    required this.title,
    this.subtitle,
    required this.onRetry,
  });

  final LucideGlyph icon;
  final Color iconColor;
  final Color iconBackground;
  final String title;
  final String? subtitle;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.neutral50,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                width: 72,
                height: 72,
                alignment: Alignment.center,
                decoration: BoxDecoration(color: iconBackground, shape: BoxShape.circle),
                child: LucideIcon(icon, size: 36, color: iconColor),
              ),
              const SizedBox(height: 20),
              Text(
                title,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w600,
                  color: AppColors.neutral900,
                ),
              ),
              if (subtitle != null) ...[
                const SizedBox(height: 8),
                Text(
                  subtitle!,
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
                ),
              ],
              const SizedBox(height: 24),
              // A `Wrap` (not `Row`) — this screen is reached both as
              // `MaterialApp.home` (bounded width) and via a pop-back from a
              // pushed route (e.g. FarmInvitationScreen after Decline), where
              // the in-flight transition can hand this subtree an unbounded
              // width for a frame. `Row(mainAxisAlignment: center)` asserts on
              // that ("BoxConstraints forces an infinite width"); `Wrap`
              // tolerates both bounded and unbounded incoming width, and
              // reflows the two buttons onto a second line on very narrow
              // screens instead of overflowing.
              Wrap(
                alignment: WrapAlignment.center,
                spacing: 12,
                children: [
                  OutlinedButton(onPressed: onRetry, child: Text(context.t('tryAgain'))),
                  OutlinedButton.icon(
                    onPressed: () => context.read<AuthController>().signOut(),
                    icon: const LucideIcon(Lucide.logOut, size: 18),
                    label: Text(context.t('logOut')),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
