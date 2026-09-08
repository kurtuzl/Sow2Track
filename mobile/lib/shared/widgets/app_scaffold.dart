import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../state/auth_controller.dart';
import '../../state/breeding_controller.dart';
import 'app_logo.dart';

/// The prototype's app chrome (`Layout.tsx`): a thin white top bar
/// (hamburger · centred logo + "Sow2Track" · bell + badge) and a left drawer
/// with an emerald-gradient header and the role-gated nav list.
///
/// Home, Sow Management, Calendar, Tasks and Sow Condition are navigable. The
/// remaining items are shown per the Figma at reduced opacity and disabled
/// until their phases land.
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
      body: body,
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

class _AppDrawer extends StatelessWidget {
  const _AppDrawer({required this.currentRoute});

  final String currentRoute;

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

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthController>();
    final user = auth.user;
    final profile = auth.profile;
    final name = (profile?.displayName.trim().isNotEmpty ?? false)
        ? profile!.displayName.trim()
        : (user?.displayName?.trim().isNotEmpty ?? false)
            ? user!.displayName!.trim()
            : (user?.email?.split('@').first ?? 'User');
    final roleLabel = profile?.role ?? (auth.roleLoading ? 'Loading…' : '');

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
                            // Actual role from `GET /api/users/me`.
                            roleLabel,
                            style: TextStyle(
                              fontSize: 12,
                              color: AppColors.white.withValues(alpha: 0.75),
                            ),
                          ),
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
                for (final d in _destinations)
                  _DrawerRow(
                    destination: d,
                    active: d.enabled && currentRoute == d.route,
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
