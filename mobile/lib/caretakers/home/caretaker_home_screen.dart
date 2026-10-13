import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/caretaker.dart';
import '../../shared/widgets/section_header.dart';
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
import '../../shared/widgets/manila_clock.dart';

/// Caretaker Home — a personalized dashboard that visually matches the Owner
/// Flutter Home (`home/home_screen.dart`): white app bar with branding + bell
/// (Notifications), white "Welcome back!" hero with bordered pastel stat
/// cards, then Sows in Gestation — this caretaker's ASSIGNED sows only
/// (`GET /api/breedings/mine`), or a "No Sows Assigned" empty state.
/// (Today's Summary, Upcoming Farrowing and Tasks Due were removed from Home;
/// tasks are on the Tasks screen.)
/// Sow Assignment alone makes the caretaker responsible for a sow's
/// gestation and farrowing, so "Farrowed" shows for every assigned sow; the
/// backend re-verifies the assignment on every submit. No Owner-only
/// elements (New Breeding, Awaiting Confirmation, Edit/Delete) appear here.
class CaretakerHomeScreen extends StatefulWidget {
  const CaretakerHomeScreen({super.key});

  @override
  State<CaretakerHomeScreen> createState() => _CaretakerHomeScreenState();
}

class _CaretakerHomeScreenState extends State<CaretakerHomeScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      // A not-yet-active caretaker has no farm to load data for — this
      // would just 404 (see NotJoinedFarmView, shown instead below).
      final isActive =
          context.read<MyCaretakerController>().record?.status == CaretakerStatus.active;
      if (!isActive) return;
      context.read<MyHomeController>().load();
      // Preload the caretaker's own tasks (used by the Tasks screen).
      context.read<MyTaskController>().load();
    });
  }

  @override
  Widget build(BuildContext context) {
    final myCaretaker = context.watch<MyCaretakerController>();
    final record = myCaretaker.record;
    final isActive = record?.status == CaretakerStatus.active;

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      appBar: const CaretakerAppBar(),
      drawer: const CaretakerDrawer(current: CaretakerDestination.home),
      body: isActive
          ? const _ActiveHome()
          : NotJoinedFarmView(caretakerId: record?.id),
    );
  }
}

class _ActiveHome extends StatelessWidget {
  const _ActiveHome();

  @override
  Widget build(BuildContext context) {
    final c = context.watch<MyHomeController>();

    return RefreshIndicator(
      onRefresh: () => Future.wait([
        c.load(silent: true),
        context.read<MyTaskController>().load(silent: true),
        // Picks up the Owner's switches (Care Planning, Decide Pregnancy).
        context.read<MyCaretakerController?>()?.refreshSilently() ?? Future.value(),
      ]),
      child: ListView(
        padding: EdgeInsets.zero,
        children: [
          // Only the header's clock ticks — the cards below never rebuild
          // for it (a whole-screen rebuild every second left ghost frames).
          ManilaClock(builder: (_, now) => CaretakerHero(now: now, controller: c)),
          Padding(
            padding: const EdgeInsets.all(24),
            child: _Body(controller: c),
          ),
        ],
      ),
    );
  }
}

class _Body extends StatefulWidget {
  const _Body({required this.controller});

  final MyHomeController controller;

  @override
  State<_Body> createState() => _BodyState();
}

/// Sows in Gestation | Awaiting Check — the caretaker's own sows. Awaiting
/// Check gets a dot when a heat check is due now or missed, and opens first
/// while one is due.
class _BodyState extends State<_Body> {
  bool? _awaiting;

  /// Sows in Gestation: 'all' / 'mine' (they record it) / 'owner' — same
  /// chips as the Owner's.
  String _farrowFilter = 'all';

