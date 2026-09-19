import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../breeding/sheets/create_breeding_sheet.dart';
import '../core/app_colors.dart';
import '../core/date_utils.dart';
import '../i18n/t.dart';
import '../shared/widgets/app_scaffold.dart';
import '../shared/widgets/section_header.dart';
import '../state/breeding_controller.dart';
import 'widgets/awaiting_confirmation_card.dart';
import 'widgets/empty_gestations.dart';
import 'widgets/gestation_card.dart';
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
      body: RefreshIndicator(
        onRefresh: () => c.load(),
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            HomeHero(now: _now),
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

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (pending.isNotEmpty) ...[
          SectionHeader(context.t('awaitingConfirmation')),
          const SizedBox(height: 12),
          for (final b in pending) ...[
            AwaitingConfirmationCard(breeding: b),
            const SizedBox(height: 12),
          ],
          const SizedBox(height: 4),
        ],
        Row(
          children: [
            Expanded(child: SectionHeader(context.t('sowsInGestation'))),
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                minimumSize: Size.zero,
                padding:
                    const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                textStyle: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w500,
                ),
              ),
              onPressed: () => openCreateBreedingSheet(context),
              icon: const Icon(Icons.add, size: 16),
              label: Text(context.t('newBreeding')),
            ),
          ],
        ),
        const SizedBox(height: 12),
        if (confirmed.isEmpty)
          EmptyGestations(onCreate: () => openCreateBreedingSheet(context))
        else
          for (final b in confirmed) ...[
            GestationCard(breeding: b),
            const SizedBox(height: 12),
          ],
        // The "Farrowed" section was removed to match the Web change: Home
        // shows only active/confirmed gestations. Once a farrowing is recorded
        // the breeding is `completed` and simply drops off this list; the
        // result will surface in Sow Details → Reproductive History.
        // `BreedingController.farrowedBreedings`, `farrowed_card.dart` and
        // `farrowing_record_sheet.dart` are kept for that future screen.
      ],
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
