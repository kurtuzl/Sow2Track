import 'package:flutter/material.dart';

import '../../../shared/widgets/farm_icon.dart';
import '../../../shared/widgets/lucide_icons.dart';

import 'package:provider/provider.dart';

import '../../../core/app_colors.dart';
import '../../../i18n/t.dart';
import '../../../models/caretaker.dart';
import '../../../state/auth_controller.dart';
import '../../../state/my_caretaker_controller.dart';
import '../../calendar/caretaker_calendar_screen.dart';
import '../../settings/caretaker_settings_screen.dart';
import '../../sow_condition/caretaker_health_screen.dart';
import '../../sows/caretaker_sow_management_screen.dart';
import '../../tasks/caretaker_tasks_screen.dart';
import '../../../shared/widgets/health_icon.dart';
import '../../../shared/widgets/session_transitions.dart';

/// Which Caretaker screen the drawer is currently opened from — drives the
/// active-row highlight, mirroring Owner's `AppScaffold(currentRoute: ...)`.
/// Needed now that the SAME `CaretakerDrawer` is reachable from Home, Sow
/// Management, Calendar, Tasks, Sow Condition, and Settings (each hosting its
/// own `CaretakerAppBar`/drawer, per Figma's persistent `Layout` shell —
/// there is no single shared parent widget in this app's Navigator-based,
/// GoRouter-less Caretaker shell).
enum CaretakerDestination {
  home,
  sowManagement,
  calendar,
  tasks,
  health,
  care,
  settings,
}

