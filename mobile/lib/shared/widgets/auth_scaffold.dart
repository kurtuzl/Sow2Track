import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import 'language_toggle.dart';

/// Shared shell for the auth screens: the Figma's emerald-50 -> white vertical
/// gradient, a scrollable body, and content centred in a `max-w-sm` (384px)
/// column.
class AuthScaffold extends StatelessWidget {
  const AuthScaffold({
    super.key,
    required this.child,
    this.topBar,
    this.verticalPadding = 48,
  });

  final Widget child;

  /// Optional full-width row above the centred content (Sign Up's "Back" link).
  final Widget? topBar;

  /// `py-12` (48) for Login / Reset, `py-8` (32) for Sign Up.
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
              ?topBar,
              Expanded(
                child: LayoutBuilder(
                  builder: (context, constraints) {
                    return SingleChildScrollView(
                      child: ConstrainedBox(
                        constraints:
                            BoxConstraints(minHeight: constraints.maxHeight),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Padding(
                              padding: EdgeInsets.symmetric(
                                horizontal: 24,
                                vertical: verticalPadding,
                              ),
                              child: ConstrainedBox(
                                constraints:
                                    const BoxConstraints(maxWidth: 384),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.stretch,
                                  children: [
                                    const LanguageToggle(),
                                    const SizedBox(height: 16),
                                    child,
                                  ],
                                ),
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
