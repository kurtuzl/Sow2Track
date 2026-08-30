import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import 'app_logo.dart';

/// Logo + title + subtitle block shared by Login and Sign Up.
/// (Figma: 96px `rounded-2xl` logo, `text-2xl` bold title, `text-neutral-600`
/// subtitle.)
class AuthHeader extends StatelessWidget {
  const AuthHeader({super.key, required this.title, required this.subtitle});

  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        const AppLogo(size: 96),
        const SizedBox(height: 16),
        Text(
          title,
          textAlign: TextAlign.center,
          style: const TextStyle(
            fontSize: 24,
            fontWeight: FontWeight.w700,
            color: AppColors.neutral900,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          subtitle,
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 16, color: AppColors.neutral600),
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
    return Wrap(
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
              fontWeight: FontWeight.w500,
              color: AppColors.emerald600,
            ),
          ),
        ),
      ],
    );
  }
}

/// Top-left "< Back" row used on the Sign Up screen (`px-4 pt-4` in Figma).
class AuthBackBar extends StatelessWidget {
  const AuthBackBar({super.key, required this.onTap});

  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: Alignment.centerLeft,
      child: Padding(
        padding: const EdgeInsets.only(left: 12, top: 12),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(8),
          child: const Padding(
            padding: EdgeInsets.all(4),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.arrow_back, size: 20, color: AppColors.neutral600),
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
      ),
    );
  }
}

/// The Figma's blue "Demo Mode" hint box (`bg-blue-50 border-blue-200`,
/// `rounded-xl p-3`, `text-xs`).
///
/// NOTE: the prototype text ("no credentials needed" / "fields are optional")
/// describes the mock's demo behaviour and is not accurate for the real
/// Firebase auth wired here — kept verbatim only for Figma fidelity.
class DemoModeHint extends StatelessWidget {
  const DemoModeHint({super.key, required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.blue50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.blue200),
      ),
      child: Text.rich(
        TextSpan(
          style: const TextStyle(fontSize: 12, color: AppColors.blue800),
          children: [
            const TextSpan(
              text: 'Demo Mode: ',
              style: TextStyle(fontWeight: FontWeight.w700),
            ),
            TextSpan(text: text),
          ],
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
              Icon(Icons.arrow_back, size: 16, color: AppColors.neutral600),
              SizedBox(width: 8),
              Text(
                'Back to Sign In',
                style: TextStyle(fontSize: 14, color: AppColors.neutral600),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
