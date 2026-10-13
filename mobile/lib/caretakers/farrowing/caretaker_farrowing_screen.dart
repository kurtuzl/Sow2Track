import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../state/my_caretaker_controller.dart';
import '../../state/my_home_controller.dart';
import '../home/widgets/caretaker_app_bar.dart';
import '../home/widgets/caretaker_drawer.dart';
import '../home/widgets/caretaker_farrowing_result_sheet.dart';
import '../home/widgets/caretaker_gestation_card.dart';

/// Sows to Farrow (Caretaker): only the sows the Owner chose them to record,
/// soonest first — the same gestation card as Home, with a working Farrowed.
class CaretakerFarrowingScreen extends StatelessWidget {
  const CaretakerFarrowingScreen({super.key});

  /// How many sows they can record now (the menu's count).
  static int countMine(BuildContext context) {
    final me = context.watch<MyCaretakerController?>()?.record?.id;
    final home = context.watch<MyHomeController?>();
    if (me == null || home == null) return 0;
    return home.confirmedBreedings.where((b) => b.farrowingCaretakerId == me).length;
  }

  @override
  Widget build(BuildContext context) {
    final home = context.watch<MyHomeController>();
    final me = context.watch<MyCaretakerController>().record?.id;
    if (!home.initialised && home.status == MyHomeLoadStatus.idle) {
      WidgetsBinding.instance.addPostFrameCallback((_) => home.load());
    }
    final mine = [
      for (final b in home.confirmedBreedings)
        if (me != null && b.farrowingCaretakerId == me) b,
    ]..sort((a, b) => a.expectedFarrowingDate.compareTo(b.expectedFarrowingDate));

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      appBar: const CaretakerAppBar(),
      drawer: const CaretakerDrawer(current: CaretakerDestination.farrowing),
      body: RefreshIndicator(
        onRefresh: () => home.load(silent: true),
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Text(context.t('sowsToFarrowTitle'),
                style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700, color: AppColors.neutral900)),
            const SizedBox(height: 4),
            Text(context.t('sowsToFarrowSubtitle'),
                style: const TextStyle(fontSize: 13, color: AppColors.neutral500)),
            const SizedBox(height: 16),
            if (mine.isEmpty)
              Container(
                key: const Key('caretakerFarrowingNone'),
                padding: const EdgeInsets.symmetric(vertical: 40, horizontal: 24),
                decoration: BoxDecoration(
                  color: AppColors.white,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: AppColors.neutral100),
                ),
                child: Column(
                  children: [
                    Container(
                      width: 56,
                      height: 56,
                      decoration: const BoxDecoration(color: AppColors.emerald50, shape: BoxShape.circle),
                      child: const Icon(Icons.child_friendly_outlined, color: AppColors.emerald600, size: 28),
                    ),
                    const SizedBox(height: 12),
                    Text(context.t('sowsToFarrowEmptyTitle'),
                        textAlign: TextAlign.center,
                        style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppColors.neutral900)),
                    const SizedBox(height: 4),
                    Text(context.t('sowsToFarrowEmptyBody'),
                        textAlign: TextAlign.center,
                        style: const TextStyle(fontSize: 13, color: AppColors.neutral500)),
                  ],
                ),
              )
            else
              for (final b in mine) ...[
                CaretakerGestationCard(
                  key: Key('caretakerFarrowingRow-${b.id}'),
                  breeding: b,
                  daysRemaining: home.daysRemaining(b),
                  gestationDay: home.gestationDay(b),
                  progressPercent: home.progressPercent(b),
                  latestAssessment: home.latestAssessment(b.id),
                  onFarrowed: () => openCaretakerFarrowingResultSheet(context, b),
                ),
                const SizedBox(height: 12),
              ],
          ],
        ),
      ),
    );
  }
}
