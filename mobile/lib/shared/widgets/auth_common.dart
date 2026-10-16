import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import 'app_logo.dart';
import 'lucide_icons.dart';

/// Logo/icon + title + subtitle block shared by every auth screen (Login,
/// Sign Up, Forgot/Reset Password) — the single header pattern that makes
/// all three read as one consistent system rather than three separately
/// designed screens. [leading] defaults to the brand logo (Login/Sign Up);
/// Forgot/Reset Password pass their own icon badge through the same slot
/// instead of building a bespoke header layout.
class AuthHeader extends StatelessWidget {
  const AuthHeader({
    super.key,
    required this.title,
    required this.subtitle,
    this.leading = const AppLogo(size: 76),
  });

  final String title;
  final String subtitle;
  final Widget leading;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        leading,
        const SizedBox(height: 14),
        Text(
          title,
          textAlign: TextAlign.center,
          style: const TextStyle(
            fontSize: 22,
            fontWeight: FontWeight.w700,
            color: AppColors.neutral900,
            letterSpacing: -0.3,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          subtitle,
          textAlign: TextAlign.center,
          style: const TextStyle(
            fontSize: 14,
            color: AppColors.neutral500,
            height: 1.4,
          ),
        ),
      ],
    );
  }
}

/// "Don't have an account? Sign Up" style footer.
class AuthFooterLink extends StatelessWidget {
  const AuthFooterLink({
    super.key,
    required this.prompt,
    required this.action,
    required this.onTap,
  });

  final String prompt;
  final String action;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        const Divider(height: 1, color: AppColors.neutral200),
        const SizedBox(height: 20),
        Wrap(
          alignment: WrapAlignment.center,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(
              prompt,
              style: const TextStyle(fontSize: 14, color: AppColors.neutral600),
            ),
            GestureDetector(
              onTap: onTap,
              child: Text(
                action,
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: AppColors.emerald600,
                ),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

/// "< Back" row used on the Sign Up screen, sitting in [AuthScaffold]'s
/// compact top row alongside the language toggle (no longer its own
/// full-width banded row — that used to cost an extra row of vertical
/// space before the header even started).
class AuthBackBar extends StatelessWidget {
  const AuthBackBar({super.key, required this.onTap});

  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: Alignment.centerLeft,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(8),
        child: const Padding(
          padding: EdgeInsets.symmetric(horizontal: 4, vertical: 6),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              LucideIcon(Lucide.arrowLeft, size: 20, color: AppColors.neutral600),
              SizedBox(width: 6),
              Text(
                'Back',
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w500,
                  color: AppColors.neutral600,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Centered "< Back to Sign In" link used on the Reset Password screens.
class BackToSignInLink extends StatelessWidget {
  const BackToSignInLink({super.key, required this.onTap});

  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(8),
        child: const Padding(
          padding: EdgeInsets.all(4),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              LucideIcon(Lucide.arrowLeft, size: 16, color: AppColors.neutral600),
              SizedBox(width: 8),
              Text(
                'Back to Sign In',
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w500,
                  color: AppColors.neutral600,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
