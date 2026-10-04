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
import '../../state/my_home_controller.dart';
import '../widgets/not_joined_farm_view.dart';
import 'widgets/caretaker_app_bar.dart';
import 'widgets/caretaker_drawer.dart';
import 'widgets/caretaker_farrowing_result_sheet.dart';
import 'widgets/caretaker_gestation_card.dart';
import 'widgets/caretaker_hero.dart';

/// Caretaker Home / "My Assigned Sows" — visually matches the current Owner
/// Flutter Home (`home/home_screen.dart`): white app bar with branding + bell,
/// white "Welcome back!" hero with bordered pastel stat cards, same sow-card
/// and empty-state styling. No Owner-only elements (New Breeding button,
/// Awaiting Confirmation section, per-card Edit/Delete/Assigned-to, nav
/// drawer) appear anywhere on this screen. Requirement 18 — the "Farrowed"
/// action always shows on every card here, since `MyHomeController` only
/// ever loads breedings for this caretaker's own assigned sows
/// (`GET /api/breedings/mine`) in the first place; there is no separate
/// access flag to check anymore. The backend independently re-verifies the
/// sow assignment on every submit regardless.
class CaretakerHomeScreen extends StatefulWidget {
  const CaretakerHomeScreen({super.key});

  @override
  State<CaretakerHomeScreen> createState() => _CaretakerHomeScreenState();
}

class _CaretakerHomeScreenState extends State<CaretakerHomeScreen> {
  late final Timer _clock;
  DateTime _now = nowInManila();

  @override
  void initState() {
    super.initState();
    _clock = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() => _now = nowInManila());
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      // A not-yet-active caretaker has no farm to load data for — this
      // would just 404 (see NotJoinedFarmView, shown instead below).
      final isActive =
          context.read<MyCaretakerController>().record?.status == CaretakerStatus.active;
      if (isActive) context.read<MyHomeController>().load();
    });
  }

  @override
  void dispose() {
    _clock.cancel();
    super.dispose();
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
          ? _ActiveHome(now: _now)
          : NotJoinedFarmView(caretakerId: record?.id),
    );
  }
}

class _ActiveHome extends StatelessWidget {
  const _ActiveHome({required this.now});

  final DateTime now;

  @override
  Widget build(BuildContext context) {
    final c = context.watch<MyHomeController>();

    return RefreshIndicator(
      onRefresh: () => c.load(silent: true),
      child: ListView(
        padding: EdgeInsets.zero,
        children: [
          CaretakerHero(now: now, controller: c),
          Padding(
            padding: const EdgeInsets.all(24),
            child: _Body(controller: c),
          ),
        ],
      ),
    );
  }
}

class _Body extends StatelessWidget {
  const _Body({required this.controller});

  final MyHomeController controller;

  Future<void> _openFarrowing(BuildContext context, Breeding breeding) =>
      openCaretakerFarrowingResultSheet(context, breeding);

  @override
  Widget build(BuildContext context) {
    final c = controller;
    // Phase 4 — the signed-in caretaker's own Farrowing permission; see
    // CaretakerGestationCard's own doc comment for why assignment alone (the
    // only thing that gated this card's existence before Phase 4) is no
    // longer sufficient.
    final canRecordFarrowing =
        context.watch<MyCaretakerController>().record?.canRecordFarrowing ?? false;

    if (!c.initialised && c.status == MyHomeLoadStatus.loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 48),
        child: Center(child: CircularProgressIndicator()),
      );
    }

    if (!c.initialised && c.status == MyHomeLoadStatus.error) {
      return _ErrorBox(
        message: c.error ?? context.t('couldNotLoadMyHome'),
        onRetry: c.load,
      );
    }

    final confirmed = c.confirmedBreedings;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _TodaySummary(controller: c),
        const SizedBox(height: 20),
        SectionHeader(context.t('myAssignedSowsTitle')),
        const SizedBox(height: 12),
        if (confirmed.isEmpty)
          const _EmptyAssignedSows()
        else
          for (final breeding in confirmed) ...[
            CaretakerGestationCard(
              breeding: breeding,
              daysRemaining: c.daysRemaining(breeding),
              gestationDay: c.gestationDay(breeding),
              progressPercent: c.progressPercent(breeding),
              latestAssessment: c.latestAssessment(breeding.id),
              canRecordFarrowing: canRecordFarrowing,
              onFarrowed: () => _openFarrowing(context, breeding),
            ),
            const SizedBox(height: 12),
          ],
      ],
    );
  }
}

class _TodaySummary extends StatelessWidget {
  const _TodaySummary({required this.controller});

  final MyHomeController controller;

  @override
  Widget build(BuildContext context) {
    final highRisk = controller.highRiskCount;
    final needsAssessment = controller.notYetAssessedCount;

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [AppColors.amber50, AppColors.orange50],
        ),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.amber200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.error_rounded, size: 20, color: AppColors.amber700),
              const SizedBox(width: 8),
              Text(
                context.t('todaysSummaryTitle'),
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w600,
                  color: AppColors.amber900,
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            highRisk > 0
                ? context.t('sowsNeedAttentionMessage', {'n': highRisk})
                : context.t('allSowsStableMessage'),
            style: TextStyle(
              fontSize: 14,
              fontWeight: highRisk > 0 ? FontWeight.w500 : FontWeight.w400,
              color: highRisk > 0 ? AppColors.red700 : AppColors.emerald700,
            ),
          ),
          if (needsAssessment > 0) ...[
            const SizedBox(height: 2),
            Text(
              context.t('sowsNotYetAssessedMessage', {'n': needsAssessment}),
              style: const TextStyle(fontSize: 14, color: AppColors.amber700),
            ),
          ],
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
