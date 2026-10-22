import 'package:flutter/material.dart';

import '../../auth/about_sheet.dart';
import '../../core/app_colors.dart';
import 'language_toggle.dart';
import 'role_selector.dart';

/// Shared shell for the auth screens (Sign in, Create account, Reset,
/// Verify email): a plain white page, a compact top row ([topBar] — e.g.
/// "← Sign in" — and the EN/TL switch), the screen's content centred in the
/// space left (scrolls when it doesn't fit), and the Features · Roles · How
/// to use bar at the bottom, which opens "About Sow2Track" — same idea as
/// Web's `AuthShell`.
class AuthScaffold extends StatelessWidget {
  const AuthScaffold({
    super.key,
    required this.child,
    this.topBar,
    this.aboutRole = SignUpRole.owner,
    this.verticalPadding = 16,
  });

  final Widget child;

  /// Optional leading content in the compact top row (Sign Up's "← Sign in").
  final Widget? topBar;

  /// The role the About sheet opens on (the role card picked on the screen).
  final SignUpRole aboutRole;

  final double verticalPadding;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.white,
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
              child: Row(
                children: [
                  Expanded(child: topBar ?? const SizedBox.shrink()),
                  const LanguageToggle(),
                ],
              ),
            ),
            Expanded(
              child: CustomScrollView(
                slivers: [
                  SliverFillRemaining(
                    hasScrollBody: false,
                    child: Padding(
                      padding: EdgeInsets.fromLTRB(24, verticalPadding, 24, 16),
                      child: Column(
                        children: [
                          Expanded(
                            child: Center(
                              child: ConstrainedBox(
                                constraints: const BoxConstraints(maxWidth: 384),
                                child: child,
                              ),
                            ),
                          ),
                          const SizedBox(height: 20),
                          ConstrainedBox(
                            constraints: const BoxConstraints(maxWidth: 384),
                            child: AboutBar(role: aboutRole),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
