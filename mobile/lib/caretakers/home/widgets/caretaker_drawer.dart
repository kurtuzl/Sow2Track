import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/app_colors.dart';
import '../../../i18n/t.dart';
import '../../../models/caretaker.dart';
import '../../../state/auth_controller.dart';
import '../../../state/my_caretaker_controller.dart';
import '../../calendar/caretaker_calendar_screen.dart';
import '../../settings/caretaker_settings_screen.dart';
import '../../sow_condition/caretaker_sow_condition_screen.dart';
import '../../tasks/caretaker_tasks_screen.dart';

/// Which Caretaker screen the drawer is currently opened from — drives the
/// active-row highlight, mirroring Owner's `AppScaffold(currentRoute: ...)`.
/// Needed now that the SAME `CaretakerDrawer` is reachable from Home,
/// Calendar, Tasks, Sow Condition, and Settings (each hosting its own
/// `CaretakerAppBar`/drawer, per Figma's persistent `Layout` shell — there is
/// no single shared parent widget in this app's Navigator-based,
/// GoRouter-less Caretaker shell).
enum CaretakerDestination { home, calendar, tasks, sowCondition, settings }

/// Caretaker's own nav drawer — visually matches the Figma `Layout.tsx`
/// Caretaker branch (and, by extension, Owner's `_AppDrawer` in
/// `shared/widgets/app_scaffold.dart`, which follows the same Figma pattern):
/// gradient header, static (non-switchable) farm badge, a nav list, and
/// Logout. Row order: Home, Calendar, Tasks, Sow Condition, Settings, Log
/// Out — every row is now a real destination (Settings shipped in Phase 9).
/// Entirely separate from Owner's private `_AppDrawer`/`_DrawerRow` classes —
/// nothing here touches that file.
class CaretakerDrawer extends StatelessWidget {
  const CaretakerDrawer({super.key, required this.current});

  final CaretakerDestination current;

