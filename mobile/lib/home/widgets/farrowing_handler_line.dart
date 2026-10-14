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
    // White = yours; green = handed to her caretaker (same green as her badge).
    return Container(
      key: Key('farrowingWho-${widget.breeding.id}'),
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: on ? AppColors.emerald50 : AppColors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: on ? AppColors.emerald300 : AppColors.neutral200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.t('farrowingWhoTitle'),
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: on ? AppColors.emerald800 : AppColors.neutral600,
            ),
          ),
          const SizedBox(height: 4),
          Row(
            children: [
              if (on) ...[
                const Icon(Icons.person_outline_rounded, size: 18, color: AppColors.emerald700),
                const SizedBox(width: 6),
              ],
              Expanded(
                child: Text(
                  on
                      ? caretaker.name
                      : caretaker == null
                          ? '${context.t('heatWhoNobody')} · ${context.t('heatNoCaretakerNote')}'
                          : context.t('heatWhoNobody'),
                  key: Key('farrowingWhoValue-${widget.breeding.id}'),
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                    color: on ? AppColors.emerald800 : AppColors.neutral900,
                  ),
                ),
              ),
              if (caretaker != null) ...[
                const SizedBox(width: 8),
                if (on)
                  // Calm grey: not something you need to do.
                  OutlinedButton(
                    key: Key('farrowingSwitch-${widget.breeding.id}'),
                    onPressed: _saving ? null : () => _toggle(caretaker, on),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.neutral700,
                      backgroundColor: AppColors.white,
                      side: const BorderSide(color: AppColors.neutral300),
                      minimumSize: const Size(0, 36),
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                      textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                    ),
                    child: Text(context.t('farrowingTakeBack')),
                  )
                else
                  FilledButton(
                    key: Key('farrowingSwitch-${widget.breeding.id}'),
                    onPressed: _saving ? null : () => _toggle(caretaker, on),
                    style: FilledButton.styleFrom(
                    backgroundColor: AppColors.emerald600,
                    foregroundColor: AppColors.white,
                    minimumSize: const Size(0, 36),
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                    textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                  ),
                    child: Text(context.t('farrowingGiveTo', {'name': caretaker.name})),
                  ),
              ],
            ],
          ),
          // Always one note line — so every card's box is the same height.
          Padding(
            padding: const EdgeInsets.only(top: 2),
            child: Text(
              on ? context.t('farrowingGivenNote', {'name': caretaker.name}) : context.t('farrowingMineNote'),
              key: Key('farrowingWhoNote-${widget.breeding.id}'),
              style: TextStyle(fontSize: 11, color: on ? AppColors.emerald700 : AppColors.neutral500),
            ),
          ),
        ],
      ),
    );
  }
}

/// Who looks after her — easy to see: green with her caretaker's name, or
/// amber when she has none yet (set on the Caretaker page). Same on the
/// Gestation and Awaiting cards, and as Web's CaretakerBadge.
class CaretakerBadge extends StatelessWidget {
  const CaretakerBadge({super.key, required this.name});

  final String? name;

  @override
  Widget build(BuildContext context) {
    final has = name != null;
    final fg = has ? AppColors.emerald800 : AppColors.amber900;
    return Container(
      key: const Key('caretakerBadge'),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      decoration: BoxDecoration(
        color: has ? AppColors.emerald50 : AppColors.amber50,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: has ? AppColors.emerald200 : AppColors.amber200),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(Icons.person_outline_rounded, size: 16, color: fg),
          const SizedBox(width: 6),
          Flexible(
            child: Text(
              has ? context.t('caretakerBadge', {'name': name!}) : context.t('noCaretakerBadge'),
              overflow: TextOverflow.ellipsis,
              style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: fg),
            ),
          ),
        ],
      ),
    );
  }
}

/// [CaretakerBadge] for [breeding]'s sow (Owner) — nothing while the
/// caretaker list loads, or when the farm has no caretakers at all.
class SowCaretakerBadge extends StatelessWidget {
  const SowCaretakerBadge({super.key, required this.breeding});

  final Breeding breeding;

  @override
  Widget build(BuildContext context) {
    final sow = context.watch<BreedingController>().sows.where((s) => s.id == breeding.sowId).firstOrNull;
    final caretakerC = context.watch<CaretakerController?>();
    if (sow == null || caretakerC == null) return const SizedBox.shrink();
    if (!caretakerC.initialised) {
      if (caretakerC.status == CaretakerLoadStatus.idle) {
        WidgetsBinding.instance.addPostFrameCallback((_) => caretakerC.load());
      }
      return const SizedBox.shrink();
    }
    final hasActive = caretakerC.caretakers.any((c) => c.status == CaretakerStatus.active);
    if (sow.assignedTo == null && !hasActive) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: CaretakerBadge(name: caretakerC.byId(sow.assignedTo)?.name),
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
          CaretakerBadge(name: assigned?.name),
          const SizedBox(height: 8),
          FarrowingSwitch(breeding: breeding, assignedTo: sow.assignedTo),
        ],
      ),
    );
  }
}
