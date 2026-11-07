import 'dart:async';

import 'package:flutter/material.dart';
import '../../shared/widgets/rise_in.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/caretaker.dart';
import '../../home/widgets/gestation_lists.dart';
import '../../state/my_caretaker_controller.dart';
import '../../core/pregnancy_check.dart';
import '../../state/pregnancy_check_controller.dart';
import '../../state/my_home_controller.dart';
import '../../state/my_task_controller.dart';
import '../widgets/not_joined_farm_view.dart';
import 'widgets/caretaker_app_bar.dart';
import 'widgets/caretaker_drawer.dart';
import 'widgets/caretaker_farrowing_result_sheet.dart';
import 'widgets/caretaker_gestation_card.dart';
import 'widgets/caretaker_pregnancy_check_card.dart';
import 'widgets/caretaker_hero.dart';
import '../../home/widgets/after_farrowing_card.dart';
import '../../shared/widgets/manila_clock.dart';
import '../../core/home_focus.dart';
import '../../shared/widgets/highlight_frame.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../tour/guided_tour.dart';

/// Caretaker Home — a personalized dashboard that visually matches the Owner
/// Flutter Home (`home/home_screen.dart`): white app bar with branding + bell
/// (Notifications), white "Welcome back!" hero with bordered pastel stat
/// cards, then the farm's sows (`GET /api/breedings/mine`) in the same four
/// views as the Owner's: In Gestation, Awaiting Check, Needs Rebreeding and
/// After Farrowing. Every caretaker sees every sow; Needs Rebreeding and
/// After Farrowing are view only (breeding and weaning are the Owner's).
/// "Farrowed" works only for the farrowings the Owner gave them.
class CaretakerHomeScreen extends StatefulWidget {
  const CaretakerHomeScreen({super.key});

  @override
  State<CaretakerHomeScreen> createState() => _CaretakerHomeScreenState();
}

class _CaretakerHomeScreenState extends State<CaretakerHomeScreen> {
  bool _tourAsked = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      // A not-yet-active caretaker has no farm to load data for — this
      // would just 404 (see NotJoinedFarmView, shown instead below).
      final isActive =
          context.read<MyCaretakerController>().record?.status ==
          CaretakerStatus.active;
      if (!isActive) return;
      context.read<MyHomeController>().load();
      // Preload the caretaker's own tasks (used by the Tasks screen).
      context.read<MyTaskController>().load();
      // Fresh heat checks and who has each one (the Owner may have changed it).
      context.read<MyPregnancyCheckController?>()?.ensureLoaded(force: true);
    });
  }

  @override
  Widget build(BuildContext context) {
    final myCaretaker = context.watch<MyCaretakerController>();
    final record = myCaretaker.record;
    final isActive = record?.status == CaretakerStatus.active;
    // On a farm (not still waiting for one): the guided tour, once, for a
    // new account.
    if (isActive && !_tourAsked) {
      _tourAsked = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) showPhoneTourOnce(context, caretaker: true);
      });
    }

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      appBar: const CaretakerAppBar(),
      drawer: const CaretakerDrawer(current: CaretakerDestination.home),
      body: isActive
          ? const _ActiveHome()
          : const NotJoinedHomePreview(),
    );
  }
}

class _ActiveHome extends StatefulWidget {
  const _ActiveHome();

  @override
  State<_ActiveHome> createState() => _ActiveHomeState();
}

class _ActiveHomeState extends State<_ActiveHome> {
  /// The stat cards' Near Farrowing / Overdue filter (same as the Owner's).
  DueFilter _due = DueFilter.all;

  /// Set when a stat card is tapped: the list switches to In Gestation.
  int _statTaps = 0;

  /// The lists below the header — a stat card scrolls them into view.
  final _listKey = GlobalKey();

