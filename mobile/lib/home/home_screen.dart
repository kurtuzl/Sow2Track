
import 'package:flutter/material.dart';
import 'widgets/recovery_reminder.dart';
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
import '../shared/widgets/view_all_sows_button.dart';
import '../shared/widgets/highlight_frame.dart';
import '../tour/guided_tour.dart';

/// Home / Sow in Gestation — Figma `pages/Home.tsx`.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key, this.awaitingLaunch, this.focusSowId});

  /// From a heat check reminder: open Awaiting Check.
  final AwaitingNotificationLaunch? awaitingLaunch;

  /// From a Calendar card: just her card, in whichever list she's in.
  final String? focusSowId;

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

  /// Just this sow (from a Calendar card) — until "View all sows".
  late String? _focusSowId = widget.focusSowId;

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

  /// The sows marked just now (by a save) — followed to the list each is
  /// now in, where her card is outlined.
  DateTime _seenUpTo = DateTime.now();

  void _followMarks() {
    if (!mounted) return;
    final since = _seenUpTo;
    final fresh = [
      for (final e in JustDone.marks.value.entries)
        if (e.value.at.isAfter(since)) e.key,
    ];
    _seenUpTo = DateTime.now();
    if (_focusSowId != null) return;
    final c = context.read<BreedingController>();
    for (final key in fresh) {
      if (!key.startsWith('sow:')) continue;
      final place = _herPlace(c, key.substring(4));
      if (place == null) continue;
      if (place.view != _view || _fromReminder) {
        setState(() {
          _view = place.view;
          _fromReminder = false;
          _due = DueFilter.all;
        });
      }
      _showList();
      return;
    }
  }

  @override
  void dispose() {
    JustDone.marks.removeListener(_followMarks);
    super.dispose();
  }

  @override
  void initState() {
    super.initState();
    JustDone.marks.addListener(_followMarks);
    if (widget.awaitingLaunch != null) _openAwaiting();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<BreedingController>().load();
      // Fresh heat checks and who has each one.
      context.read<PregnancyCheckController?>()?.ensureLoaded(force: true);
      // A new account: the guided tour, once (old accounts never see it).
      showPhoneTourOnce(context, caretaker: false);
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

  /// The list [sowId] is in, and her tag — null once she's in none.
  ({GestationView view, String tag})? _herPlace(BreedingController c, String sowId) {
    for (final b in c.confirmedBreedings) {
      if (b.sowId == sowId) return (view: GestationView.gestation, tag: b.sowNumber);
    }
    for (final b in c.pendingBreedings) {
      if (b.sowId == sowId) {
        final redo = b.pregnancyStatus == Breeding.statusUnsuccessful;
        return (view: redo ? GestationView.rebreed : GestationView.awaiting, tag: b.sowNumber);
      }
    }
    for (final a in c.afterFarrowing) {
      if (a.sow.id == sowId) return (view: GestationView.after, tag: a.sow.tagId);
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final c = context.watch<BreedingController>();
    final focusId = _focusSowId;
    final her = focusId == null ? null : _herPlace(c, focusId);

    return AppScaffold(
      currentRoute: '/',
      // From the Calendar: ← goes back to it.
      showBack: widget.focusSowId != null,
      // "New Breeding" floats bottom-right — always reachable while scrolling.
      floatingActionButton: her != null
          ? null
          : FloatingActionButton.extended(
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
          physics: const AlwaysScrollableScrollPhysics(),
          padding: EdgeInsets.zero,
          children: [
            // Just her: her name, what this page is, and "View all sows".
            if (her != null)
              _FocusHeader(
                tag: her.tag,
                onViewAll: () => setState(() {
                  _view = her.view;
                  _due = DueFilter.all;
                  _fromReminder = false;
                  _focusSowId = null;
                }),
              )
            else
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
            // No phone and no recovery email saved: a gentle reminder.
            if (her == null) const RecoveryReminder(),
            Padding(
              key: _listKey,
              // Extra bottom space so the floating button never covers the
              // last card.
              padding: const EdgeInsets.fromLTRB(24, 24, 24, 96),
              child: _Body(
                controller: c,
                view: her?.view ?? _shownView(c),
                focusSowId: her == null ? null : focusId,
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
    this.focusSowId,
  });

  final AwaitingNotificationLaunch? highlight;
  final String? focusSowId;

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
      focusSowId: focusSowId,
    );
  }
}

/// From a Calendar card: "View all sows", her name, what this page is.
class _FocusHeader extends StatelessWidget {
  const _FocusHeader({required this.tag, required this.onViewAll});

  final String tag;
  final VoidCallback onViewAll;

  @override
  Widget build(BuildContext context) {
    return Container(
      key: const Key('gestationFocusHeader'),
      color: AppColors.white,
      padding: const EdgeInsets.fromLTRB(24, 16, 24, 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Align(
            alignment: Alignment.centerRight,
            child: ViewAllSowsButton(key: const Key('gestationViewAll'), onPressed: onViewAll),
          ),
          const SizedBox(height: 8),
          Text(
            tag,
            style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w700, color: AppColors.neutral900),
          ),
          const SizedBox(height: 4),
          Text(
            context.t('gestationPageSubtitle'),
            style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
          ),
        ],
      ),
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
