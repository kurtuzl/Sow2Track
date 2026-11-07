import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../auth/login_help.dart';
import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/rise_in.dart';
import '../../tour/guided_tour.dart';
import '../user_guide/user_guide_screen.dart';

/// A row's place in the opening animation (rows rise one after another).
Duration _rise(int step) => Duration(milliseconds: 120 + step * 40);

/// Settings → Help & Support: the User Guide first, then how to reach the
/// Sow2Track team (email, phone — tap to open), and what to do if you can't
/// log in. Same as Web's HelpSupportModal.
/// [tourCaretaker]: whose guided tour "Take the tour" opens (Owner: false,
/// Caretaker: true); null hides it.
Future<void> openHelpSupportSheet(BuildContext context, {bool? tourCaretaker}) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('helpSupportTitle'),
    child: Builder(
      builder: (sheetContext) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          RiseIn(
            delay: _rise(0),
            child: Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AppColors.emerald50,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Text(
                sheetContext.tRead('helpIntro'),
                style: const TextStyle(color: AppColors.emerald700, fontSize: 14, height: 1.4),
              ),
            ),
          ),
          const SizedBox(height: 12),
          // The guided tour again, above the User Guide.
          if (tourCaretaker != null) ...[
            RiseIn(
              delay: _rise(1),
              child: _LinkRow(
                key: const Key('helpTakeTour'),
                icon: Lucide.circlePlay,
                iconBg: AppColors.emerald50,
                iconColor: AppColors.emerald600,
                label: sheetContext.tRead('tourRowLabel'),
                detail: sheetContext.tRead('tourRowDesc'),
                chevron: true,
                onTap: () {
                  final navigator = Navigator.of(sheetContext);
                  navigator.pop();
                  navigator.push(guidedTourRoute(caretaker: tourCaretaker));
                },
              ),
            ),
            const SizedBox(height: 12),
          ],
          RiseIn(
            delay: _rise(1),
            child: _LinkRow(
              key: const Key('helpUserGuide'),
              icon: Lucide.bookOpen,
              iconBg: AppColors.amber50,
              iconColor: AppColors.amber600,
              label: sheetContext.tRead('userGuideLabel'),
              detail: sheetContext.tRead('userGuideDesc'),
              chevron: true,
              onTap: () {
                final navigator = Navigator.of(sheetContext);
                navigator.pop();
                navigator.push(MaterialPageRoute<void>(builder: (_) => const UserGuideScreen()));
              },
            ),
          ),
          const SizedBox(height: 16),
          RiseIn(delay: _rise(2), child: _SectionLabel(sheetContext.tRead('helpContactUs'))),
          const SizedBox(height: 8),
          RiseIn(
            delay: _rise(3),
            child: _LinkRow(
              key: const Key('helpEmail'),
              icon: Lucide.mail,
              iconBg: AppColors.blue50,
              iconColor: AppColors.blue600,
              label: sheetContext.tRead('emailSupportLabel'),
              detail: supportEmail,
              detailColor: AppColors.emerald700,
              onTap: () => launchUrl(Uri(scheme: 'mailto', path: supportEmail)),
            ),
          ),
          const SizedBox(height: 12),
          RiseIn(
            delay: _rise(5),
            child: Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.neutral50,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Padding(
                    padding: EdgeInsets.only(top: 2),
                    child: LucideIcon(Lucide.lock, size: 16, color: AppColors.neutral500),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text.rich(
                          TextSpan(children: [
                            TextSpan(
                              text: '${sheetContext.tRead('helpCantLoginTitle')} ',
                              style: const TextStyle(fontWeight: FontWeight.w600),
                            ),
                            TextSpan(
                              text: sheetContext.tRead(
                                'helpCantLoginPhone',
                                {'forgot': sheetContext.tRead('authForgotPassword')},
                              ),
                            ),
                          ]),
                          style: const TextStyle(fontSize: 13, height: 1.45, color: AppColors.neutral700),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          sheetContext.tRead('helpCantLoginOwner'),
                          style: const TextStyle(fontSize: 13, height: 1.45, color: AppColors.neutral700),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          sheetContext.tRead('helpCantLoginCaretaker'),
                          style: const TextStyle(fontSize: 13, height: 1.45, color: AppColors.neutral700),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),
          RiseIn(
            delay: _rise(6),
            child: Text(
              sheetContext.tRead('supportHoursFooter'),
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
          ),
        ],
      ),
    ),
  );
}

class _SectionLabel extends StatelessWidget {
  const _SectionLabel(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Text(
        text,
        style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.neutral900),
      );
}

/// A tappable row: icon, label and detail (opens the guide, email or dialer).
class _LinkRow extends StatelessWidget {
  const _LinkRow({
    super.key,
    required this.icon,
    required this.iconBg,
    required this.iconColor,
    required this.label,
    required this.detail,
    required this.onTap,
    this.detailColor = AppColors.neutral600,
    this.chevron = false,
  });

  final LucideGlyph icon;
  final Color iconBg;
  final Color iconColor;
  final String label;
  final String detail;
  final Color detailColor;
  final bool chevron;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.white,
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Ink(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: AppColors.neutral200),
          ),
          child: Row(
            children: [
              Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(color: iconBg, shape: BoxShape.circle),
                alignment: Alignment.center,
                child: LucideIcon(icon, size: 20, color: iconColor),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      label,
                      style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.neutral900),
                    ),
                    Text(
                      detail,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 13, color: detailColor),
                    ),
                  ],
                ),
              ),
              if (chevron) const LucideIcon(Lucide.chevronRight, size: 18, color: AppColors.neutral400),
            ],
          ),
        ),
      ),
    );
  }
}
