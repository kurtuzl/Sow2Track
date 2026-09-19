import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../farms/farm_management_sheet.dart';
import '../../i18n/t.dart';
import '../../notifications/notification_center_sheet.dart';
import '../../state/auth_controller.dart';
import '../../state/farm_controller.dart';
import '../../state/notification_controller.dart';
import 'app_logo.dart';

/// The prototype's app chrome (`Layout.tsx`): a thin white top bar
/// (hamburger · centred logo + "Sow2Track" · bell + badge) and a left drawer
/// with an emerald-gradient header (incl. the farm switcher) and the nav list.
///
/// The screen body is keyed by the active farm id, so switching farms remounts
/// the current screen and it re-fetches its farm-specific data (the route stays
/// the same — matching "keep the current screen on switch").
class AppScaffold extends StatelessWidget {
  const AppScaffold({
    super.key,
    required this.currentRoute,
    required this.body,
  });

  final String currentRoute;
  final Widget body;

  @override
  Widget build(BuildContext context) {
    final farmId = context.select<FarmController, String?>((c) => c.currentFarmId);

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      appBar: AppBar(
        backgroundColor: AppColors.white,
        surfaceTintColor: AppColors.white,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: true,
        titleSpacing: 0,
        leading: Builder(
          builder: (context) => IconButton(
            icon: const Icon(Icons.menu, color: AppColors.neutral700),
            onPressed: () => Scaffold.of(context).openDrawer(),
          ),
        ),
        title: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const AppLogo(size: 32, borderRadius: 8),
            const SizedBox(width: 8),
            const Text(
              'Sow2Track',
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w700,
                color: AppColors.neutral900,
              ),
            ),
          ],
        ),
        actions: const [_NotificationBell(), SizedBox(width: 4)],
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1),
          child: Divider(height: 1, thickness: 1, color: AppColors.neutral200),
        ),
      ),
      drawer: _AppDrawer(currentRoute: currentRoute),
      body: KeyedSubtree(key: ValueKey(farmId ?? 'no-farm'), child: body),
    );
  }
}

class _NotificationBell extends StatelessWidget {
  const _NotificationBell();

