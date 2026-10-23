import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../auth/login_help.dart';
import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/app_logo.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/rise_in.dart';

/// A part's place in the opening animation (parts rise one after another).
Duration _rise(int step) => Duration(milliseconds: 120 + step * 40);

/// Settings → About: the app, its version (this app's real `pubspec.yaml`
/// version), who uses what, how to reach the team, and who made it. Same
/// as Web's AboutModal.
Future<void> openAboutSheet(BuildContext context) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('aboutTitle'),
    child: Builder(
      builder: (sheetContext) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          RiseIn(delay: _rise(0), child: const Center(child: AppLogo(size: 72, borderRadius: 18))),
          const SizedBox(height: 14),
          RiseIn(
            delay: _rise(1),
            child: const Center(
              child: Text(
                'Sow2Track',
                style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: AppColors.neutral900),
              ),
            ),
          ),
          RiseIn(
            delay: _rise(2),
            child: Center(
              child: Text(
                sheetContext.tRead('versionLabel', {'v': '1.0.0'}),
                style: const TextStyle(fontSize: 13, color: AppColors.neutral600),
              ),
            ),
          ),
          const SizedBox(height: 16),
          RiseIn(
            delay: _rise(3),
            child: Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AppColors.neutral50,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Text(
                sheetContext.tRead('aboutDescription'),
                textAlign: TextAlign.center,
                style: const TextStyle(color: AppColors.neutral700, fontSize: 13, height: 1.5),
              ),
            ),
          ),
          const SizedBox(height: 12),
          RiseIn(
            delay: _rise(4),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: _RoleBox(
                    label: sheetContext.tRead('aboutOwnerLabel'),
                    value: sheetContext.tRead('aboutOwnerPlatforms'),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: _RoleBox(
                    label: sheetContext.tRead('aboutCaretakerLabel'),
                    value: sheetContext.tRead('aboutCaretakerPlatforms'),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          RiseIn(
            delay: _rise(5),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  sheetContext.tRead('contactSupportTitle'),
                  style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.neutral900),
                ),
                InkWell(
                  key: const Key('aboutEmail'),
                  onTap: () => launchUrl(Uri(scheme: 'mailto', path: supportEmail)),
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(minHeight: 44),
                    child: const Row(
                      children: [
                        LucideIcon(Lucide.mail, size: 18, color: AppColors.emerald600),
                        SizedBox(width: 10),
                        Flexible(
                          child: Text(supportEmail, style: TextStyle(color: AppColors.emerald700, fontSize: 13)),
                        ),
                      ],
                    ),
                  ),
                ),
                ConstrainedBox(
                  constraints: const BoxConstraints(minHeight: 44),
                  child: Row(
                    children: [
                      const LucideIcon(Lucide.users, size: 18, color: AppColors.emerald600),
                      const SizedBox(width: 10),
                      Flexible(
                        child: Text(
                          sheetContext.tRead('aboutMadeBy', {'name': madeBy}),
                          style: const TextStyle(color: AppColors.neutral700, fontSize: 13),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const Divider(height: 24, color: AppColors.neutral200),
          RiseIn(
            delay: _rise(6),
            child: Text(
              sheetContext.tRead('copyrightNotice'),
              textAlign: TextAlign.center,
              style: const TextStyle(color: AppColors.neutral500, fontSize: 12),
            ),
          ),
        ],
      ),
    ),
  );
}

class _RoleBox extends StatelessWidget {
  const _RoleBox({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.neutral200),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              label.toUpperCase(),
              style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, letterSpacing: 0.4, color: AppColors.neutral500),
            ),
            const SizedBox(height: 4),
            Text(value, style: const TextStyle(fontSize: 13, color: AppColors.neutral900)),
          ],
        ),
      );
}
