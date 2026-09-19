import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../state/my_home_controller.dart';
import 'widgets/caretaker_gestation_card.dart';

/// Caretaker Home / "My Assigned Sows" — Figma `pages/Home.tsx`'s caretaker
/// branch. The Figma emerald-gradient hero is the visual source of truth
/// (deliberately NOT the Owner Flutter Home's white-card style — see the
/// Phase 2 UI fidelity decision). No Owner-only elements (New Breeding
/// button, Awaiting Confirmation section, per-card Edit/Delete/Assigned-to/
/// Farrowed) appear anywhere on this screen.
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
      context.read<MyHomeController>().load();
    });
  }

  @override
  void dispose() {
    _clock.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.watch<MyHomeController>();

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      body: RefreshIndicator(
        onRefresh: () => c.load(silent: true),
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            _Hero(now: _now, controller: c),
            Padding(
              padding: const EdgeInsets.all(24),
              child: _Body(controller: c),
            ),
          ],
        ),
      ),
    );
  }
}

class _Hero extends StatelessWidget {
  const _Hero({required this.now, required this.controller});

  final DateTime now;
  final MyHomeController controller;

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      bottom: false,
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.fromLTRB(24, 24, 24, 32),
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [AppColors.emerald600, AppColors.emerald700],
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              context.t('welcomeBack'),
              style: const TextStyle(
                fontSize: 24,
                fontWeight: FontWeight.w700,
                color: AppColors.white,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              formatLongDate(now),
              style: const TextStyle(fontSize: 14, color: Color(0xFFD1FAE5)),
            ),
            Text(
              formatClockTime(now),
              style: const TextStyle(fontSize: 14, color: Color(0xFFD1FAE5)),
            ),
            const SizedBox(height: 20),
            IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Expanded(
                    child: _HeroStat(
                      value: controller.assignedCount,
                      label: context.t('assignedStatLabel'),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: _HeroStat(
                      value: controller.nearFarrowingCount,
                      label: context.t('nearFarrowing'),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: _HeroStat(
                      value: controller.overdueCount,
                      label: context.t('overdue'),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _HeroStat extends StatelessWidget {
  const _HeroStat({required this.value, required this.label});

  final int value;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.white.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(16),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '$value',
            style: const TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w700,
              color: AppColors.white,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            label,
            style: const TextStyle(fontSize: 13, color: Color(0xFFD1FAE5)),
          ),
        ],
      ),
    );
  }
}

class _Body extends StatelessWidget {
  const _Body({required this.controller});

  final MyHomeController controller;

  @override
  Widget build(BuildContext context) {
    final c = controller;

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
        Text(
          context.t('myAssignedSowsTitle'),
          style: const TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.w600,
            color: AppColors.neutral900,
          ),
        ),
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
              const Icon(Icons.error_outline, size: 20, color: AppColors.amber700),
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
          const Icon(Icons.error_outline, size: 64, color: AppColors.neutral300),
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
