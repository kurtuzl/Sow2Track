import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/app_colors.dart';
import '../i18n/t.dart';
import '../shared/widgets/lucide_icons.dart';

/// Where people reach the Sow2Track team when they can't get back in on
/// their own. The team answers from this inbox and fixes accounts on the
/// Web Admin page. Same as Web's `lib/support.ts`.
const supportEmail = 'sow2track.capstone@outlook.ph';

/// The Sow2Track team's support line (Help & Support), and how to dial it.
const supportPhone = '(02) 8888-6236';
const supportPhoneTel = '+63288886236';

/// Who made Sow2Track (About).
const madeBy = 'APA Technologies';

/// A phone number as people type it ("0917 123 4567", "+63 917-123-4567"):
/// the same rule the server applies (userController.normalizePhone).
bool isPhoneNumber(String value) {
  final trimmed = value.trim();
  if (!RegExp(r'^\+?[\d\s()-]+$').hasMatch(trimmed)) return false;
  final digits = trimmed.replaceAll(RegExp(r'\D'), '').length;
  return digits >= 7 && digits <= 15;
}

/// "Still can't get in?" — who helps whom: the Owner helps their caretaker;
/// the Sow2Track team helps an Owner (after calling their saved phone).
class LoginHelpBox extends StatelessWidget {
  const LoginHelpBox({super.key});

  @override
  Widget build(BuildContext context) {
    const body = TextStyle(fontSize: 13, height: 1.4, color: AppColors.neutral700);
    return Container(
      key: const Key('loginHelp'),
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
      decoration: BoxDecoration(
        color: AppColors.neutral50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const LucideIcon(Lucide.lifeBuoy, size: 16, color: AppColors.emerald600),
              const SizedBox(width: 6),
              Text(
                context.t('loginHelpTitle'),
                style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.neutral900),
              ),
            ],
          ),
          const SizedBox(height: 8),
          _Bullet(child: Text(context.t('loginHelpCaretaker'), style: body)),
          const SizedBox(height: 6),
          _Bullet(child: Text(context.t('loginHelpOwner', {'email': supportEmail}), style: body)),
          const SizedBox(height: 8),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton.icon(
              key: const Key('copySupportEmail'),
              onPressed: () {
                Clipboard.setData(const ClipboardData(text: supportEmail));
                ScaffoldMessenger.maybeOf(context)?.showSnackBar(
                  SnackBar(content: Text(context.tRead('loginHelpEmailCopied'))),
                );
              },
              icon: const LucideIcon(Lucide.copy, size: 14, color: AppColors.emerald700),
              label: const Text(
                supportEmail,
                style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.emerald700),
              ),
              style: TextButton.styleFrom(
                padding: const EdgeInsets.symmetric(horizontal: 6),
                minimumSize: const Size(0, 32),
                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              ),
            ),
          ),
          const SizedBox(height: 4),
          Text(
            context.t('loginHelpLimit'),
            style: const TextStyle(fontSize: 12, height: 1.4, color: AppColors.neutral500),
          ),
          const SizedBox(height: 2),
          const AccountRulesLink(),
        ],
      ),
    );
  }
}

class _Bullet extends StatelessWidget {
  const _Bullet({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Padding(
          padding: EdgeInsets.only(top: 7, right: 8),
          child: CircleAvatar(radius: 2, backgroundColor: AppColors.neutral500),
        ),
        Expanded(child: child),
      ],
    );
  }
}

/// "Account rules" — opens the rules screen.
class AccountRulesLink extends StatelessWidget {
  const AccountRulesLink({super.key});

  @override
  Widget build(BuildContext context) {
    return TextButton(
      key: const Key('accountRulesLink'),
      onPressed: () => Navigator.of(context).push(
        MaterialPageRoute<void>(builder: (_) => const AccountRulesScreen()),
      ),
      style: TextButton.styleFrom(
        padding: EdgeInsets.zero,
        minimumSize: const Size(0, 32),
        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
        alignment: Alignment.centerLeft,
      ),
      child: Text(
        context.t('accountRulesLink'),
        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.emerald700),
      ),
    );
  }
}

/// The account rules every user agrees to, like other apps' terms: what the
/// team can help with, and what each person is responsible for. Same as
/// Web's AccountRulesPage.
class AccountRulesScreen extends StatelessWidget {
  const AccountRulesScreen({super.key});

  static const _rules = [
    'accountRule1',
    'accountRule2',
    'accountRule3',
    'accountRule4',
    'accountRule5',
    'accountRule6',
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(context.t('accountRulesTitle'))),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
          children: [
            Center(
              child: Container(
                width: 60,
                height: 60,
                decoration: BoxDecoration(
                  color: AppColors.emerald50,
                  borderRadius: BorderRadius.circular(16),
                ),
                child: const Center(
                  child: LucideIcon(Lucide.shieldCheck, size: 28, color: AppColors.emerald600),
                ),
              ),
            ),
            const SizedBox(height: 12),
            Text(
              context.t('accountRulesIntro'),
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 14, height: 1.4, color: AppColors.neutral600),
            ),
            const SizedBox(height: 18),
            for (var i = 0; i < _rules.length; i++)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      width: 24,
                      height: 24,
                      decoration: const BoxDecoration(color: AppColors.emerald50, shape: BoxShape.circle),
                      alignment: Alignment.center,
                      child: Text(
                        '${i + 1}',
                        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.emerald700),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.only(top: 2),
                        child: Text(
                          context.t(_rules[i]),
                          style: const TextStyle(fontSize: 14, height: 1.4, color: AppColors.neutral700),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}
