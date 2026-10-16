import 'package:flutter/material.dart';

import '../../shared/widgets/lucide_icons.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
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
    title: context.tRead('aboutTitle'),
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
        Center(
          child: Text(
            context.tRead('versionLabel', {'v': '1.0.0'}),
            style: const TextStyle(color: AppColors.neutral600),
          ),
        ),
        const SizedBox(height: 20),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: AppColors.neutral50,
            borderRadius: BorderRadius.circular(12),
          ),
          child: Text(
            context.tRead('aboutDescription'),
            textAlign: TextAlign.center,
            style: const TextStyle(color: AppColors.neutral700, fontSize: 13),
          ),
        ),
        const SizedBox(height: 20),
        Text(
          context.tRead('contactSupportTitle'),
          style: const TextStyle(
            fontWeight: FontWeight.w600,
            color: AppColors.neutral900,
          ),
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            const LucideIcon(Lucide.mail, size: 18, color: AppColors.emerald600),
            const SizedBox(width: 10),
            Text(
              context.tRead('contactSystemAdministrator'),
              style: const TextStyle(color: AppColors.neutral700, fontSize: 13),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            const LucideIcon(Lucide.phone, size: 18, color: AppColors.emerald600),
            const SizedBox(width: 10),
            Text(
              context.tRead('contactSystemAdministrator'),
              style: const TextStyle(color: AppColors.neutral700, fontSize: 13),
            ),
          ],
        ),
        const SizedBox(height: 20),
        const Divider(height: 1, color: AppColors.neutral200),
        const SizedBox(height: 16),
        Text(
          context.tRead('copyrightNotice'),
          textAlign: TextAlign.center,
          style: const TextStyle(color: AppColors.neutral500, fontSize: 12),
        ),
      ],
    ),
  );
}