  MyHomeController get c => widget.controller;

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
      return const {'first-due', 'second-due', 'first-missed', 'second-missed'}.contains(phase);
    });
    final showAwaiting = waiting.isNotEmpty && (_awaiting ?? needsCheck);

    Widget tab(bool awaiting, String label, int count, {bool dot = false}) {
      final on = showAwaiting == awaiting;
      return Expanded(
        child: InkWell(
          key: Key(awaiting ? 'homeTabAwaiting' : 'homeTabGestation'),
          onTap: () => setState(() => _awaiting = awaiting),
          borderRadius: BorderRadius.circular(12),
          child: Container(
            padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 8),
            decoration: BoxDecoration(
              color: on ? AppColors.emerald600 : AppColors.white,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: on ? AppColors.emerald600 : AppColors.neutral200),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Flexible(
                  child: Text(
                    '$label ($count)',
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: on ? AppColors.white : AppColors.neutral700,
                    ),
                  ),
                ),
                if (dot) ...[
                  const SizedBox(width: 6),
                  Container(
                    key: const Key('homeAwaitingDot'),
                    width: 8,
                    height: 8,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: on ? AppColors.white : AppColors.amber500,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      );
    }

    // Personalized dashboard: the stat cards (hero), then their sows — in
    // gestation, or waiting for the pregnancy check — scoped server-side to
    // this caretaker's own ASSIGNED sows (`/api/*/mine`). Tasks live on the
    // Tasks screen (drawer).
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (sowsFailed)
          _ErrorBox(
            message: c.error ?? context.t('couldNotLoadMyHome'),
            onRetry: c.load,
          )
        else ...[
          if (waiting.isNotEmpty) ...[
            Row(
              children: [
                tab(false, context.t('sowsInGestation'), confirmed.length),
                const SizedBox(width: 8),
                tab(true, context.t('awaitingCheckGroup'), waiting.length, dot: needsCheck),
              ],
            ),
            const SizedBox(height: 16),
          ] else ...[
            SectionHeader(context.t('sowsInGestation')),
            const SizedBox(height: 12),
          ],
          if (showAwaiting)
            for (final breeding in waiting) ...[
              CaretakerPregnancyCheckCard(breeding: breeding),
              const SizedBox(height: 12),
            ]
          else if (confirmed.isEmpty)
            const _EmptyAssignedSows()
          else ...[
            Builder(builder: (context) {
              final me = context.watch<MyCaretakerController?>()?.record?.id;
              bool mine(Breeding b) => me != null && b.farrowingCaretakerId == me;
              final mineCount = confirmed.where(mine).length;
              final shown = [
                for (final b in confirmed)
                  if (_farrowFilter == 'all' || (_farrowFilter == 'mine') == mine(b)) b,
              ];
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Wrap(
                    key: const Key('caretakerFarrowFilter'),
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final (key, label) in [
                        ('all', '${context.t('filterAll')} (${confirmed.length})'),
                        ('mine', context.t('youRecordGroup', {'n': mineCount})),
                        ('owner', context.t('ownerRecordsGroup', {'n': confirmed.length - mineCount})),
                      ])
                        ChoiceChip(
                          key: Key('caretakerFarrowFilter-$key'),
                          label: Text(label),
                          selected: _farrowFilter == key,
                          showCheckmark: false,
                          selectedColor: AppColors.emerald600,
                          labelStyle: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: _farrowFilter == key ? AppColors.white : AppColors.neutral700,
                          ),
                          onSelected: (_) => setState(() => _farrowFilter = key),
                        ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  for (final breeding in shown) ...[
                    CaretakerGestationCard(
                      breeding: breeding,
                      daysRemaining: c.daysRemaining(breeding),
                      gestationDay: c.gestationDay(breeding),
                      progressPercent: c.progressPercent(breeding),
                      latestAssessment: c.latestAssessment(breeding.id),
                      onFarrowed: () => _openFarrowing(context, breeding),
                    ),
                    const SizedBox(height: 12),
                  ],
                ],
              );
            }),
          ],
        ],
      ],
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
          const Icon(Icons.savings_rounded, size: 64, color: AppColors.neutral300),
          const SizedBox(height: 16),
          Text(
            context.t('noSowsAssignedTitle'),
            style: const TextStyle(
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            context.t('noSowsAssignedDesc'),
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
            OutlinedButton(onPressed: onRetry, child: Text(context.t('tryAgain'))),
          ],
        ),
      ),
    );
  }
}
