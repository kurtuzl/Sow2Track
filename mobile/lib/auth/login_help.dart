import 'package:flutter/material.dart';
import '../shared/widgets/scroll_hint.dart';
import 'package:flutter/services.dart';

import '../core/app_colors.dart';
import '../core/motion.dart';
import '../i18n/t.dart';
import '../shared/widgets/auth_scaffold.dart';
import '../shared/widgets/lucide_icons.dart';
import '../shared/widgets/phone_scale.dart';
import 'help_request_form.dart';

/// Where people reach the Sow2Track team when they can't get back in on
/// their own. The team answers from this inbox and fixes accounts on the
/// Web Admin page. Same as Web's `lib/support.ts`.
const supportEmail = 'sow2track.capstone@outlook.ph';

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

/// "Can't get in? Get help" — under the Reset screens; opens the help sheet.
class LoginHelpLink extends StatelessWidget {
  const LoginHelpLink({super.key});

  @override
  Widget build(BuildContext context) => Center(
    child: AuthBottomLink(
      key: const Key('loginHelp'),
      icon: Lucide.lifeBuoy,
      label: context.t('loginHelpLink'),
      onTap: () => showLoginHelpSheet(context),
    ),
  );
}

/// The help sheet: what happened → what a caretaker or the owner does, the
/// team's email (with Copy), "Request help from the team", and the account
/// rules. Same as Web's.
Future<void> showLoginHelpSheet(BuildContext context) {
  return showModalBottomSheet<void>(
    context: context,
    sheetAnimationStyle: sheetAnimation,
    isScrollControlled: true,
    backgroundColor: AppColors.white,
    barrierColor: Colors.black.withValues(alpha: 0.4),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (sheetContext) => ConstrainedBox(
      constraints: BoxConstraints(
        maxHeight: MediaQuery.of(sheetContext).size.height * 0.9,
      ),
      // Same size as the mockup's sheet, like the login screens.
      child: const PhoneScale(child: _LoginHelpSheet()),
    ),
  );
}

class _LoginHelpSheet extends StatefulWidget {
  const _LoginHelpSheet();

  @override
  State<_LoginHelpSheet> createState() => _LoginHelpSheetState();
}

