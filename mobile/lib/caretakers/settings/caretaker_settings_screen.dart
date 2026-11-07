import 'package:flutter/material.dart';

import '../../shared/widgets/lucide_icons.dart';

import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../settings/sheets/about_sheet.dart';
import '../../settings/sheets/delete_account_flow.dart';
import '../../settings/sheets/account_settings_sheet.dart';
import '../../settings/sheets/change_password_sheet.dart';
import '../../settings/sheets/help_support_sheet.dart';
import '../../settings/sheets/language_settings_sheet.dart';
import '../../tour/guided_tour.dart';
import '../../settings/sheets/notification_settings_sheet.dart';
import '../../shared/widgets/confirm_dialog.dart';
import '../../shared/widgets/snack.dart';
import '../../state/auth_controller.dart';
import '../../state/my_caretaker_controller.dart';
import '../../state/my_home_controller.dart';
import '../../state/my_task_controller.dart';
import '../home/widgets/caretaker_app_bar.dart';
import '../home/widgets/caretaker_drawer.dart';
import 'widgets/farm_membership_card.dart';
import '../../shared/widgets/session_transitions.dart';

/// Caretaker Settings — Figma Make `pages/Settings.tsx`'s caretaker branch:
/// Account, Preferences, Support (all identical to Owner's — the six sheets
/// behind them are already role-agnostic and reused directly, unmodified),
/// then the Caretaker-only Farm Membership section, then Log Out. The Farms
/// (Farm Management) section is Owner-only and never appears here. Carries
/// the same app shell as every other Caretaker page (`CaretakerAppBar` +
/// `CaretakerDrawer`), not Owner's `AppScaffold`.
class CaretakerSettingsScreen extends StatefulWidget {
  const CaretakerSettingsScreen({super.key});

  @override
  State<CaretakerSettingsScreen> createState() =>
      _CaretakerSettingsScreenState();
}

class _CaretakerSettingsScreenState extends State<CaretakerSettingsScreen> {
  bool _leaveBusy = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<AuthController>().refreshProfile();
      final myCaretaker = context.read<MyCaretakerController>();
      // Every visit re-checks your membership (e.g. the Owner answered your
      // leave request since you last looked).
      if (myCaretaker.status == MyCaretakerLoadStatus.idle) {
        myCaretaker.load();
      } else {
        myCaretaker.refreshSilently();
      }
      // Farm data only once they've joined (none to load before — it 404s).
      if (myCaretaker.record?.status != CaretakerStatus.active) return;
      final home = context.read<MyHomeController>();
      if (!home.initialised) home.load();
      final tasks = context.read<MyTaskController>();
      if (!tasks.initialised) tasks.load();
    });
  }

  Future<void> _logout(BuildContext context) =>
      logOutWithGoodbye(context);

  Future<void> _requestLeave(int sowCount, int taskCount) async {
    final confirmed = await showConfirmDialog(
      context,
      icon: Lucide.logOut,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: context.tRead('requestToLeaveFarmTitle'),
      message: context.tRead('requestToLeaveFarmMessage', {
        'sows': sowCount,
        'tasks': taskCount,
      }),
      confirmLabel: context.tRead('sendRequestButton'),
      confirmColor: AppColors.red600,
    );
    if (!confirmed || !mounted) return;

    setState(() => _leaveBusy = true);
    try {
      await context.read<MyCaretakerController>().requestLeave();
      if (mounted) showSnack(context, context.tRead('leaveRequestSentMessage'));
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    } finally {
      if (mounted) setState(() => _leaveBusy = false);
    }
  }

  Future<void> _cancelRequest() async {
    setState(() => _leaveBusy = true);
    try {
      await context.read<MyCaretakerController>().cancelLeaveRequest();
      if (mounted) {
        showSnack(context, context.tRead('leaveRequestCancelledMessage'));
      }
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    } finally {
      if (mounted) setState(() => _leaveBusy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final myCaretaker = context.watch<MyCaretakerController>();
    final home = context.watch<MyHomeController>();
    final tasks = context.watch<MyTaskController>();
    final record = myCaretaker.record;

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      appBar: const CaretakerAppBar(),
      drawer: const CaretakerDrawer(current: CaretakerDestination.settings),
      body: RefreshIndicator(
        // Pull down: your membership (e.g. the Owner just answered your
        // leave request), home and tasks, fresh.
        onRefresh: () => Future.wait([
          myCaretaker.refreshSilently(),
          home.load(silent: true),
          tasks.load(silent: true),
        ]),
        child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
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

          _SectionLabel(context.t('supportSectionTitle')),
          _SettingsCard(
            rows: [
              // The guided tour again (it shows by itself only once).
              _SettingsRowSpec(
                icon: Lucide.circlePlay,
                label: context.t('tourRowLabel'),
                description: context.t('tourRowDesc'),
                onTap: () => openGuidedTour(context, caretaker: true),
              ),
              _SettingsRowSpec(
                icon: Lucide.circleQuestionMark,
                label: context.t('helpSupportRowLabel'),
                description: context.t('helpSupportRowDesc'),
                onTap: () => openHelpSupportSheet(context, tourCaretaker: true),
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

          _SectionLabel(context.t('farmMembershipSectionTitle')),
          // Not on a farm yet: nothing to leave — say they're waiting.
          if (record == null || record.status != CaretakerStatus.active)
            const NoFarmMembershipCard()
          else
            FarmMembershipCard(
              farmName: record.farmName,
              leaveRequest: record.leaveRequest,
              busy: _leaveBusy,
              onRequestLeave: () => _requestLeave(
                // The farrowings given to them (no sow assignment).
                home.breedings
                    .where(
                      (b) =>
                          !b.completed && b.farrowingCaretakerId == record.id,
                    )
                    .length,
                tasks.activeTasks.length,
              ),
              onCancelRequest: _cancelRequest,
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
              const LucideIcon(
                Lucide.chevronRight,
                size: 20,
                color: AppColors.neutral400,
              ),
          ],
        ),
      ),
    );
  }
}