  void _onStat(DueFilter tapped) {
    setState(() {
      _due = tapped == DueFilter.all || tapped == _due ? DueFilter.all : tapped;
      _statTaps++;
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final listContext = _listKey.currentContext;
      if (listContext == null || !listContext.mounted) return;
      Scrollable.ensureVisible(
        listContext,
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeOut,
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    final c = context.watch<MyHomeController>();

    return RefreshIndicator(
      onRefresh: () => Future.wait([
        c.load(silent: true),
        context.read<MyTaskController>().load(silent: true),
        context.read<MyPregnancyCheckController?>()?.ensureLoaded(force: true) ?? Future.value(),
        // Picks up the Owner's switches (Care Planning, Decide Pregnancy).
        context.read<MyCaretakerController?>()?.refreshSilently() ??
            Future.value(),
      ]),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.zero,
        children: [
          // Only the header's clock ticks — the cards below never rebuild
          // for it (a whole-screen rebuild every second left ghost frames).
          ManilaClock(
            builder: (_, now) => CaretakerHero(
              now: now,
              controller: c,
              dueFilter: _due,
              onStat: _onStat,
            ),
          ),
          Padding(
            key: _listKey,
            padding: const EdgeInsets.all(24),
            child: _Body(
              controller: c,
              dueFilter: _due,
              statTaps: _statTaps,
              onDueFilterChanged: (d) => setState(() => _due = d),
            ),
          ),
        ],
      ),
    );
  }
}

class _Body extends StatefulWidget {
  const _Body({
    required this.controller,
    required this.dueFilter,
    required this.statTaps,
    required this.onDueFilterChanged,
  });

  final MyHomeController controller;
  final DueFilter dueFilter;

  /// Goes up on each stat card tap — the list shows In Gestation then.
  final int statTaps;
  final ValueChanged<DueFilter> onDueFilterChanged;

  @override
  State<_Body> createState() => _BodyState();
}

/// In Gestation | Awaiting Check | Needs Rebreeding | After Farrowing — the
/// farm's sows. Awaiting Check gets a dot when a heat check is due now or
/// missed, and opens first while one is due.
class _BodyState extends State<_Body> {
  /// 'gestation' / 'awaiting' / 'rebreed' / 'after'; null = the default.
  String? _view;

  /// Sows in Gestation: 'all' / 'mine' (they farrow her) / 'owner' /
  /// 'others' (another caretaker) — same chips as the Owner's.
  String _farrowFilter = 'all';

  MyHomeController get c => widget.controller;

  /// "View all sows" from a heat check task: Awaiting Check, her card
  /// outlined.
  HomeFocusRequest? _highlight;

  @override
  void initState() {
    super.initState();
    caretakerHomeFocus.addListener(_onFocus);
    WidgetsBinding.instance.addPostFrameCallback((_) => _onFocus());
  }

  @override
  void dispose() {
    caretakerHomeFocus.removeListener(_onFocus);
    super.dispose();
  }

  void _onFocus() {
    final request = caretakerHomeFocus.value;
    if (request == null || !mounted) return;
    caretakerHomeFocus.value = null;
    // Never come back to Home with the menu open.
    Scaffold.maybeOf(context)?.closeDrawer();
    setState(() {
      _view = 'awaiting';
      _highlight = request;
    });
  }

  @override
  void didUpdateWidget(_Body oldWidget) {
    super.didUpdateWidget(oldWidget);
    // A stat card filters In Gestation, so show it.
    if (widget.statTaps != oldWidget.statTaps) _view = 'gestation';
  }

  Future<void> _openFarrowing(BuildContext context, Breeding breeding) =>
      openCaretakerFarrowingResultSheet(context, breeding);

  @override
  Widget build(BuildContext context) {
    if (!c.initialised && c.status == MyHomeLoadStatus.loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 48),
        child: Center(child: CircularProgressIndicator()),
      );
    }

    final confirmed = c.confirmedBreedings;
    final waiting = c.waitingBreedings;
    final sowsFailed = !c.initialised && c.status == MyHomeLoadStatus.error;
    final checks = watchPregnancyChecks<MyPregnancyCheckController>(context);
    final today = todayString();
    // A check due now or missed on one of their sows.
    final needsCheck = waiting.any((b) {
      final phase = statusOfChecks(
        b.breedingDate,
        attemptChecks(checks?.checks ?? const [], b.id, b.breedingDate),
        today,
      ).phase;
      return const {
        'first-due',
        'second-due',
        'first-missed',
        'second-missed',
      }.contains(phase);
    });
    final rebreed = c.needsRebreedingBreedings;
    final after = c.afterFarrowing;
    final view =
        _view ?? (waiting.isNotEmpty && needsCheck ? 'awaiting' : 'gestation');
    final showAwaiting = view == 'awaiting';
    final me = context.watch<MyCaretakerController?>()?.record?.id;

    // The stat cards (hero), then the farm's sows in four views. Tasks live
    // on the Tasks screen (drawer).
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (sowsFailed)
          _ErrorBox(
            message: c.error ?? context.t('couldNotLoadMyHome'),
            onRetry: c.load,
          )
        else ...[
          // One switch, same as the Owner's (and Health): a dot and a count.
          // Awaiting Check gets a small amber dot when a heat check is due now.
          ...[
            Container(
              key: const Key('caretakerViewTabs'),
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(
                color: AppColors.neutral100,
                borderRadius: BorderRadius.circular(12),
              ),
              child: IntrinsicHeight(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Expanded(
                      child: GestationViewTab(
                        key: const Key('homeTabGestation'),
                        label: context.t('inGestation'),
                        count: confirmed.length,
                        dot: AppColors.emerald600,
                        active: view == 'gestation',
                        onTap: () => setState(() => _view = 'gestation'),
                      ),
                    ),
                    Expanded(
                      child: GestationViewTab(
                        key: const Key('homeTabAwaiting'),
                        label: context.t('awaitingCheckGroup'),
                        count: waiting.length,
                        dot: AppColors.amber500,
                        active: showAwaiting,
                        alert: needsCheck,
                        alertKey: const Key('homeAwaitingDot'),
                        onTap: () => setState(() => _view = 'awaiting'),
                      ),
                    ),
                    Expanded(
                      child: GestationViewTab(
                        key: const Key('homeTabRebreed'),
                        label: context.t('needsRebreedingGroup'),
                        count: rebreed.length,
                        dot: AppColors.red500,
                        active: view == 'rebreed',
                        onTap: () => setState(() => _view = 'rebreed'),
                      ),
                    ),
                    Expanded(
                      child: GestationViewTab(
                        key: const Key('homeTabAfter'),
                        label: context.t('afterFarrowingPhase'),
                        count: after.length,
                        dot: AppColors.pink500,
                        active: view == 'after',
                        onTap: () => setState(() => _view = 'after'),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 16),
          ],
          // Switching tabs: the new tab's content rises in (core/motion.dart).
          RiseIn(key: ValueKey(view), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (view == 'rebreed') ...[
            _Hint(context.t('caretakerRebreedHint')),
            if (rebreed.isEmpty) _EmptyNote(context.t('awaitingGroupEmpty')),
            for (final (i, breeding) in rebreed.indexed)
              RiseIn(delay: listStep(i), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              _RebreedCard(breeding: breeding),
              const SizedBox(height: 12),
              ])),
          ] else if (view == 'after') ...[
            _Hint(context.t('caretakerAfHint')),
            if (after.isEmpty) _EmptyNote(context.t('afEmpty')),
            for (final (i, a) in after.indexed)
              RiseIn(delay: listStep(i), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              AfterFarrowingCard(
                breeding: a.breeding,
                sow: a.sow,
                readOnly: true,
                caretakerRecords: true,
                caredBy: _farrowerName(context, a.breeding, me),
              ),
              const SizedBox(height: 12),
              ])),
          ] else if (showAwaiting && waiting.isEmpty)
            _EmptyNote(context.t('awaitingGroupEmpty'))
          else if (showAwaiting)
            for (final (i, breeding) in waiting.indexed)
              RiseIn(delay: listStep(i), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              HighlightFrame(
                key: breeding.sowId == _highlight?.sowId ? ObjectKey(_highlight) : null,
                on: breeding.sowId == _highlight?.sowId,
                child: CaretakerPregnancyCheckCard(breeding: breeding),
              ),
              const SizedBox(height: 12),
              ]))
          else if (confirmed.isEmpty)
            const _EmptyAssignedSows()
          else ...[
            Builder(
              builder: (context) {
                // Who farrows her: 'mine', 'owner' or 'others'.
                String who(Breeding b) => b.farrowingCaretakerId == null
                    ? 'owner'
                    : b.farrowingCaretakerId == me
                    ? 'mine'
                    : 'others';
                int count(String key) =>
                    confirmed.where((b) => who(b) == key).length;
                final due = widget.dueFilter;
                final shown = [
                  for (final b in confirmed)
                    if ((_farrowFilter == 'all' || who(b) == _farrowFilter) &&
                        switch (due) {
                          DueFilter.all => true,
                          DueFilter.near =>
                            c.daysRemaining(b) >= 0 && c.daysRemaining(b) <= 7,
                          DueFilter.overdue => c.daysRemaining(b) < 0,
                        })
                      b,
                ];
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // Who farrows — same scrolling chip row as the Owner's.
                    WhoFarrowsChipRow(
                      key: const Key('caretakerFarrowFilter'),
                      chips: [
                        for (final (key, label) in [
                          (
                            'all',
                            '${context.t('filterAll')} (${confirmed.length})',
                          ),
                          (
                            'mine',
                            context.t('youRecordGroup', {'n': count('mine')}),
                          ),
                          (
                            'owner',
                            context.t('ownerFarrowGroup', {
                              'n': count('owner'),
                            }),
                          ),
                          // Always shown, even at 0 (like the Owner's chips).
                          (
                            'others',
                            context.t('otherCaretakersFarrowGroup', {
                              'n': count('others'),
                            }),
                          ),
                        ])
                          SoftFilterChip(
                            key: Key('caretakerFarrowFilter-$key'),
                            label: label,
                            active: _farrowFilter == key,
                            onTap: () => setState(() => _farrowFilter = key),
                          ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    // From a stat card: say what's shown, with a way back.
                    if (due != DueFilter.all) ...[
                      Wrap(
                        key: const Key('dueFilterNote'),
                        crossAxisAlignment: WrapCrossAlignment.center,
                        spacing: 8,
                        children: [
                          Text(
                            context.t(
                              due == DueFilter.near
                                  ? 'showingNearFarrowing'
                                  : 'showingOverdue',
                            ),
                            style: const TextStyle(
                              fontSize: 13,
                              color: AppColors.neutral600,
                            ),
                          ),
                          GestureDetector(
                            key: const Key('dueFilterClear'),
                            onTap: () =>
                                widget.onDueFilterChanged(DueFilter.all),
                            child: Text(
                              context.t('showAllSows'),
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                                color: AppColors.emerald700,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                    ],
                    if (shown.isEmpty)
                      Container(
                        padding: const EdgeInsets.symmetric(
                          vertical: 24,
                          horizontal: 16,
                        ),
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: AppColors.neutral200),
                        ),
                        child: Text(
                          context.t('awaitingGroupEmpty'),
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            fontSize: 14,
                            color: AppColors.neutral500,
                          ),
                        ),
                      ),
                    for (final (i, breeding) in shown.indexed)
                      RiseIn(delay: listStep(i), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                      CaretakerGestationCard(
                        breeding: breeding,
                        daysRemaining: c.daysRemaining(breeding),
                        gestationDay: c.gestationDay(breeding),
                        progressPercent: c.progressPercent(breeding),
                        latestAssessment: c.latestAssessment(breeding.id),
                        onFarrowed: () => _openFarrowing(context, breeding),
                      ),
                      const SizedBox(height: 12),
                      ])),
                  ],
                );
              },
            ),
          ],
          ])),
        ],
      ],
    );
  }
}

