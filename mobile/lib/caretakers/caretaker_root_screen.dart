import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../i18n/t.dart';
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
        return _LoadErrorScreen(
          offline: c.offline,
          onRetry: () => context.read<MyCaretakerController>().load(),
        );

      // Not invited yet, invited, joined or declined: the app is open either
      // way. Home shows its real layout — empty, with "Waiting for a farm
      // invite" (and the email to give the owner) until they join; the
      // minute refresh picks up a new invitation.
      case MyCaretakerLoadStatus.notFound:
      case MyCaretakerLoadStatus.ready:
        return const CaretakerHomeScreen();
    }
  }
}

/// Can't load: no internet / server down, or the server answered with an
/// error. Plain words (never the server address), one big Try again, and
/// Log Out as a quiet way out.
class _LoadErrorScreen extends StatelessWidget {
  const _LoadErrorScreen({required this.offline, required this.onRetry});

  final bool offline;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      key: const Key('caretakerLoadError'),
      backgroundColor: AppColors.neutral50,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 32),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 400),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: 80,
                    height: 80,
                    alignment: Alignment.center,
                    decoration: const BoxDecoration(
                      color: AppColors.amber50,
                      shape: BoxShape.circle,
                    ),
                    child: LucideIcon(
                      offline ? Lucide.wifiOff : Lucide.circleAlert,
                      size: 38,
                      color: AppColors.amber600,
                    ),
                  ),
                  const SizedBox(height: 24),
                  Text(
                    context.t(offline ? 'offlineTitle' : 'loadFailedTitle'),
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 20,
                      fontWeight: FontWeight.w700,
                      color: AppColors.neutral900,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    context.t(offline ? 'offlineBody' : 'loadFailedBody'),
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 14,
                      height: 1.5,
                      color: AppColors.neutral600,
                    ),
                  ),
                  const SizedBox(height: 28),
                  SizedBox(
                    width: double.infinity,
                    height: 50,
                    child: ElevatedButton.icon(
                      key: const Key('caretakerLoadRetry'),
                      onPressed: onRetry,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.emerald600,
                        foregroundColor: AppColors.white,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                      ),
                      icon: const LucideIcon(
                        Lucide.refreshCw,
                        size: 18,
                        color: AppColors.white,
                      ),
                      label: Text(
                        context.t('tryAgain'),
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextButton.icon(
                    key: const Key('caretakerLoadLogOut'),
                    onPressed: () => context.read<AuthController>().signOut(),
                    style: TextButton.styleFrom(
                      foregroundColor: AppColors.neutral600,
                      minimumSize: const Size(0, 44),
                    ),
                    icon: const LucideIcon(
                      Lucide.logOut,
                      size: 16,
                      color: AppColors.neutral600,
                    ),
                    label: Text(context.t('logOut')),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