  @override
  Widget build(BuildContext context) {
    // Phase 4 — real unread count from the Notification Center (replaces the
    // Phase 1 "near-farrowing + overdue gestations" placeholder heuristic).
    final count = context.select<NotificationController, int>((c) => c.unreadCount);

    return Stack(
      alignment: Alignment.center,
      children: [
        IconButton(
          onPressed: () => openNotificationCenterSheet(context),
          icon: const Icon(Icons.notifications_none,
              color: AppColors.neutral700),
        ),
        if (count > 0)
          Positioned(
            top: 8,
            right: 6,
            child: Container(
              width: 16,
              height: 16,
              alignment: Alignment.center,
              decoration: const BoxDecoration(
                color: AppColors.red500,
                shape: BoxShape.circle,
              ),
              child: Text(
                count > 9 ? '9+' : '$count',
                style: const TextStyle(
                  color: AppColors.white,
                  fontSize: 10,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ),
      ],
    );
  }
}

class _NavDestination {
  const _NavDestination({
    required this.icon,
    required this.labelKey,
    required this.route,
    this.subtitleKey,
    this.enabled = false,
  });

  final IconData icon;
  final String labelKey;
  final String route;
  final String? subtitleKey;
  final bool enabled;
}

class _AppDrawer extends StatefulWidget {
  const _AppDrawer({required this.currentRoute});

  final String currentRoute;

  @override
  State<_AppDrawer> createState() => _AppDrawerState();
}

class _AppDrawerState extends State<_AppDrawer> {
  bool _farmExpanded = false;
  final GlobalKey _farmPillKey = GlobalKey();

  static const _destinations = <_NavDestination>[
    _NavDestination(
      icon: Icons.home_outlined,
      labelKey: 'navHome',
      route: '/',
      subtitleKey: 'sowsInGestation',
      enabled: true,
    ),
    _NavDestination(
      icon: Icons.savings_outlined,
      labelKey: 'navSowBoarManagement',
      route: '/sow',
      enabled: true,
    ),
    _NavDestination(
      icon: Icons.calendar_today_outlined,
      labelKey: 'navCalendar',
      route: '/calendar',
      subtitleKey: 'calendarSubtitle',
      enabled: true,
    ),
    _NavDestination(
      icon: Icons.check_box_outlined,
      labelKey: 'navTasks',
      route: '/tasks',
      enabled: true,
    ),
    _NavDestination(
      icon: Icons.monitor_heart_outlined,
      labelKey: 'navSowCondition',
      route: '/sow-condition',
      subtitleKey: 'sowConditionSubtitle',
      enabled: true,
    ),
    _NavDestination(
      icon: Icons.group_outlined,
      labelKey: 'navCaretaker',
      route: '/caretaker',
      // Owner-only — enabled state computed dynamically in _buildDrawerRow,
      // same as Settings below. Caretaker-side accounts never see this row
      // as enabled since the Caretaker-side experience is a separate,
      // deferred phase.
    ),
    _NavDestination(
      icon: Icons.settings_outlined,
      labelKey: 'navSettings',
      route: '/settings',
    ),
  ];

  Future<void> _switch(String farmId) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      await context.read<FarmController>().switchFarm(farmId);
      if (!mounted) return;
      Navigator.of(context).pop(); // close drawer; stay on the current screen
      messenger.showSnackBar(SnackBar(content: Text(context.tRead('farmSwitched'))));
    } catch (_) {
      messenger.showSnackBar(
        SnackBar(content: Text(context.tRead('couldNotSwitchFarms'))),
      );
    }
  }

  void _manageFarms() {
    Navigator.of(context).pop(); // close drawer
    openFarmManagementSheet(context);
  }

  // Settings' and Caretaker's enabled state depend on role rather than being
  // fixed in `_destinations` like every other row: both are Owner-only, same
  // gating the farm-switcher pill above already uses. A Caretaker-side
  // account keeps the Caretaker row disabled and non-tappable — the
  // Caretaker-side experience (accept invites, its own dashboards) is a
  // separate, later, deferred phase, so nothing here is ever reachable by a
  // Caretaker account. Otherwise both rows navigate like any other row.
  Widget _buildDrawerRow(_NavDestination d, bool isOwner) {
    final enabled =
        (d.route == '/settings' || d.route == '/caretaker') ? isOwner : d.enabled;
    return _DrawerRow(
      destination: d,
      enabled: enabled,
      active: enabled && widget.currentRoute == d.route,
    );
  }

  // Shows the farm list as a floating popup anchored to the pill — like
  // [PopupMenuButton], it renders on the Overlay and never affects the
  // drawer's own layout (unlike the previous inline widget, which pushed the
  // nav list down and made the drawer resize whenever it opened).
  Future<void> _showFarmPicker(FarmController farm) async {
    final button =
        _farmPillKey.currentContext?.findRenderObject() as RenderBox?;
    final overlay = Navigator.of(context)
        .overlay
        ?.context
        .findRenderObject() as RenderBox?;
    if (button == null || overlay == null) return;

    final position = RelativeRect.fromRect(
      Rect.fromPoints(
        button.localToGlobal(Offset.zero, ancestor: overlay),
        button.localToGlobal(button.size.bottomRight(Offset.zero),
            ancestor: overlay),
      ),
      Offset.zero & overlay.size,
    );

    setState(() => _farmExpanded = true);
    final active = farm.activeFarms;
    final currentFarmId = farm.currentFarmId;
    final selected = await showMenu<String>(
      context: context,
      position: position,
      color: AppColors.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      constraints: BoxConstraints(
        minWidth: button.size.width,
        maxWidth: button.size.width,
      ),
      items: [
        for (final f in active)
          PopupMenuItem<String>(
            value: 'select:${f.id}',
            height: 44,
            child: Row(
              children: [
                Icon(
                  f.id == currentFarmId ? Icons.check : Icons.circle_outlined,
                  size: 16,
                  color: f.id == currentFarmId
                      ? AppColors.emerald600
                      : Colors.transparent,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    f.name,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: f.id == currentFarmId
                          ? FontWeight.w600
                          : FontWeight.w400,
                      color: f.id == currentFarmId
                          ? AppColors.emerald700
                          : AppColors.neutral700,
                    ),
                  ),
                ),
              ],
            ),
          ),
        const PopupMenuDivider(height: 1),
        PopupMenuItem<String>(
          value: 'manage',
          height: 44,
          child: Row(
            children: [
              const Icon(Icons.add, size: 16, color: AppColors.emerald600),
              const SizedBox(width: 12),
              Text(
                context.tRead('addOrManageFarms'),
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w500,
                  color: AppColors.emerald600,
                ),
              ),
            ],
          ),
        ),
      ],
    );

    if (!mounted) return;
    setState(() => _farmExpanded = false);

    if (selected == 'manage') {
      _manageFarms();
    } else if (selected != null && selected.startsWith('select:')) {
      await _switch(selected.substring('select:'.length));
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthController>();
    final farm = context.watch<FarmController>();
    final user = auth.user;
    final profile = auth.profile;
    // Firebase Auth is the live source for displayName — a name changed on
    // another device/platform is refreshed here whenever Settings is opened
    // (see AuthController.refreshProfile). The Firestore-backed profile is
    // still the source for role and other backend data, and stays as a
    // fallback in case Auth's copy is ever momentarily empty.
    final name = (user?.displayName?.trim().isNotEmpty ?? false)
        ? user!.displayName!.trim()
        : (profile?.displayName.trim().isNotEmpty ?? false)
            ? profile!.displayName.trim()
            : (user?.email?.split('@').first ?? 'User');
    final roleLabel =
        profile?.role ?? (auth.roleLoading ? context.t('loadingEllipsis') : '');
    final isOwner = auth.isOwner;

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
                padding: const EdgeInsets.fromLTRB(20, 18, 20, 20),
                child: Stack(
                  children: [
                    Align(
                      alignment: Alignment.topRight,
                      child: GestureDetector(
                        onTap: () => Navigator.of(context).pop(),
                        child: const Icon(Icons.close,
                            size: 20, color: AppColors.white),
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
                              fontSize: 13,
                              color: AppColors.white.withValues(alpha: 0.9),
                            ),
                          ),
                          const SizedBox(height: 3),
                          Text(
                            name,
                            style: const TextStyle(
                              fontSize: 19,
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
                          if (isOwner) ...[
                            const SizedBox(height: 10),
                            _FarmSwitcherPill(
                              key: _farmPillKey,
                              label: farm.currentFarm?.name ??
                                  context.t('selectFarmPlaceholder'),
                              expanded: _farmExpanded,
                              onTap: () => _showFarmPicker(farm),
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
                for (final d in _destinations) _buildDrawerRow(d, isOwner),
              ],
            ),
          ),
          SafeArea(
            top: false,
            child: Container(
              width: double.infinity,
              decoration: const BoxDecoration(
                border:
                    Border(top: BorderSide(color: AppColors.neutral200)),
              ),
              padding: const EdgeInsets.all(16),
              child: InkWell(
                borderRadius: BorderRadius.circular(12),
                onTap: () {
                  Navigator.of(context).pop();
                  context.read<AuthController>().signOut();
                },
                child: Padding(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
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

class _FarmSwitcherPill extends StatelessWidget {
  const _FarmSwitcherPill({
    super.key,
    required this.label,
    required this.expanded,
    required this.onTap,
  });

  final String label;
  final bool expanded;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
        decoration: BoxDecoration(
          color: AppColors.white.withValues(alpha: 0.15),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Row(
          children: [
            const Icon(Icons.savings_outlined,
                size: 16, color: AppColors.white),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                label,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                  color: AppColors.white,
                ),
              ),
            ),
            AnimatedRotation(
              turns: expanded ? 0.5 : 0,
              duration: const Duration(milliseconds: 200),
              child: const Icon(Icons.keyboard_arrow_down,
                  size: 18, color: AppColors.white),
            ),
          ],
        ),
      ),
    );
  }
}

class _DrawerRow extends StatelessWidget {
  const _DrawerRow({
    required this.destination,
    required this.enabled,
    required this.active,
  });

  final _NavDestination destination;

  /// Overrides `destination.enabled` — Settings' enabled state depends on
  /// role, not a fixed value, so the caller computes it instead.
  final bool enabled;
  final bool active;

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
          Icon(destination.icon, size: 20, color: fg),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  context.t(destination.labelKey),
                  style: TextStyle(fontWeight: FontWeight.w500, color: fg),
                ),
                if (destination.subtitleKey != null)
                  Text(
                    context.t(destination.subtitleKey!),
                    style: TextStyle(
                      fontSize: 12,
                      color: fg.withValues(alpha: 0.7),
                    ),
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
      onTap: () {
        Navigator.of(context).pop();
        if (!active) context.go(destination.route);
      },
      child: content,
    );
  }
}