class _LoginHelpSheetState extends State<_LoginHelpSheet> {
  // The help, or the "Request help from the team" form.
  bool _asking = false;

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      top: false,
      child: HintedScrollView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: Container(
                width: 36,
                height: 4,
                decoration: BoxDecoration(
                  color: AppColors.neutral200,
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Container(
                  width: 40,
                  height: 40,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: AppColors.emerald50,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: _asking
                      ? InkWell(
                          key: const Key('helpReqBack'),
                          onTap: () => setState(() => _asking = false),
                          child: const LucideIcon(
                            Lucide.arrowLeft,
                            size: 20,
                            color: AppColors.neutral600,
                          ),
                        )
                      : const LucideIcon(
                          Lucide.lifeBuoy,
                          size: 20,
                          color: AppColors.emerald600,
                        ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        context.t(_asking ? 'helpReqTitle' : 'loginHelpTitle'),
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w700,
                          color: AppColors.neutral900,
                        ),
                      ),
                      if (!_asking)
                        Text(
                          context.t('loginHelpSub'),
                          style: const TextStyle(
                            fontSize: 11,
                            color: AppColors.neutral500,
                          ),
                        ),
                    ],
                  ),
                ),
                Material(
                  color: AppColors.neutral100,
                  borderRadius: BorderRadius.circular(10),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(10),
                    onTap: () => Navigator.of(context).maybePop(),
                    child: const SizedBox(
                      width: 34,
                      height: 34,
                      child: Center(
                        child: LucideIcon(
                          Lucide.x,
                          size: 17,
                          color: AppColors.neutral600,
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            if (_asking)
              HelpRequestForm(onBack: () => setState(() => _asking = false))
            else ...[
              Container(
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: AppColors.neutral100),
                ),
                child: Column(
                  children: [
                    _Situation(
                      icon: Lucide.mail,
                      title: context.t('loginHelpNoEmailTitle'),
                      children: [_HelpText(context.t('loginHelpNoEmail'))],
                    ),
                    const Divider(height: 1, color: AppColors.neutral100),
                    _Situation(
                      icon: Lucide.circleQuestionMark,
                      title: context.t('loginHelpForgotEmailTitle'),
                      children: [
                        _ForRole(
                          owner: false,
                          text: context.t('loginHelpForgotEmailCaretaker'),
                        ),
                        _ForRole(
                          owner: true,
                          text: context.t('loginHelpForgotEmailOwner'),
                        ),
                      ],
                    ),
                    const Divider(height: 1, color: AppColors.neutral100),
                    _Situation(
                      icon: Lucide.lock,
                      title: context.t('loginHelpLostEmailTitle'),
                      children: [
                        _ForRole(
                          owner: false,
                          text: context.t('loginHelpLostEmailCaretaker'),
                        ),
                        _ForRole(
                          owner: true,
                          text: context.t('loginHelpLostEmailOwner'),
                        ),
                        Padding(
                          padding: const EdgeInsets.only(left: 74, top: 10),
                          child: ElevatedButton.icon(
                            key: const Key('loginHelpRequest'),
                            onPressed: () => setState(() => _asking = true),
                            style: ElevatedButton.styleFrom(
                              minimumSize: const Size(0, 36),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 14,
                              ),
                              textStyle: const TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            icon: const LucideIcon(Lucide.mail, size: 15),
                            label: Text(context.t('helpReqButton')),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),
              Padding(
                padding: const EdgeInsets.only(left: 2, bottom: 6),
                child: Text(
                  context.t('loginHelpTeam').toUpperCase(),
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.6,
                    color: AppColors.neutral500,
                  ),
                ),
              ),
              const _ContactChip(
                key: Key('copySupportEmail'),
                icon: Lucide.mail,
                value: supportEmail,
              ),
              const SizedBox(height: 14),
              Wrap(
                alignment: WrapAlignment.center,
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 5,
                children: [
                  const LucideIcon(
                    Lucide.shieldCheck,
                    size: 14,
                    color: AppColors.emerald600,
                  ),
                  Text(
                    context.t('loginHelpNeverPassword'),
                    // Centred like the mockup, even when it wraps (TL).
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 11,
                      color: AppColors.neutral500,
                    ),
                  ),
                  const AccountRulesLink(),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// One thing that went wrong, and what to do about it.
class _Situation extends StatelessWidget {
  const _Situation({
    required this.icon,
    required this.title,
    required this.children,
  });

  final LucideGlyph icon;
  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(14, 13, 14, 13),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 32,
          height: 32,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: AppColors.emerald50,
            borderRadius: BorderRadius.circular(9),
          ),
          child: LucideIcon(icon, size: 15, color: AppColors.emerald600),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: AppColors.neutral900,
                ),
              ),
              ...children,
            ],
          ),
        ),
      ],
    ),
  );
}

class _HelpText extends StatelessWidget {
  const _HelpText(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 3),
    child: Text(
      text,
      style: const TextStyle(
        fontSize: 12,
        height: 1.5,
        color: AppColors.neutral600,
      ),
    ),
  );
}

/// "CARETAKER  Ask your farm owner…" — the role in a column, then what to do.
class _ForRole extends StatelessWidget {
  const _ForRole({required this.owner, required this.text});

  final bool owner;
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 6),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SizedBox(
          width: 74,
          child: Padding(
            padding: const EdgeInsets.only(top: 2),
            child: Text(
              context
                  .t(owner ? 'roleOwnerWord' : 'roleCaretakerWord')
                  .toUpperCase(),
              style: TextStyle(
                fontSize: 10.5,
                fontWeight: FontWeight.w700,
                letterSpacing: 0.5,
                color: owner ? AppColors.emerald700 : const Color(0xFF1D4ED8),
              ),
            ),
          ),
        ),
        Expanded(
          child: Text(
            text,
            style: const TextStyle(
              fontSize: 12,
              height: 1.5,
              color: AppColors.neutral600,
            ),
          ),
        ),
      ],
    ),
  );
}

