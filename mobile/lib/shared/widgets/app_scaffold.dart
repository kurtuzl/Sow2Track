import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../farms/farm_management_sheet.dart';
import '../../state/auth_controller.dart';
import '../../state/breeding_controller.dart';
import '../../state/farm_controller.dart';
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
    // Real subset of the Figma badge formula available in Phase 1:
    // gestations near farrowing (<=7 days) + overdue.
    final count = context.select<BreedingController, int>(
      (c) => c.nearFarrowingCount + c.overdueCount,
    );

    return Stack(
      alignment: Alignment.center,
      children: [
        IconButton(
          // The notification centre arrives with the Notifications module.
          onPressed: null,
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
    required this.label,
    required this.route,
    this.subtitle,
    this.enabled = false,
  });

  final IconData icon;
  final String label;
  final String route;
  final String? subtitle;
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

  static const _destinations = <_NavDestination>[
    _NavDestination(
      icon: Icons.home_outlined,
      label: 'Home',
      route: '/',
      subtitle: 'Sow in Gestation',
      enabled: true,
    ),
    _NavDestination(
      icon: Icons.savings_outlined,
      label: 'Sow and Boar Management',
      route: '/sow',
      enabled: true,
    ),
    _NavDestination(
      icon: Icons.calendar_today_outlined,
      label: 'Calendar',
      route: '/calendar',
      subtitle: 'Farrowing & task schedule',
      enabled: true,
    ),
    _NavDestination(
      icon: Icons.check_box_outlined,
      label: 'Tasks',
      route: '/tasks',
      enabled: true,
    ),
    _NavDestination(
      icon: Icons.monitor_heart_outlined,
      label: 'Sow Condition',
      route: '/sow-condition',
      subtitle: 'Health monitoring',
      enabled: true,
    ),
    _NavDestination(
      icon: Icons.group_outlined,
      label: 'Caretaker',
      route: '/caretaker',
    ),
    _NavDestination(
      icon: Icons.settings_outlined,
      label: 'Settings',
      route: '/settings',
    ),
  ];

  Future<void> _switch(String farmId) async {
    setState(() => _farmExpanded = false);
    final messenger = ScaffoldMessenger.of(context);
    try {
      await context.read<FarmController>().switchFarm(farmId);
      if (!mounted) return;
      Navigator.of(context).pop(); // close drawer; stay on the current screen
      messenger.showSnackBar(const SnackBar(content: Text('Farm switched')));
    } catch (_) {
      messenger.showSnackBar(
        const SnackBar(content: Text('Could not switch farms')),
      );
    }
  }

  void _manageFarms() {
    setState(() => _farmExpanded = false);
    Navigator.of(context).pop(); // close drawer
    openFarmManagementSheet(context);
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthController>();
    final farm = context.watch<FarmController>();
    final user = auth.user;
    final profile = auth.profile;
    final name = (profile?.displayName.trim().isNotEmpty ?? false)
        ? profile!.displayName.trim()
        : (user?.displayName?.trim().isNotEmpty ?? false)
            ? user!.displayName!.trim()
            : (user?.email?.split('@').first ?? 'User');
    final roleLabel = profile?.role ?? (auth.roleLoading ? 'Loading…' : '');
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
                padding: const EdgeInsets.all(24),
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
                      padding: const EdgeInsets.only(top: 28),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Welcome back',
                            style: TextStyle(
                              fontSize: 14,
                              color: AppColors.white.withValues(alpha: 0.9),
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            name,
                            style: const TextStyle(
                              fontSize: 20,
                              fontWeight: FontWeight.w700,
                              color: AppColors.white,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            roleLabel,
                            style: TextStyle(
                              fontSize: 12,
                              color: AppColors.white.withValues(alpha: 0.75),
                            ),
                          ),
                          if (isOwner) ...[
                            const SizedBox(height: 12),
                            _FarmSwitcherPill(
                              label: farm.currentFarm?.name ?? 'Select Farm',
                              expanded: _farmExpanded,
                              onTap: () => setState(
                                () => _farmExpanded = !_farmExpanded,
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

          // Expanded farm list (owner only) — overlays the top of the nav.
          if (isOwner && _farmExpanded)
            _FarmList(
              farms: farm.activeFarms
                  .map((f) => (id: f.id, name: f.name))
                  .toList(),
              currentFarmId: farm.currentFarmId,
              onSelect: _switch,
              onManage: _manageFarms,
            ),

          Expanded(
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                for (final d in _destinations)
                  _DrawerRow(
                    destination: d,
                    active: d.enabled && widget.currentRoute == d.route,
                  ),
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
                child: const Padding(
                  padding:
                      EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                  child: Row(
                    children: [
                      Icon(Icons.logout, size: 20, color: AppColors.red600),
                      SizedBox(width: 16),
                      Text(
                        'Logout',
                        style: TextStyle(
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
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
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

class _FarmList extends StatelessWidget {
  const _FarmList({
    required this.farms,
    required this.currentFarmId,
    required this.onSelect,
    required this.onManage,
  });

  final List<({String id, String name})> farms;
  final String? currentFarmId;
  final ValueChanged<String> onSelect;
  final VoidCallback onManage;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.white,
      elevation: 4,
      child: Column(
        children: [
          for (final f in farms)
            InkWell(
              onTap: () => onSelect(f.id),
              child: Container(
                width: double.infinity,
                padding:
                    const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
                color: f.id == currentFarmId ? AppColors.emerald50 : null,
                child: Row(
                  children: [
                    Icon(
                      f.id == currentFarmId
                          ? Icons.check
                          : Icons.circle_outlined,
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
            ),
          const Divider(height: 1, color: AppColors.neutral100),
          InkWell(
            onTap: onManage,
            child: Container(
              width: double.infinity,
              padding:
                  const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
              child: const Row(
                children: [
                  Icon(Icons.add, size: 16, color: AppColors.emerald600),
                  SizedBox(width: 12),
                  Text(
                    'Add / Manage Farms',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w500,
                      color: AppColors.emerald600,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _DrawerRow extends StatelessWidget {
  const _DrawerRow({required this.destination, required this.active});

  final _NavDestination destination;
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
                  destination.label,
                  style: TextStyle(fontWeight: FontWeight.w500, color: fg),
                ),
                if (destination.subtitle != null)
                  Text(
                    destination.subtitle!,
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

    if (!destination.enabled) {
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