/// Who farrowed her, as the caretaker sees it: "You", the caretaker who
/// recorded it or was given it, else the farm owner.
String _farrowerName(BuildContext context, Breeding b, String? me) {
  if (me != null && b.farrowingCaretakerId == me) return context.t('heatWhoNobody');
  final by = b.farrowedBy;
  if (by != null && by.role == 'Caretaker' && by.name.isNotEmpty) return by.name;
  return b.farrowingCaretakerName ?? context.t('heatWhoOwner');
}

/// A short line under the tabs saying what the view is for.
class _Hint extends StatelessWidget {
  const _Hint(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: Text(
      text,
      style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
    ),
  );
}

class _EmptyNote extends StatelessWidget {
  const _EmptyNote(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(vertical: 24, horizontal: 16),
    decoration: BoxDecoration(
      borderRadius: BorderRadius.circular(16),
      border: Border.all(color: AppColors.neutral200),
    ),
    child: Text(
      text,
      textAlign: TextAlign.center,
      style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
    ),
  );
}

/// Needs Rebreeding, view only: her number, breed, and when she was bred.
/// The Owner records the new breeding.
class _RebreedCard extends StatelessWidget {
  const _RebreedCard({required this.breeding});

  final Breeding breeding;

  @override
  Widget build(BuildContext context) {
    return Container(
      key: Key('caretakerRebreedCard-${breeding.id}'),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(height: 4, color: AppColors.red500),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  breeding.sowNumber,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w600,
                    color: AppColors.neutral900,
                  ),
                ),
                Text(
                  breeding.breed.isEmpty ? '—' : breeding.breed,
                  style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
                ),
                const SizedBox(height: 8),
                Text(
                  context.t('caretakerRebreedBred', {
                    'date': context.fmtDate(breeding.breedingDate),
                  }),
                  style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w500,
                    color: AppColors.red700,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _EmptyAssignedSows extends StatelessWidget {
  const _EmptyAssignedSows();

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(vertical: 48, horizontal: 16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Column(
        children: [
          const LucideIcon(
            Lucide.piggyBank,
            size: 64,
            color: AppColors.neutral300,
          ),
          const SizedBox(height: 16),
          Text(
            context.t('noGestationTitle'),
            style: const TextStyle(
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            context.t('noGestationDesc'),
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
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
    return Padding(
      padding: const EdgeInsets.all(24),
      child: Container(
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
            OutlinedButton(
              onPressed: onRetry,
              child: Text(context.t('tryAgain')),
            ),
          ],
        ),
      ),
    );
  }
}