  /// Every screen in this app's Caretaker shell is either the Navigator's
  /// first route (Home, rendered by `CaretakerRootScreen`) or pushed once on
  /// top of it — there is never a deeper stack. So switching destinations
  /// always means "pop back to Home, then (unless Home is the target) push
  /// the target" — this both closes the drawer (its first internal pop
  /// consumes the drawer's own local-history entry) and guarantees the stack
  /// never grows past depth 2, so re-opening the drawer from Calendar and
  /// picking Tasks can never leave a stale Calendar screen underneath.
  static void _goTo(BuildContext context, Widget? screen) {
    Navigator.of(context).popUntil((route) => route.isFirst);
    if (screen != null) {
      Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthController>();
    final myCaretaker = context.watch<MyCaretakerController>();
    final user = auth.user;
    final profile = auth.profile;
    final name = (user?.displayName?.trim().isNotEmpty ?? false)
        ? user!.displayName!.trim()
        : (profile?.displayName.trim().isNotEmpty ?? false)
            ? profile!.displayName.trim()
            : (user?.email?.split('@').first ?? 'User');
    final roleLabel =
        profile?.role ?? (auth.roleLoading ? context.t('loadingEllipsis') : '');
    // Only an ACTIVE caretaker has actually joined this farm — the record
    // (and its farmName) exists from the moment of invitation, so showing
    // the badge for a still-pending caretaker would make them look like a
    // member of a farm they haven't joined yet.
    final record = myCaretaker.record;
    final farmName =
        record?.status == CaretakerStatus.active ? record?.farmName : null;

    return Drawer(
      width: 320,
      backgroundColor: AppColors.white,
      child: Column(
        children: [
          Container(
            width: double.infinity,
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.centerLeft,
                end: Alignment.centerRight,
                colors: [AppColors.emerald600, AppColors.emerald700],
              ),
            ),
            child: SafeArea(
              bottom: false,
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Stack(
                  children: [
                    Align(
                      alignment: Alignment.topRight,
                      child: GestureDetector(
                        onTap: () => Navigator.of(context).pop(),
                        child: const Icon(Icons.close, size: 20, color: AppColors.white),
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.only(top: 24),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            context.t('welcomeBack'),
                            style: TextStyle(
                              fontSize: 14,
                              color: AppColors.white.withValues(alpha: 0.9),
                            ),
                          ),
                          const SizedBox(height: 3),
                          Text(
                            name,
                            style: const TextStyle(
                              fontSize: 20,
                              fontWeight: FontWeight.w700,
                              color: AppColors.white,
                            ),
                          ),
                          const SizedBox(height: 3),
                          Text(
                            roleLabel,
                            style: TextStyle(
                              fontSize: 12,
                              color: AppColors.white.withValues(alpha: 0.75),
                            ),
                          ),
                          if (farmName != null && farmName.isNotEmpty) ...[
                            const SizedBox(height: 10),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                              decoration: BoxDecoration(
                                color: AppColors.white.withValues(alpha: 0.15),
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Row(
                                children: [
                                  const Icon(Icons.savings_outlined, size: 16, color: AppColors.white),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      farmName,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 14,
                                        fontWeight: FontWeight.w600,
                                        color: AppColors.white,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                _CaretakerDrawerRow(
                  item: const _CaretakerNavItem(
                    icon: Icons.home_outlined,
                    labelKey: 'caretakerNavHome',
                    subtitleKey: 'myAssignedSowsTitle',
                  ),
                  enabled: true,
                  active: current == CaretakerDestination.home,
                  onTap: () => _goTo(context, null),
                ),
                _CaretakerDrawerRow(
                  item: const _CaretakerNavItem(
                    icon: Icons.calendar_today_outlined,
                    labelKey: 'navCalendar',
                  ),
                  enabled: true,
                  active: current == CaretakerDestination.calendar,
                  onTap: () => _goTo(context, const CaretakerCalendarScreen()),
                ),
                _CaretakerDrawerRow(
                  item: const _CaretakerNavItem(
                    icon: Icons.check_box_outlined,
                    labelKey: 'navTasks',
                  ),
                  enabled: true,
                  active: current == CaretakerDestination.tasks,
                  onTap: () => _goTo(context, const CaretakerTasksScreen()),
                ),
                _CaretakerDrawerRow(
                  item: const _CaretakerNavItem(
                    icon: Icons.monitor_heart_outlined,
                    labelKey: 'navSowCondition',
                    subtitleKey: 'sowConditionSubtitle',
                  ),
                  enabled: true,
                  active: current == CaretakerDestination.sowCondition,
                  onTap: () =>
                      _goTo(context, const CaretakerSowConditionScreen()),
                ),
                _CaretakerDrawerRow(
                  item: const _CaretakerNavItem(
                    icon: Icons.settings_outlined,
                    labelKey: 'navSettings',
                  ),
                  enabled: true,
                  active: current == CaretakerDestination.settings,
                  onTap: () =>
                      _goTo(context, const CaretakerSettingsScreen()),
                ),
              ],
            ),
          ),
          SafeArea(
            top: false,
            child: Container(
              width: double.infinity,
              decoration: const BoxDecoration(
                border: Border(top: BorderSide(color: AppColors.neutral200)),
              ),
              padding: const EdgeInsets.all(16),
              child: InkWell(
                borderRadius: BorderRadius.circular(12),
                onTap: () {
                  Navigator.of(context).pop();
                  context.read<AuthController>().signOut();
                },
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                  child: Row(
                    children: [
                      const Icon(Icons.logout, size: 20, color: AppColors.red600),
                      const SizedBox(width: 16),
                      Text(
                        context.t('logoutLabel'),
                        style: const TextStyle(
                          fontWeight: FontWeight.w500,
                          color: AppColors.red600,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _CaretakerNavItem {
  const _CaretakerNavItem({
    required this.icon,
    required this.labelKey,
    this.subtitleKey,
  });

  final IconData icon;
  final String labelKey;
  final String? subtitleKey;
}

class _CaretakerDrawerRow extends StatelessWidget {
  const _CaretakerDrawerRow({
    required this.item,
    required this.enabled,
    required this.active,
    this.onTap,
  });

  final _CaretakerNavItem item;
  final bool enabled;
  final bool active;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final fg = active ? AppColors.emerald700 : AppColors.neutral700;

    final content = Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(12),
        color: active ? AppColors.emerald50 : null,
      ),
      child: Row(
        children: [
          Icon(item.icon, size: 20, color: fg),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  context.t(item.labelKey),
                  style: TextStyle(fontWeight: FontWeight.w500, color: fg),
                ),
                if (item.subtitleKey != null)
                  Text(
                    context.t(item.subtitleKey!),
                    style: TextStyle(fontSize: 12, color: fg.withValues(alpha: 0.7)),
                  ),
              ],
            ),
          ),
        ],
      ),
    );

    if (!enabled) {
      return Opacity(opacity: 0.4, child: content);
    }

    return InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: onTap,
      child: content,
    );
  }
}
