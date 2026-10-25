import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/theme.dart';
import 'lucide_icons.dart';

/// Inline auth error, styled with the prototype's red-50 / red-200 / red-700
/// convention (the auth mock has no explicit error state of its own).
class AuthErrorBanner extends StatelessWidget {
  const AuthErrorBanner({super.key, required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.red50,
        borderRadius: BorderRadius.circular(AppRadius.field),
        border: Border.all(color: AppColors.red200),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const LucideIcon(
            Lucide.circleAlert,
            size: 18,
            color: AppColors.red700,
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              message,
              style: const TextStyle(fontSize: 14, color: AppColors.red700),
            ),
          ),
        ],
      ),
    );
  }
}
