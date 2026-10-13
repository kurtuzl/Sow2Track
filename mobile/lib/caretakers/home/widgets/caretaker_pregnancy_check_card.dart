import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/app_colors.dart';
import '../../../core/errors.dart';
import '../../../i18n/t.dart';
import '../../../models/breeding.dart';
import '../../../pregnancy_check/pregnancy_check_panel.dart';
import '../../../shared/widgets/snack.dart';
import '../../../state/auth_controller.dart';
import '../../../state/my_caretaker_controller.dart';
import '../../../state/my_home_controller.dart';
import '../../../state/pregnancy_check_controller.dart';

/// Caretaker: one of their sows waiting for her pregnancy check — record a
/// heat check (always), and Confirm Pregnant / Unsuccessful when the Owner
/// turned on "Decide Pregnancy". Home's "Waiting for Pregnancy Check" and the
/// sow's page.
class CaretakerPregnancyCheckCard extends StatefulWidget {
  const CaretakerPregnancyCheckCard({super.key, required this.breeding, this.showSow = true});

  final Breeding breeding;

  /// Sow tag + breed + bred date on top (Home); off on her own page.
  final bool showSow;

  @override
  State<CaretakerPregnancyCheckCard> createState() => _CaretakerPregnancyCheckCardState();
}

class _CaretakerPregnancyCheckCardState extends State<CaretakerPregnancyCheckCard> {
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    // Picks up the Owner's "Decide Pregnancy" switch.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) context.read<MyCaretakerController?>()?.refreshSilently();
    });
  }

  Breeding get b => widget.breeding;

  Future<bool> _record(MyPregnancyCheckController checks, HeatCheckInput input) async {
    try {
      await checks.record(b.id, method: input.method, result: input.result, checkDate: input.checkDate, notes: input.notes);
      if (mounted) showSnack(context, context.tRead('heatCheckSaved'));
      return true;
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
      return false;
    }
  }

  Future<void> _decide(MyPregnancyCheckController checks, {required bool confirmed}) async {
    final ok = confirmed
        ? context.tRead('pregnancyConfirmedFor', {'sow': b.sowNumber})
        : context.tRead('markedUnsuccessfulFor', {'sow': b.sowNumber});
    final home = context.read<MyHomeController>();
    setState(() => _busy = true);
    try {
      await checks.decide(b.id, confirmed: confirmed);
      await home.load(silent: true);
      if (mounted) showSnack(context, ok);
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final checks = watchPregnancyChecks<MyPregnancyCheckController>(context);
    if (checks == null) return const SizedBox.shrink();
    final canDecide = context.watch<MyCaretakerController?>()?.record?.canDecidePregnancy ?? false;
    final panel = PregnancyCheckPanel(
      breeding: b,
      checks: checks.forBreeding(b.id),
      currentUid: context.read<AuthController>().user?.uid,
      remindersOn: checks.remindersOn,
      reminderHour: checks.reminderHour,
      openTask: checks.openTaskFor(b.sowId),
      busy: _busy,
      onRecord: (input) => _record(checks, input),
      onConfirm: canDecide ? () => _decide(checks, confirmed: true) : null,
      onUnsuccessful: canDecide ? () => _decide(checks, confirmed: false) : null,
    );
    if (!widget.showSow) return panel;
    return Container(
      key: Key('caretakerWaitingCard-${b.id}'),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.amber200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(b.sowNumber, style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.neutral900)),
          Text(
            '${b.breed.isEmpty ? '—' : b.breed} · ${context.t('bredOn', {'date': context.fmtDate(b.breedingDate)})}',
            style: const TextStyle(fontSize: 13, color: AppColors.neutral600),
          ),
          panel,
        ],
      ),
    );
  }
}
