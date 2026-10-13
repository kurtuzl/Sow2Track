import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/caretaker.dart';
import '../../shared/widgets/snack.dart';
import '../../state/breeding_controller.dart';
import '../../state/caretaker_controller.dart';

/// "Kurtaker can record farrowing [switch]" — only her assigned caretaker can
/// be allowed; with nobody assigned it says to assign her first (Caretaker
/// page). OFF (default): only the Owner records it. Same as Web.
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
    final caretaker = caretakerC?.byId(widget.assignedTo);
    if (caretaker == null || caretaker.status != CaretakerStatus.active) {
      return Text(context.t('assignOnCaretakerPageHint'),
          style: const TextStyle(fontSize: 12, color: AppColors.neutral500));
    }
    final on = widget.breeding.farrowingCaretakerId == caretaker.id;
    return Row(
      children: [
        Switch(
          key: Key('farrowingSwitch-${widget.breeding.id}'),
          value: on,
          activeTrackColor: AppColors.emerald600,
          onChanged: _saving ? null : (_) => _toggle(caretaker, on),
        ),
        const SizedBox(width: 6),
        Expanded(
          child: Text(
            context.t('canRecordFarrowingSwitch', {'name': caretaker.name}),
            style: TextStyle(
              fontSize: 13,
              fontWeight: on ? FontWeight.w600 : FontWeight.w400,
              color: on ? AppColors.emerald800 : AppColors.neutral700,
            ),
          ),
        ),
      ],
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
    final assigned = caretakerC.byId(sow.assignedTo);
    return Padding(
      key: Key('farrowingHandler-${breeding.id}'),
      padding: const EdgeInsets.only(top: 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
            decoration: BoxDecoration(color: AppColors.neutral100, borderRadius: BorderRadius.circular(999)),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.person_outline_rounded, size: 14, color: AppColors.neutral600),
                const SizedBox(width: 5),
                Flexible(
                  child: Text(
                    assigned != null ? context.t('assignedChip', {'name': assigned.name}) : context.t('notAssignedChip'),
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.neutral600),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 4),
          FarrowingSwitch(breeding: breeding, assignedTo: sow.assignedTo),
        ],
      ),
    );
  }
}
