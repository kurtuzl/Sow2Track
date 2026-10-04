import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../models/breeding.dart';
import '../../../state/my_caretaker_controller.dart';
import '../../../state/my_home_controller.dart';
import '../../home/widgets/caretaker_farrowing_result_sheet.dart';
import '../../home/widgets/caretaker_gestation_card.dart';

/// The "Expected Farrowing" bottom-sheet body for the Caretaker Calendar —
/// mirrors Owner's `calendar_screen.dart`'s `_ExpectedFarrowingSheet`, but
/// renders the already-built [CaretakerGestationCard] instead of Owner's
/// `GestationCard`, so no Edit / Delete / New Breeding control is ever
/// reachable here. The Farrowed action is gated by `canRecordFarrowing` —
/// see `CaretakerGestationCard`'s own doc comment (Phase 4 of the Caretaker
/// Access redesign) — since every breeding [MyHomeController] loads is
/// already scoped to this caretaker's assigned sows, but assignment alone
/// is no longer sufficient. Closes itself if the breeding drops off the
/// caretaker's active list (e.g. after successfully recording a farrowing).
class CaretakerExpectedFarrowingSheet extends StatelessWidget {
  const CaretakerExpectedFarrowingSheet({super.key, required this.breedingId});

  final String breedingId;

  @override
  Widget build(BuildContext context) {
    final c = context.watch<MyHomeController>();
    Breeding? breeding;
    for (final b in c.breedings) {
      if (b.id == breedingId && !b.completed) {
        breeding = b;
        break;
      }
    }

    if (breeding == null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        final nav = Navigator.of(context);
        if (nav.canPop()) nav.pop();
      });
      return const SizedBox.shrink();
    }

    final b = breeding;
    final canRecordFarrowing =
        context.watch<MyCaretakerController>().record?.canRecordFarrowing ?? false;
    return CaretakerGestationCard(
      breeding: b,
      daysRemaining: c.daysRemaining(b),
      gestationDay: c.gestationDay(b),
      progressPercent: c.progressPercent(b),
      latestAssessment: c.latestAssessment(b.id),
      canRecordFarrowing: canRecordFarrowing,
      onFarrowed: () => openCaretakerFarrowingResultSheet(
        context,
        b,
        lockDateToToday: true,
      ),
    );
  }
}
