import 'package:flutter/material.dart';

import '../../shared/widgets/lucide_icons.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/app_bottom_sheet.dart';

/// Figma Make `HelpSupportModal`, restored to match its sectioned layout —
/// Contact Methods, Resources, support hours — without inventing the
/// prototype's placeholder email/phone: those rows point to "Contact your
/// system administrator" instead, and the Resources row is informational
/// only (no real User Guide destination exists in the project, so it isn't
/// a tappable action).
Future<void> openHelpSupportSheet(BuildContext context) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('helpSupportTitle'),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: AppColors.emerald50,
            borderRadius: BorderRadius.circular(12),
          ),
          child: Text(
            context.tRead('helpIntro'),
            style: const TextStyle(color: AppColors.emerald700, fontSize: 14),
          ),
        ),
        const SizedBox(height: 20),
        _SectionLabel(context.tRead('contactMethodsTitle')),
        const SizedBox(height: 10),
        _InfoRow(
          icon: Lucide.mail,
          iconBg: AppColors.blue50,
          iconColor: AppColors.blue600,
          label: context.tRead('emailSupportLabel'),
          description: context.tRead('contactSystemAdministrator'),
        ),
        const SizedBox(height: 10),
        _InfoRow(
          icon: Lucide.phone,
          iconBg: AppColors.emerald50,
          iconColor: AppColors.emerald600,
          label: context.tRead('phoneSupportLabel'),
          description: context.tRead('contactSystemAdministrator'),
        ),
        const SizedBox(height: 20),
        _SectionLabel(context.tRead('resourcesTitle')),
        const SizedBox(height: 10),
        _InfoRow(
          icon: Lucide.book,
          iconBg: AppColors.amber50,
          iconColor: AppColors.amber600,
          label: context.tRead('userGuideLabel'),
          description: context.tRead('documentationNotAvailable'),
        ),
        const SizedBox(height: 20),
        const Divider(height: 1, color: AppColors.neutral200),
        const SizedBox(height: 16),
        Text(
          context.tRead('supportHoursFooter'),
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
        ),
      ],
    ),
  );
}

class _SectionLabel extends StatelessWidget {
  const _SectionLabel(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Text(
        text,
        style: const TextStyle(
          fontWeight: FontWeight.w600,
          color: AppColors.neutral900,
        ),
      );
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({
    required this.icon,
    required this.iconBg,
    required this.iconColor,
    required this.label,
    required this.description,
  });

  final LucideGlyph icon;
  final Color iconBg;
  final Color iconColor;
  final String label;
  final String description;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral200),
      ),
      child: Row(
        children: [
          Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(color: iconBg, shape: BoxShape.circle),
            alignment: Alignment.center,
            child: LucideIcon(icon, size: 24, color: iconColor),
          ),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: const TextStyle(
                    fontWeight: FontWeight.w500,
                    color: AppColors.neutral900,
                  ),
                ),
                Text(
                  description,
                  style: const TextStyle(
                    fontSize: 13,
                    color: AppColors.neutral600,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