/// The team's email with a Copy button.
class _ContactChip extends StatefulWidget {
  const _ContactChip({super.key, required this.icon, required this.value});

  final LucideGlyph icon;
  final String value;

  @override
  State<_ContactChip> createState() => _ContactChipState();
}

class _ContactChipState extends State<_ContactChip> {
  bool _copied = false;

  Future<void> _copy() async {
    await Clipboard.setData(ClipboardData(text: widget.value));
    if (!mounted) return;
    setState(() => _copied = true);
    await Future<void>.delayed(const Duration(milliseconds: 1600));
    if (mounted) setState(() => _copied = false);
  }

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.fromLTRB(12, 6, 6, 6),
    decoration: BoxDecoration(
      color: AppColors.emerald50,
      borderRadius: BorderRadius.circular(12),
    ),
    child: Row(
      children: [
        LucideIcon(widget.icon, size: 15, color: AppColors.emerald700),
        const SizedBox(width: 8),
        Expanded(
          child: Text(
            widget.value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w600,
              color: AppColors.emerald800,
            ),
          ),
        ),
        Material(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(8),
          elevation: 0.5,
          child: InkWell(
            borderRadius: BorderRadius.circular(8),
            onTap: _copy,
            child: Padding(
              // The mockup's small Copy button (TL "Kopyahin" is wider).
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
              child: Text(
                context.t(_copied ? 'loginHelpCopied' : 'loginHelpCopy'),
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  color: AppColors.emerald700,
                ),
              ),
            ),
          ),
        ),
      ],
    ),
  );
}

/// "Account rules" — opens the rules screen.
class AccountRulesLink extends StatelessWidget {
  const AccountRulesLink({super.key});

  @override
  Widget build(BuildContext context) {
    return TextButton(
      key: const Key('accountRulesLink'),
      onPressed: () => Navigator.of(
        context,
      ).push(AuthSlideRoute<void>(builder: (_) => const AccountRulesScreen())),
      style: TextButton.styleFrom(
        padding: const EdgeInsets.symmetric(horizontal: 2),
        minimumSize: const Size(0, 32),
        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
      ),
      child: Text(
        context.t('accountRulesLink'),
        style: const TextStyle(
          fontSize: 12.5,
          fontWeight: FontWeight.w600,
          color: AppColors.emerald700,
        ),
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
    'accountRule7',
    'accountRule8',
  ];

  @override
  Widget build(BuildContext context) {
    return AuthScaffold(
      title: context.t('accountRulesTitle'),
      subtitle: context.t('accountRulesSub'),
      icon: Lucide.shieldCheck,
      backLabel: context.t('back'),
      onBack: () => Navigator.of(context).maybePop(),
      bottom: const SizedBox.shrink(),
      child: Column(
        children: [
          for (var i = 0; i < _rules.length; i++)
            Padding(
              padding: EdgeInsets.only(bottom: i == _rules.length - 1 ? 0 : 12),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 22,
                    height: 22,
                    margin: const EdgeInsets.only(top: 1),
                    decoration: const BoxDecoration(
                      color: AppColors.emerald600,
                      shape: BoxShape.circle,
                    ),
                    alignment: Alignment.center,
                    child: Text(
                      '${i + 1}',
                      style: const TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w700,
                        color: AppColors.white,
                      ),
                    ),
                  ),
                  const SizedBox(width: 11),
                  Expanded(
                    child: Text(
                      context.t(_rules[i]),
                      style: const TextStyle(
                        fontSize: 12,
                        height: 1.5,
                        color: AppColors.neutral700,
                      ),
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
