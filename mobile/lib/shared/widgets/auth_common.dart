import 'package:flutter/material.dart';

import '../../core/app_colors.dart';

/// "New to Sow2Track? Create an account" — a centred line under the button.
class AuthInlineLink extends StatelessWidget {
  const AuthInlineLink({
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
          style: const TextStyle(fontSize: 12.5, color: AppColors.neutral500),
        ),
        InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(6),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 0, horizontal: 4),
            child: Text(
              action,
              style: const TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w600,
                color: AppColors.emerald700,
              ),
            ),
          ),
        ),
      ],
    );
  }
}
