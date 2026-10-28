import '../../../pregnancy_check/heat_check_sheet.dart' show heatCheckErrorText;
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/app_colors.dart';
import '../../../core/errors.dart';
import '../../../i18n/t.dart';
import '../../../models/breeding.dart';
import '../../../pregnancy_check/pregnancy_check_panel.dart';
import '../../../shared/widgets/snack.dart';
import '../../../shared/widgets/highlight_frame.dart' show JustDone;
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
      final saved = await checks.record(b.id, method: input.method, result: input.result, checkDate: input.checkDate, notes: input.notes);
      if (mounted) {
        showSnack(
          context,
          context.tRead('heatCheckSaved'),
          actionLabel: context.tRead('heatUndoShort'),
          onAction: () => _undo(checks, saved.id),
        );
      }
      return true;
    } catch (error) {
      if (mounted) showSnack(context, heatCheckErrorText(context, error), isError: true);
      return false;
    }
  }

  /// Undo their own check within 5 minutes (the server checks the time).
  Future<void> _undo(MyPregnancyCheckController checks, String id) async {
    try {
      await checks.remove(id);
      if (mounted) showSnack(context, context.tRead('heatUndone'));
    } catch (error) {
      if (mounted) showSnack(context, heatCheckErrorText(context, error), isError: true);
    }
  }

  Future<void> _decide(MyPregnancyCheckController checks, {required bool confirmed}) async {
    final ok = confirmed
        ? context.tRead('pregnancyConfirmedFor', {'sow': b.sowNumber})
        : context.tRead('markedUnsuccessfulFor', {'sow': b.sowNumber});
    final home = context.read<MyHomeController>();
    final overlay = Overlay.of(context, rootOverlay: true);
    final undoLabel = context.tRead('undoAction');
    final undone = context.tRead('confirmUndone');
    final sowKey = JustDone.sow(b.sowId);
    final moved = context.tRead('flashMovedHere');
    final id = b.id;
    setState(() => _busy = true);
    try {
      await checks.decide(b.id, confirmed: confirmed);
      await home.load(silent: true);
      // Undo (their own, within 5 minutes): waiting for her check again.
      showSnackIn(
        overlay,
        ok,
        actionLabel: undoLabel,
        long: true,
        onAction: () => checks
            .undoDecide(id, confirmed: confirmed)
            .then((_) => home.load(silent: true))
            .then((_) {
              showSnackIn(overlay, undone);
              JustDone.mark([sowKey], moved);
            })
            .catchError((Object error) {
              showSnackIn(overlay, describeError(error), tone: SnackTone.error);
            }),
      );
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
      onUndo: (c) => _undo(checks, c.id),
      // "Who will check her for heat?" from their side.
      viewerCaretakerId: context.watch<MyCaretakerController?>()?.record?.id ?? '',
      openTaskKnown: checks.initialised,
      onConfirm: canDecide ? () => _decide(checks, confirmed: true) : null,
      onUnsuccessful: canDecide ? () => _decide(checks, confirmed: false) : null,
      bredInHeader: widget.showSow,
    );
    if (!widget.showSow) return panel;
    // Same look as the Owner's Awaiting Check card: an amber strip, her name
    // and breed, then the heat check box (with her bred date in it).
    return Container(
      key: Key('caretakerWaitingCard-${b.id}'),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(height: 4, color: AppColors.amber500),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  b.sowNumber,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600, color: AppColors.neutral900),
                ),
                Text(
                  '${b.breed.isEmpty ? '—' : b.breed} · ${context.t('sowCardBredOn', {'date': context.fmtDate(b.breedingDate).replaceFirst(RegExp(r',? \d{4}$'), '')})}',
                  style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
                ),
                panel,
              ],
            ),
          ),
        ],
      ),
    );
  }
}
