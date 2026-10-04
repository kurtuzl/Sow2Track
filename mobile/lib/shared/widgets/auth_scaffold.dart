import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import 'language_toggle.dart';

/// Shared shell for the auth screens: the Figma's emerald-50 -> white vertical
/// gradient, a scrollable body, and content centred in a `max-w-sm` (384px)
/// column.
///
/// The language toggle now sits in a single compact top row (alongside
/// [topBar], e.g. Sign Up's "Back" link) instead of its own full-width,
/// centred row above the logo — that used to spend a whole extra row of
/// vertical space on a secondary action before the brand header even
/// appeared. Pulling it up here also means every auth screen's content
/// column starts at exactly the same place, which is a big part of what
/// makes Login / Sign Up / Forgot Password read as one consistent system
/// rather than three independently laid-out screens.
class AuthScaffold extends StatelessWidget {
  const AuthScaffold({
    super.key,
    required this.child,
    this.topBar,
    this.verticalPadding = 24,
  });

  final Widget child;

  /// Optional leading content in the compact top row (Sign Up's "Back" link).
  final Widget? topBar;

  final double verticalPadding;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: DecoratedBox(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [AppColors.emerald50, AppColors.white],
          ),
        ),
        child: SafeArea(
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 4, 16, 0),
                child: Row(
                  children: [
                    Expanded(child: topBar ?? const SizedBox.shrink()),
                    const LanguageToggle(),
                  ],
                ),
              ),
              Expanded(
                child: LayoutBuilder(
                  builder: (context, constraints) {
                    return SingleChildScrollView(
                      child: ConstrainedBox(
                        constraints:
                            BoxConstraints(minHeight: constraints.maxHeight),
                        child: Column(
                          // Anchored near the top rather than vertically
                          // centred: centring a short form (Login, Forgot
                          // Password) in a tall phone screen leaves large,
                          // equal gaps above AND below it — exactly the
                          // "excessive empty space" a polished auth screen
                          // should avoid. Starting from the top instead
                          // reads as a deliberately composed screen, with
                          // any leftover room settling naturally at the
                          // bottom.
                          mainAxisAlignment: MainAxisAlignment.start,
                          children: [
                            Padding(
                              padding: EdgeInsets.symmetric(
                                horizontal: 24,
                                vertical: verticalPadding,
                              ),
                              child: ConstrainedBox(
                                constraints:
                                    const BoxConstraints(maxWidth: 384),
                                child: child,
                              ),
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
