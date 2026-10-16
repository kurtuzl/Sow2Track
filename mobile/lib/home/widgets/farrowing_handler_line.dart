import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/caretaker.dart';
import '../../shared/widgets/card_info_row.dart';
import '../../shared/widgets/snack.dart';
import '../../state/breeding_controller.dart';
import '../../state/caretaker_controller.dart';
import '../../shared/widgets/lucide_icons.dart';

/// "Who will farrow her?" — You (default), unless you give it to her
/// caretaker: then they get the farrowing reminders and can record it.
/// "Take back" makes it yours again. With no caretaker it's just yours. Same
/// look as "Who will check her for heat?", and as Web.
class FarrowingSwitch extends StatefulWidget {
  const FarrowingSwitch({super.key, required this.breeding, required this.assignedTo});

  final Breeding breeding;
  final String? assignedTo;

  @override
  State<FarrowingSwitch> createState() => _FarrowingSwitchState();
}

class _FarrowingSwitchState extends State<FarrowingSwitch> {
  bool _saving = false;

  Future<void> _toggle(Caretaker caretaker, bool on) async {
    setState(() => _saving = true);
    final b = widget.breeding;
    try {
      await context.read<BreedingController>().setFarrowingHandler(b.id, on ? null : caretaker.id);
      if (!mounted) return;
      showSnack(
        context,
        on
            ? context.tRead('farrowingTakenToast', {'sow': b.sowNumber})
            : context.tRead('farrowingHandedToast', {'name': caretaker.name, 'sow': b.sowNumber}),
      );
    } catch (error) {
      if (mounted) showSnack(context, describeError(error), isError: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final caretakerC = context.watch<CaretakerController?>();
    final found = caretakerC?.byId(widget.assignedTo);
    final caretaker = found != null && found.status == CaretakerStatus.active ? found : null;
    final on = caretaker != null && widget.breeding.farrowingCaretakerId == caretaker.id;
    // One plain row on the card's list (no box): who farrows her, and one
    // small button. Her caretaker's name is green once it's given to her.
    return CardInfoRow(
      key: Key('farrowingWho-${widget.breeding.id}'),
      icon: Lucide.user,
      iconColor: on ? AppColors.emerald600 : AppColors.neutral400,
      label: context.t('farrowingWhoLabel'),
      value: on
          ? context.t('heatWhoHer', {'name': caretaker.name})
          : caretaker == null
              ? '${context.t('heatWhoNobody')} · ${context.t('heatNoCaretakerNote')}'
              : context.t('heatWhoNobody'),
      valueKey: Key('farrowingWhoValue-${widget.breeding.id}'),
      valueColor: on ? AppColors.emerald700 : AppColors.neutral900,
      trailing: caretaker == null
          ? null
          : CardRowButton(
              key: Key('farrowingSwitch-${widget.breeding.id}'),
              label: on ? context.t('farrowingTakeBack') : context.t('farrowingGiveTo', {'name': caretaker.name}),
              tone: on ? CardRowButtonTone.grey : CardRowButtonTone.green,
              onPressed: _saving ? null : () => _toggle(caretaker, on),
            ),
    );
  }
}

/// On a gestation card (Owner): who looks after her (Assigned — set on the
/// Caretaker page) and the switch for who can record THIS farrowing.
class FarrowingHandlerLine extends StatelessWidget {
  const FarrowingHandlerLine({super.key, required this.breeding});

  final Breeding breeding;

  @override
  Widget build(BuildContext context) {
    final sow = context.watch<BreedingController>().sows.where((s) => s.id == breeding.sowId).firstOrNull;
    final caretakerC = context.watch<CaretakerController?>();
    if (sow == null || caretakerC == null) return const SizedBox.shrink();
    // Wait for the caretaker list, so names never read as "not assigned".
    if (!caretakerC.initialised) {
      if (caretakerC.status == CaretakerLoadStatus.idle) {
        WidgetsBinding.instance.addPostFrameCallback((_) => caretakerC.load());
      }
      return const SizedBox.shrink();
    }
    final hasActive = caretakerC.caretakers.any((c) => c.status == CaretakerStatus.active);
    if (sow.assignedTo == null && !hasActive) return const SizedBox.shrink();
    // No separate caretaker badge — the row names her caretaker.
    return KeyedSubtree(
      key: Key('farrowingHandler-${breeding.id}'),
      child: FarrowingSwitch(breeding: breeding, assignedTo: sow.assignedTo),
    );
  }
}
