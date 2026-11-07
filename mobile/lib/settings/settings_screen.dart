import 'package:flutter/material.dart';

import '../shared/widgets/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../farms/farm_management_sheet.dart';
import '../i18n/t.dart';
import '../shared/widgets/app_scaffold.dart';
import '../state/auth_controller.dart';
import 'sheets/delete_account_flow.dart';
import 'sheets/about_sheet.dart';
import 'sheets/account_settings_sheet.dart';
import 'sheets/change_password_sheet.dart';
import 'sheets/help_support_sheet.dart';
import 'sheets/language_settings_sheet.dart';
import 'sheets/notification_settings_sheet.dart';
import '../shared/widgets/farm_icon.dart';
import '../shared/widgets/session_transitions.dart';
import '../tour/guided_tour.dart';

/// Figma Make `pages/Settings.tsx`, Phase 1+2 (Owner-only): Account,
/// Preferences, Farms, Support, Session. Reachable only via the drawer's
/// Settings row, which is enabled for Owner only (see `app_scaffold.dart`).
/// Preferences save real values (Firestore-backed) but neither translate the
/// app nor trigger real notification delivery yet — see
/// `language_settings_sheet.dart`/`notification_settings_sheet.dart`. The
/// notification center and the Caretaker-only Farm Membership section are
/// later phases.
class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  @override
  void initState() {
    super.initState();
    // A name (or verified email) changed on another device/platform is only
    // visible here once refreshed — no polling, just on screen open.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<AuthController>().refreshProfile();
    });
  }

  Future<void> _logout(BuildContext context) =>
      logOutWithGoodbye(context);

  @override
  Widget build(BuildContext context) {
    return AppScaffold(
      currentRoute: '/settings',
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Text(
            context.t('navSettings'),
            style: const TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.bold,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 20),

          _SectionLabel(context.t('accountSectionTitle')),
          _SettingsCard(
            rows: [
              _SettingsRowSpec(
                icon: Lucide.user,
                label: context.t('accountSettingsRowLabel'),
                description: context.t('accountSettingsRowDesc'),
                onTap: () => openAccountSettingsSheet(context),
              ),
              _SettingsRowSpec(
                icon: Lucide.lock,
                label: context.t('changePassword'),
                description: context.t('changePasswordRowDesc'),
                onTap: () => openChangePasswordSheet(context),
              ),
            ],
          ),
          const SizedBox(height: 24),

          _SectionLabel(context.t('preferencesSectionTitle')),
          _SettingsCard(
            rows: [
              _SettingsRowSpec(
                icon: Lucide.languages,
                label: context.t('languageSettings'),
                description: context.t('languageSettingsRowDesc'),
                onTap: () => openLanguageSettingsSheet(context),
              ),
              _SettingsRowSpec(
                icon: Lucide.bell,
                label: context.t('notificationSettingsRowLabel'),
                description: context.t('notificationSettingsRowDesc'),
                onTap: () => openNotificationSettingsSheet(context),
              ),
            ],
          ),
          const SizedBox(height: 24),

          _SectionLabel(context.t('farmsSectionTitle')),
          _SettingsCard(
            rows: [
              _SettingsRowSpec(
                icon: farmGlyph,
                label: context.t('farmManagementTitle'),
                description: context.t('farmManagementRowDesc'),
                onTap: () => openFarmManagementSheet(context),
              ),
            ],
          ),
          const SizedBox(height: 24),

          _SectionLabel(context.t('supportSectionTitle')),
          _SettingsCard(
            rows: [
              // The guided tour again (it shows by itself only once).
              _SettingsRowSpec(
                icon: Lucide.circlePlay,
                label: context.t('tourRowLabel'),
                description: context.t('tourRowDesc'),
                onTap: () => openGuidedTour(context, caretaker: false),
              ),
              _SettingsRowSpec(
                icon: Lucide.circleQuestionMark,
                label: context.t('helpSupportRowLabel'),
                description: context.t('helpSupportRowDesc'),
                onTap: () => openHelpSupportSheet(context, tourCaretaker: false),
              ),
              _SettingsRowSpec(
                icon: Lucide.info,
                label: context.t('aboutRowLabel'),
                description: context.t('aboutRowDesc'),
                onTap: () => openAboutSheet(context),
              ),
            ],
          ),
          const SizedBox(height: 24),

          _SectionLabel(context.t('sessionSectionTitle')),
          _SettingsCard(
            rows: [
              _SettingsRowSpec(
                icon: Lucide.logOut,
                label: context.t('logOut'),
                description: context.t('signOutOfAccount'),
                chevron: false,
                onTap: () => _logout(context),
              ),
            ],
          ),
          const SizedBox(height: 24),

          _SectionLabel(context.t('dangerZoneTitle'), danger: true),
          _SettingsCard(
            danger: true,
            rows: [
              _SettingsRowSpec(
                icon: Lucide.userX,
                label: context.t('daDeleteAccount'),
                description: context.t('daDeleteAccountDesc'),
                danger: true,
                onTap: () => openDeleteAccountFlow(context),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _SectionLabel extends StatelessWidget {
  const _SectionLabel(this.text, {this.danger = false});
  final String text;
  final bool danger;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Text(
          text.toUpperCase(),
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w700,
            letterSpacing: 0.4,
            color: danger ? AppColors.red600 : AppColors.neutral500,
          ),
        ),
      );
}

class _SettingsRowSpec {
  const _SettingsRowSpec({
    required this.icon,
    required this.label,
    required this.description,
    required this.onTap,
    this.danger = false,
    this.chevron = true,
  });

  final LucideGlyph icon;
  final String label;
  final String description;
  final VoidCallback onTap;
  final bool danger;

  /// The arrow on the right (off for rows that act right away).
  final bool chevron;
}

class _SettingsCard extends StatelessWidget {
  const _SettingsCard({required this.rows, this.danger = false});
  final List<_SettingsRowSpec> rows;
  final bool danger;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: danger ? AppColors.red200 : AppColors.neutral100,
        ),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: [
          for (var i = 0; i < rows.length; i++) ...[
            if (i > 0) const Divider(height: 1, color: AppColors.neutral100),
            _SettingsRow(spec: rows[i]),
          ],
        ],
      ),
    );
  }
}

class _SettingsRow extends StatelessWidget {
  const _SettingsRow({required this.spec});
  final _SettingsRowSpec spec;

  @override
  Widget build(BuildContext context) {
    final fg = spec.danger ? AppColors.red600 : AppColors.neutral900;
    final iconBg = spec.danger ? AppColors.red50 : AppColors.emerald50;
    final iconFg = spec.danger ? AppColors.red600 : AppColors.emerald600;

    return InkWell(
      onTap: spec.onTap,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          children: [
            Container(
              width: 40,
              height: 40,
              decoration: BoxDecoration(color: iconBg, shape: BoxShape.circle),
              alignment: Alignment.center,
              child: LucideIcon(spec.icon, size: 20, color: iconFg),
            ),
            const SizedBox(width: 16),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    spec.label,
                    style: TextStyle(fontWeight: FontWeight.w500, color: fg),
                  ),
                  Text(
                    spec.description,
                    style: TextStyle(
                      fontSize: 13,
                      color: spec.danger
                          ? AppColors.red500
                          : AppColors.neutral500,
                    ),
                  ),
                ],
              ),
            ),
            if (!spec.danger && spec.chevron)
              const LucideIcon(Lucide.chevronRight,
                  size: 20, color: AppColors.neutral400),
          ],
        ),
      ),
    );
  }
}
