import 'package:flutter/material.dart';

import '../../shared/widgets/farm_icon.dart';
import '../../shared/widgets/lucide_icons.dart';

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
import 'snack.dart';
import 'health_icon.dart';
import '../../notifications/notification_look.dart';
import 'session_transitions.dart';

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
    this.floatingActionButton,
    this.showBack = false,
  });

  final String currentRoute;
  final Widget body;

  /// Optional screen action floating over the content (e.g. Home's
  /// "New Breeding").
  final Widget? floatingActionButton;

  /// ← instead of the menu (a page opened from a task).
  final bool showBack;

  @override
  Widget build(BuildContext context) {
    final farmId = context.select<FarmController, String?>(
      (c) => c.currentFarmId,
    );

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      appBar: AppBar(
        backgroundColor: AppColors.white,
        surfaceTintColor: AppColors.white,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: true,
        titleSpacing: 0,
        leading: showBack
            // Opened from a task: back where you came from.
            ? IconButton(
                key: const Key('appBarBack'),
                icon: const LucideIcon(
                  Lucide.arrowLeft,
                  color: AppColors.neutral700,
                ),
                tooltip: MaterialLocalizations.of(context).backButtonTooltip,
                onPressed: () => Navigator.of(context).maybePop(),
              )
            : Builder(
                builder: (context) => IconButton(
                  icon: const LucideIcon(
                    Lucide.menu,
                    color: AppColors.neutral700,
                  ),
                  onPressed: () => Scaffold.of(context).openDrawer(),
                ),
              ),
        title: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const HeaderLogoAnchor(child: AppLogo(size: 32, borderRadius: 8)),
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
      floatingActionButton: floatingActionButton,
    );
  }
}

class _NotificationBell extends StatelessWidget {
  const _NotificationBell();

  @override
  Widget build(BuildContext context) {
    // Phase 4 — real unread count from the Notification Center (replaces the
    // Phase 1 "near-farrowing + overdue gestations" placeholder heuristic).
    // The red badge: how many things need you (not how much news is unread).
    final count = context.select<NotificationController, int>(
      (c) => c.notifications.where(notificationToDo).length,
    );

    return Stack(
      alignment: Alignment.center,
      children: [
        IconButton(
          onPressed: () => openNotificationCenterSheet(context),
          icon: const LucideIcon(Lucide.bell, color: AppColors.neutral700),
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

  final LucideGlyph icon;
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
      icon: farmGlyph,
      labelKey: 'navHome',
      route: '/',
      subtitleKey: 'navDescBreeding',
      enabled: true,
    ),
    _NavDestination(
      icon: Lucide.piggyBank,
      labelKey: 'navSowBoarManagement',
      route: '/sow',
      subtitleKey: 'navDescSowsBoars',
      enabled: true,
    ),
    _NavDestination(
      icon: Lucide.calendar,
      labelKey: 'navCalendar',
      route: '/calendar',
      subtitleKey: 'navDescCalendar',
      enabled: true,
    ),
    _NavDestination(
      icon: Lucide.squareCheckBig,
      labelKey: 'navTasks',
      route: '/tasks',
      subtitleKey: 'navDescTasks',
      enabled: true,
    ),
    _NavDestination(
      icon: healthGlyph,
      // Nav label matches the page's own title ("Health Assessment") — the Caretaker
      // drawer uses the same key.
      labelKey: 'healthPageTitle',
      route: '/sow-condition',
      subtitleKey: 'navDescHealth',
      enabled: true,
    ),
    _NavDestination(
      icon: Lucide.syringe,
      labelKey: 'navCare',
      route: '/care',
      subtitleKey: 'navDescCare',
      enabled: true,
    ),
    _NavDestination(
      icon: Lucide.users,
      labelKey: 'navCaretaker',
      route: '/caretaker',
      subtitleKey: 'navDescCaretaker',
      // Owner-only — enabled state computed dynamically in _buildDrawerRow,
      // same as Settings below. Caretaker-side accounts never see this row
      // as enabled since the Caretaker-side experience is a separate,
      // deferred phase.
    ),
    _NavDestination(
      icon: Lucide.settings,
      labelKey: 'navSettings',
      route: '/settings',
      subtitleKey: 'navDescSettings',
    ),
  ];

  Future<void> _switch(String farmId) async {
    final overlay = Overlay.of(context, rootOverlay: true);
    final failed = context.tRead('couldNotSwitchFarms');
    try {
      await context.read<FarmController>().switchFarm(farmId);
      if (!mounted) return;
      Navigator.of(context).pop(); // close drawer; stay on the current screen
      showSnackIn(overlay, context.tRead('farmSwitched'));
    } catch (_) {
      showSnackIn(overlay, failed, tone: SnackTone.error);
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
    final enabled = (d.route == '/settings' || d.route == '/caretaker')
        ? isOwner
        : d.enabled;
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
    final overlay =
        Navigator.of(context).overlay?.context.findRenderObject() as RenderBox?;
    if (button == null || overlay == null) return;

    final position = RelativeRect.fromRect(
      Rect.fromPoints(
        button.localToGlobal(Offset.zero, ancestor: overlay),
        button.localToGlobal(
          button.size.bottomRight(Offset.zero),
          ancestor: overlay,
        ),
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
                // The current farm gets a check; the others a blank space (same as Web).
                f.id == currentFarmId
                    ? const LucideIcon(
                        Lucide.check,
                        size: 16,
                        color: AppColors.emerald600,
                      )
                    : const SizedBox(width: 16, height: 16),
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
              const LucideIcon(
                Lucide.plus,
                size: 16,
                color: AppColors.emerald600,
              ),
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
                    _DrawerAvatar(name: name),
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
          // Farm switcher — its own tinted band (distinct from both the
          // profile above and the nav list below), per the requested visual
          // hierarchy: Profile -> Farm Selector -> Navigation -> Logout.
          if (isOwner)
            Container(
              width: double.infinity,
              decoration: const BoxDecoration(
                color: AppColors.neutral50,
                border: Border(bottom: BorderSide(color: AppColors.neutral100)),
              ),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              child: _FarmSwitcherPill(
                key: _farmPillKey,
                label:
                    farm.currentFarm?.name ??
                    context.t('selectFarmPlaceholder'),
                expanded: _farmExpanded,
                onTap: () => _showFarmPicker(farm),
              ),
            ),

          Expanded(
            child: ListView(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14),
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

/// The signed-in user's initial in a solid emerald circle — mirrors Web
/// Sidebar.tsx's own user-avatar (`size-8 bg-emerald-600 text-white`), not
/// the app logo (the logo already appears in the top app bar).
class _DrawerAvatar extends StatelessWidget {
  const _DrawerAvatar({required this.name});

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

/// Mirrors Web Sidebar.tsx's `FarmSwitcher` button exactly: a white,
/// bordered box with a location pin, not a colored pill.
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
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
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
                label,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: AppColors.neutral700,
                ),
              ),
            ),
            AnimatedRotation(
              turns: expanded ? 0.5 : 0,
              duration: const Duration(milliseconds: 200),
              child: const LucideIcon(
                Lucide.chevronDown,
                size: 18,
                color: AppColors.neutral400,
              ),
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
          LucideIcon(destination.icon, size: 22, color: iconColor),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  context.t(destination.labelKey),
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w500,
                    color: textColor,
                  ),
                ),
                if (destination.subtitleKey != null) ...[
                  const SizedBox(height: 2),
                  Text(
                    context.t(destination.subtitleKey!),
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
      onTap: () {
        Navigator.of(context).pop();
        if (!active) context.go(destination.route);
      },
      child: content,
    );
  }
}
