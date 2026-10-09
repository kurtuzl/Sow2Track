import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../breeding/sheets/create_breeding_sheet.dart';
import '../core/app_colors.dart';
import '../core/date_utils.dart';
import '../i18n/t.dart';
import '../shared/widgets/app_scaffold.dart';
import '../state/breeding_controller.dart';
import 'widgets/gestation_lists.dart';
import 'widgets/home_hero.dart';

/// Home / Sow in Gestation — Figma `pages/Home.tsx`.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  late final Timer _clock;
  DateTime _now = nowInManila();

  @override
  void initState() {
    super.initState();
    _clock = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() => _now = nowInManila());
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<BreedingController>().load();
    });
  }

  @override
  void dispose() {
    _clock.cancel();
    super.dispose();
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
        icon: const Icon(Icons.add),
        label: Text(context.t('newBreeding')),
      ),
      body: RefreshIndicator(
        onRefresh: () => c.load(),
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            HomeHero(now: _now),
            Padding(
              // Extra bottom space so the floating button never covers the
              // last card.
              padding: const EdgeInsets.fromLTRB(24, 24, 24, 96),
              child: _Body(controller: c),
            ),
          ],
        ),
      ),
    );
  }
}

class _Body extends StatelessWidget {
  const _Body({required this.controller});

  final BreedingController controller;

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
    return GestationLists(pending: pending, confirmed: confirmed);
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
