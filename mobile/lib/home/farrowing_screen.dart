import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../breeding/sheets/farrowing_result_sheet.dart';
import '../core/app_colors.dart';
import '../core/date_utils.dart';
import '../core/errors.dart';
import '../core/gestation.dart';
import '../i18n/t.dart';
import '../models/breeding.dart';
import '../models/caretaker.dart';
import '../shared/widgets/app_scaffold.dart';
import '../shared/widgets/snack.dart';
import '../state/breeding_controller.dart';
import '../state/caretaker_controller.dart';
import 'widgets/farrowing_handler_line.dart';

/// Farrowing (Owner): every confirmed pregnancy, soonest first, in two groups —
/// the ones a caretaker records and the ones you record. One switch per sow
/// (the same as on her gestation card), plus Farrowed. Same as Web.
class FarrowingScreen extends StatefulWidget {
  const FarrowingScreen({super.key});

  @override
  State<FarrowingScreen> createState() => _FarrowingScreenState();
}

class _FarrowingScreenState extends State<FarrowingScreen> {
  bool _bulkBusy = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final c = context.read<CaretakerController>();
      if (!c.initialised) c.load();
    });
  }

  Future<void> _setAll(List<Breeding> targets, String? Function(Breeding) to) async {
    setState(() => _bulkBusy = true);
    final c = context.read<BreedingController>();
    try {
      for (final b in targets) {
        await c.breedingApi.setFarrowingHandler(b.id, to(b));
      }
      await c.load();
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    } finally {
      if (mounted) setState(() => _bulkBusy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final breedingC = context.watch<BreedingController>();
    final caretakerC = context.watch<CaretakerController>();
    String? assignedOf(Breeding b) => breedingC.sows.where((s) => s.id == b.sowId).firstOrNull?.assignedTo;
    bool activeAssigned(Breeding b) {
      final c = caretakerC.byId(assignedOf(b));
      return c != null && c.status == CaretakerStatus.active;
    }

    final pregnant = [
      for (final b in breedingC.breedings)
        if (!b.completed && b.pregnancyStatus == Breeding.statusConfirmed) b,
    ]..sort((a, b) => a.expectedFarrowingDate.compareTo(b.expectedFarrowingDate));
    final caretakerRecords = [for (final b in pregnant) if (b.farrowingCaretakerId != null) b];
    final youRecord = [for (final b in pregnant) if (b.farrowingCaretakerId == null) b];

    Widget row(Breeding b) {
      final assigned = caretakerC.byId(assignedOf(b));
      return Container(
        key: Key('farrowingRow-${b.id}'),
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: AppColors.neutral100),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(b.sowNumber,
                      style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppColors.neutral900)),
                ),
                Text(assigned?.name ?? context.t('notAssignedChip'),
                    style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
              ],
            ),
            const SizedBox(height: 2),
            Text(
              context.t('farrowingDueLine', {
                'date': context.fmtDate(b.expectedFarrowingDate),
                'days': farrowingCountdownText(context.t, daysFromToday(b.expectedFarrowingDate)),
              }),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
            const SizedBox(height: 6),
            FarrowingSwitch(breeding: b, assignedTo: assignedOf(b)),
            const SizedBox(height: 6),
            SizedBox(
              width: double.infinity,
              child: TextButton(
                style: TextButton.styleFrom(
                  backgroundColor: AppColors.blue50,
                  foregroundColor: AppColors.blue700,
                  padding: const EdgeInsets.symmetric(vertical: 10),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                ),
                onPressed: () => openFarrowingResultSheet(context, b),
                child: Text(context.t('farrowed')),
              ),
            ),
          ],
        ),
      );
    }

    Widget header(String text, Color color) => Padding(
          padding: const EdgeInsets.only(top: 8, bottom: 8),
          child: Text(text, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: color)),
        );

    return AppScaffold(
      currentRoute: '/farrowing',
      body: RefreshIndicator(
        onRefresh: () => Future.wait([breedingC.load(), caretakerC.load(silent: true)]),
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Text(context.t('farrowingPageTitle'),
                style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700, color: AppColors.neutral900)),
            const SizedBox(height: 4),
            Text(context.t('farrowingPageSubtitle'), style: const TextStyle(fontSize: 13, color: AppColors.neutral500)),
            const SizedBox(height: 14),
            if (pregnant.isEmpty)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 32),
                child: Text(context.t('farrowingNoPregnant'),
                    textAlign: TextAlign.center, style: const TextStyle(color: AppColors.neutral500)),
              )
            else ...[
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  OutlinedButton(
                    key: const Key('farrowingAllowAll'),
                    onPressed: _bulkBusy
                        ? null
                        : () => _setAll([for (final b in youRecord) if (activeAssigned(b)) b], assignedOf),
                    child: Text(context.t('allowAllButton')),
                  ),
                  OutlinedButton(
                    key: const Key('farrowingTurnAllOff'),
                    onPressed: _bulkBusy ? null : () => _setAll(caretakerRecords, (_) => null),
                    child: Text(context.t('turnAllOffButton')),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              header(context.t('caretakerRecordsGroup', {'n': caretakerRecords.length}), AppColors.emerald800),
              for (final b in caretakerRecords) row(b),
              header(context.t('youRecordGroup', {'n': youRecord.length}), AppColors.neutral700),
              for (final b in youRecord) row(b),
            ],
          ],
        ),
      ),
    );
  }
}