/// Caretaker's own nav drawer — visually matches the Figma `Layout.tsx`
/// Caretaker branch (and, by extension, Owner's `_AppDrawer` in
/// `shared/widgets/app_scaffold.dart`, which follows the same Figma pattern):
/// gradient header, static (non-switchable) farm badge, a nav list, and
/// Logout. Row order: Home, Sow Management, Calendar, Tasks, Sow Condition,
/// Settings, Log Out. Sow Management sits directly below Home per the
/// Caretaker mental model ("Home = what I need to do today, Sow Management =
/// the sows assigned to me") — it replaced the earlier farm-wide "Sows"
/// (All Sows / My Assigned Sows tabs) screen, which user testing found
/// confusing; a Caretaker now only ever sees sows actually assigned to them.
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
    // Close the menu first: picked on Home, "back to Home" alone would stop
    // right away and leave it open underneath the next page.
    if (Scaffold.maybeOf(context)?.isDrawerOpen ?? false) {
      Navigator.of(context).pop();
    }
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
    final farmName = record?.status == CaretakerStatus.active
        ? record?.farmName
        : null;

    return Drawer(
      width: 320,
      backgroundColor: AppColors.white,
      child: Column(
        children: [
          // Profile — kept at the top (unlike Web, where it anchors the
          // bottom) but deliberately short: a single row, white background,
          // no logo — matching Web Sidebar.tsx's own user-info row style.
          Container(
            width: double.infinity,
            decoration: const BoxDecoration(
              border: Border(bottom: BorderSide(color: AppColors.neutral100)),
            ),
            child: SafeArea(
              bottom: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 18, 14, 18),
                child: Row(
                  children: [
                    _CaretakerDrawerAvatar(name: name),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w700,
                              color: AppColors.neutral900,
                            ),
                          ),
                          if (roleLabel.isNotEmpty) ...[
                            const SizedBox(height: 4),
                            Text(
                              roleLabel,
                              style: const TextStyle(
                                fontSize: 13,
                                color: AppColors.neutral500,
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    GestureDetector(
                      onTap: () => Navigator.of(context).pop(),
                      child: const LucideIcon(
                        Lucide.x,
                        size: 20,
                        color: AppColors.neutral400,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
          // Static farm badge — its own tinted band (distinct from both the
          // profile above and the nav list below), per the requested visual
          // hierarchy: Profile -> Farm Selector -> Navigation -> Logout. Not
          // switchable here: a Caretaker belongs to exactly one farm.
          if (farmName != null && farmName.isNotEmpty)
            Container(
              width: double.infinity,
              decoration: const BoxDecoration(
                color: AppColors.neutral50,
                border: Border(bottom: BorderSide(color: AppColors.neutral100)),
              ),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              child: Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 10,
                ),
                decoration: BoxDecoration(
                  color: AppColors.white,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.neutral200),
                ),
                child: Row(
                  children: [
                    const LucideIcon(
                      Lucide.mapPin,
                      size: 16,
                      color: AppColors.emerald600,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        farmName,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                          color: AppColors.neutral700,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14),
              children: [
                _CaretakerDrawerRow(
                  item: const _CaretakerNavItem(
                    icon: farmGlyph,
                    // Same name as the Owner's page — it's the same page.
                    labelKey: 'navHome',
                    subtitleKey: 'navDescBreedingCaretaker',
                  ),
                  enabled: true,
                  active: current == CaretakerDestination.home,
                  onTap: () => _goTo(context, null),
                ),
                _CaretakerDrawerRow(
                  item: const _CaretakerNavItem(
                    icon: Lucide.piggyBank,
                    labelKey: 'navSowManagement',
                    subtitleKey: 'navDescFarmSows',
                  ),
                  enabled: true,
                  active: current == CaretakerDestination.sowManagement,
                  onTap: () =>
                      _goTo(context, const CaretakerSowManagementScreen()),
                ),
                _CaretakerDrawerRow(
                  item: const _CaretakerNavItem(
                    icon: Lucide.calendar,
                    labelKey: 'navCalendar',
                    subtitleKey: 'navDescCalendar',
                  ),
                  enabled: true,
                  active: current == CaretakerDestination.calendar,
                  onTap: () => _goTo(context, const CaretakerCalendarScreen()),
                ),
                _CaretakerDrawerRow(
                  item: const _CaretakerNavItem(
                    icon: Lucide.squareCheckBig,
                    labelKey: 'navTasks',
                    subtitleKey: 'navDescTasksCaretaker',
                  ),
                  enabled: true,
                  active: current == CaretakerDestination.tasks,
                  onTap: () => _goTo(context, const CaretakerTasksScreen()),
                ),
                _CaretakerDrawerRow(
                  item: const _CaretakerNavItem(
                    icon: healthGlyph,
                    // "Health Assessment" — same label as the Owner nav item and the
                    // page's own title.
                    labelKey: 'healthPageTitle',
                    subtitleKey: 'navDescHealth',
                  ),
                  enabled: true,
                  active: current == CaretakerDestination.health,
                  onTap: () => _goTo(context, const CaretakerHealthScreen()),
                ),
                _CaretakerDrawerRow(
                  item: const _CaretakerNavItem(
                    icon: Lucide.syringe,
                    labelKey: 'navCare',
                    subtitleKey: 'navDescCareCaretaker',
                  ),
                  enabled: true,
                  active: current == CaretakerDestination.care,
                  onTap: () =>
                      _goTo(context, const CaretakerHealthScreen(care: true)),
                ),
                _CaretakerDrawerRow(
                  item: const _CaretakerNavItem(
                    icon: Lucide.settings,
                    labelKey: 'navSettings',
                    subtitleKey: 'navDescSettingsCaretaker',
                  ),
                  enabled: true,
                  active: current == CaretakerDestination.settings,
                  onTap: () => _goTo(context, const CaretakerSettingsScreen()),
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
              padding: const EdgeInsets.fromLTRB(12, 14, 12, 14),
              child: InkWell(
                borderRadius: BorderRadius.circular(12),
                onTap: () {
                  Navigator.of(context).pop();
                  logOutWithGoodbye(context);
                },
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 14,
                    vertical: 12,
                  ),
                  child: Row(
                    children: [
                      const LucideIcon(
                        Lucide.logOut,
                        size: 22,
                        color: AppColors.red600,
                      ),
                      const SizedBox(width: 14),
                      Text(
                        context.t('logoutLabel'),
                        style: const TextStyle(
                          fontSize: 14,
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

/// The signed-in Caretaker's initial in a solid emerald circle — mirrors Web
/// Sidebar.tsx's own user-avatar (`size-8 bg-emerald-600 text-white`), not
/// the app logo. Mirrors Owner's `_DrawerAvatar` in
/// `shared/widgets/app_scaffold.dart`.
class _CaretakerDrawerAvatar extends StatelessWidget {
  const _CaretakerDrawerAvatar({required this.name});

  final String name;

  @override
  Widget build(BuildContext context) {
    final initial = name.trim().isNotEmpty ? name.trim()[0].toUpperCase() : '?';
    return Container(
      width: 44,
      height: 44,
      alignment: Alignment.center,
      decoration: const BoxDecoration(
        color: AppColors.emerald600,
        shape: BoxShape.circle,
      ),
      child: Text(
        initial,
        style: const TextStyle(
          fontSize: 17,
          fontWeight: FontWeight.w700,
          color: AppColors.white,
        ),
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

  final LucideGlyph icon;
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
    // Mirrors Web Sidebar.tsx's NavLink exactly: emerald50/emerald600/700
    // when active, neutral400/600 otherwise, plus the small trailing dot.
    final iconColor = active ? AppColors.emerald600 : AppColors.neutral400;
    final textColor = active ? AppColors.emerald700 : AppColors.neutral600;

    final content = Container(
      margin: const EdgeInsets.only(bottom: 6),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(12),
        color: active ? AppColors.emerald50 : null,
      ),
      child: Row(
        children: [
          LucideIcon(item.icon, size: 22, color: iconColor),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  context.t(item.labelKey),
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w500,
                    color: textColor,
                  ),
                ),
                if (item.subtitleKey != null) ...[
                  const SizedBox(height: 2),
                  Text(
                    context.t(item.subtitleKey!),
                    style: TextStyle(
                      fontSize: 11,
                      color: textColor.withValues(alpha: 0.75),
                    ),
                  ),
                ],
              ],
            ),
          ),
          if (active)
            Container(
              width: 6,
              height: 6,
              decoration: const BoxDecoration(
                color: AppColors.emerald500,
                shape: BoxShape.circle,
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
