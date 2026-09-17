import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/app_logo.dart';

/// Figma Make `About` panel, scoped to Phase 1: uses the existing `AppLogo`
/// in place of the Figma prototype's unavailable raw logo asset, and a fixed
/// "1.0.0" version matching this app's real `pubspec.yaml` version — no new
/// dependency added just to read it dynamically, and no invented contact
/// details (none exist in the project yet).
Future<void> openAboutSheet(BuildContext context) {
  return showAppBottomSheet<void>(
    context,
    title: 'About',
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Center(child: AppLogo(size: 72, borderRadius: 18)),
        const SizedBox(height: 16),
        const Center(
          child: Text(
            'Sow2Track',
            style: TextStyle(
              fontSize: 20,
              fontWeight: FontWeight.bold,
              color: AppColors.neutral900,
            ),
          ),
        ),
        const Center(
          child: Text(
            'Version 1.0.0',
            style: TextStyle(color: AppColors.neutral600),
          ),
        ),
        const SizedBox(height: 20),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: AppColors.neutral50,
            borderRadius: BorderRadius.circular(12),
          ),
          child: const Text(
            'A comprehensive application for tracking and managing sow '
            'gestation, farrowing records, and farm tasks.',
            textAlign: TextAlign.center,
            style: TextStyle(color: AppColors.neutral700, fontSize: 13),
          ),
        ),
        const SizedBox(height: 20),
        const Text(
          'Contact Support',
          style: TextStyle(
            fontWeight: FontWeight.w600,
            color: AppColors.neutral900,
          ),
        ),
        const SizedBox(height: 10),
        const Row(
          children: [
            Icon(Icons.mail_outline, size: 18, color: AppColors.emerald600),
            SizedBox(width: 10),
            Text(
              'Contact your system administrator',
              style: TextStyle(color: AppColors.neutral700, fontSize: 13),
            ),
          ],
        ),
        const SizedBox(height: 8),
        const Row(
          children: [
            Icon(Icons.phone_outlined, size: 18, color: AppColors.emerald600),
            SizedBox(width: 10),
            Text(
              'Contact your system administrator',
              style: TextStyle(color: AppColors.neutral700, fontSize: 13),
            ),
          ],
        ),
        const SizedBox(height: 20),
        const Divider(height: 1, color: AppColors.neutral200),
        const SizedBox(height: 16),
        const Text(
          '© 2026 Sow2Track. All rights reserved.',
          textAlign: TextAlign.center,
          style: TextStyle(color: AppColors.neutral500, fontSize: 12),
        ),
      ],
    ),
  );
}
