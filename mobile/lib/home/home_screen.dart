
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../breeding/sheets/create_breeding_sheet.dart';
import '../core/app_colors.dart';
import '../i18n/t.dart';
import '../shared/widgets/app_scaffold.dart';
import '../models/breeding.dart';
import '../models/notification.dart';
import '../state/breeding_controller.dart';
import '../state/pregnancy_check_controller.dart';
import 'widgets/gestation_lists.dart';
import 'widgets/home_hero.dart';
import '../shared/widgets/manila_clock.dart';
import '../shared/widgets/lucide_icons.dart';

/// Home / Sow in Gestation — Figma `pages/Home.tsx`.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key, this.awaitingLaunch});

  /// From a heat check reminder: open Awaiting Check.
  final AwaitingNotificationLaunch? awaitingLaunch;

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  // Which list shows, and the stat cards' Near Farrowing / Overdue filter.
  GestationView _view = GestationView.gestation;
  DueFilter _due = DueFilter.all;

  /// Opened by a reminder (not picked): Awaiting Check falls back to Needs
  /// Rebreeding when only that waits.
  bool _fromReminder = false;

  /// The lists below the header — a stat card scrolls them into view.
  final _listKey = GlobalKey();

  void _onStat(DueFilter tapped) {
    setState(() {
      _view = GestationView.gestation;
      _fromReminder = false;
      _due = tapped == DueFilter.all || tapped == _due ? DueFilter.all : tapped;
    });
    _showList();
  }

  /// Scrolls the lists up into view, so the change is seen on a phone.
  void _showList() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final listContext = _listKey.currentContext;
      if (listContext == null || !listContext.mounted) return;
      Scrollable.ensureVisible(listContext, duration: const Duration(milliseconds: 300), curve: Curves.easeOut);
    });
  }

  /// "View all sows" from a heat check task: her card, outlined.
  AwaitingNotificationLaunch? _highlight;

  void _openAwaiting() {
    final launch = widget.awaitingLaunch;
    if (launch?.highlightSowId != null) _highlight = launch;
    _view = GestationView.awaiting;
    _due = DueFilter.all;
    _fromReminder = true;
    _showList();
  }

  @override
  void didUpdateWidget(HomeScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.awaitingLaunch != null && widget.awaitingLaunch != oldWidget.awaitingLaunch) {
      setState(_openAwaiting);
    }
  }

  @override
  void initState() {
    super.initState();
    if (widget.awaitingLaunch != null) _openAwaiting();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<BreedingController>().load();
      // Fresh heat checks and who has each one.
      context.read<PregnancyCheckController?>()?.ensureLoaded(force: true);
    });
  }

  /// A reminder's Awaiting Check, when only a breeding to redo waits,
  /// shows Needs Rebreeding instead of an empty list (same as Web).
  GestationView _shownView(BreedingController c) {
    if (!_fromReminder || _view != GestationView.awaiting) return _view;
    final pending = c.pendingBreedings;
    final waiting = pending.any((b) => b.pregnancyStatus != Breeding.statusUnsuccessful);
    final redo = pending.any((b) => b.pregnancyStatus == Breeding.statusUnsuccessful);
    return !waiting && redo ? GestationView.rebreed : _view;
  }

  @override
  Widget build(BuildContext context) {
    final c = context.watch<BreedingController>();

    return AppScaffold(
      currentRoute: '/',
      // "New Breeding" floats bottom-right — always reachable while scrolling.
      floatingActionButton: FloatingActionButton.extended(
        key: const Key('newBreedingFab'),
        onPressed: () => openCreateBreedingSheet(context),
        backgroundColor: AppColors.emerald600,
        foregroundColor: AppColors.white,
        icon: const LucideIcon(Lucide.plus),
        label: Text(context.t('newBreeding')),
      ),
      body: RefreshIndicator(
        onRefresh: () => Future.wait([
          c.load(),
          context.read<PregnancyCheckController?>()?.ensureLoaded(force: true) ?? Future.value(),
        ]),
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            // Only the header's clock ticks, not the whole screen.
            ManilaClock(
              builder: (_, now) => HomeHero(
                now: now,
                dueFilter: _view == GestationView.gestation ? _due : DueFilter.all,
                onStat: _onStat,
                afterActive: _view == GestationView.after,
                onAfterFarrowing: () => setState(() {
                  _view = GestationView.after;
                  _fromReminder = false;
                  _due = DueFilter.all;
                }),
              ),
            ),
            Padding(
              key: _listKey,
              // Extra bottom space so the floating button never covers the
              // last card.
              padding: const EdgeInsets.fromLTRB(24, 24, 24, 96),
              child: _Body(
                controller: c,
                view: _shownView(c),
                onViewChanged: (v) => setState(() {
                  _view = v;
                  _fromReminder = false;
                  if (v != GestationView.gestation) _due = DueFilter.all;
                }),
                dueFilter: _due,
                onDueFilterChanged: (d) => setState(() => _due = d),
                highlight: _highlight,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Body extends StatelessWidget {
  const _Body({
    required this.controller,
    required this.view,
    required this.onViewChanged,
    required this.dueFilter,
    required this.onDueFilterChanged,
    this.highlight,
  });

  final AwaitingNotificationLaunch? highlight;

  final BreedingController controller;
  final GestationView view;
  final ValueChanged<GestationView> onViewChanged;
  final DueFilter dueFilter;
  final ValueChanged<DueFilter> onDueFilterChanged;

  @override
  Widget build(BuildContext context) {
    final c = controller;

    if (c.loading && !c.initialised) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 48),
        child: Center(child: CircularProgressIndicator()),
      );
    }

    if (c.error != null && !c.initialised) {
      return _ErrorBox(message: c.error!, onRetry: c.load);
    }

    final pending = c.pendingBreedings;
    final confirmed = c.confirmedBreedings;

    // Tabs: Sows in Gestation | Awaiting Confirmation (same as Web).
    // The "Farrowed" section was removed to match the Web change: Home
    // shows only active/confirmed gestations. Once a farrowing is recorded
    // the breeding is `completed` and simply drops off this list; the
    // result will surface in Sow Details → Reproductive History.
    // `BreedingController.farrowedBreedings`, `farrowed_card.dart` and
    // `farrowing_record_sheet.dart` are kept for that future screen.
    return GestationLists(
      pending: pending,
      confirmed: confirmed,
      view: view,
      onViewChanged: onViewChanged,
      dueFilter: dueFilter,
      onDueFilterChanged: onDueFilterChanged,
      highlight: highlight,
    );
  }
}

class _ErrorBox extends StatelessWidget {
  const _ErrorBox({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.red50,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.red200),
      ),
      child: Column(
        children: [
          Text(
            message,
            textAlign: TextAlign.center,
            style: const TextStyle(color: AppColors.red700),
          ),
          const SizedBox(height: 12),
          OutlinedButton(onPressed: onRetry, child: Text(context.t('tryAgain'))),
        ],
      ),
    );
  }
}
