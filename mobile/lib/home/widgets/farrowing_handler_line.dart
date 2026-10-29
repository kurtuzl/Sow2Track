import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/caretaker.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/primary_button.dart';
import '../../tasks/widgets/task_form_fields.dart';
import '../../shared/widgets/snack.dart';
import '../../state/breeding_controller.dart';
import '../../state/caretaker_controller.dart';
import '../../shared/widgets/card_info_row.dart';
import '../../shared/widgets/who_box.dart';

/// "Who will farrow her?" — You (default), unless you give it to a caretaker
/// (any active one of the farm — no sow assignment): then they get the
/// farrowing reminders and can record it. One button ("Give to caretaker ›" /
/// "Change ›") opens the same "Who will do it?" list as everywhere else;
/// picking Me takes it back. With no caretakers it's just yours. Same as Web.
class FarrowingSwitch extends StatelessWidget {
  const FarrowingSwitch({super.key, required this.breeding, this.whoBuilder});

  final Breeding breeding;

  /// A different look (her Sow page's Now card); the sheet stays the same.
  final WhoBuilder? whoBuilder;

  @override
  Widget build(BuildContext context) {
    final caretakerC = context.watch<CaretakerController?>();
    final caretakers = caretakerC?.caretakers ?? const <Caretaker>[];
    final active = [
      for (final c in caretakers)
        if (c.status == CaretakerStatus.active) c,
    ];
    final farrower = active.where((c) => c.id == breeding.farrowingCaretakerId).firstOrNull;
    // The shared "who" box: white = yours, green = given to a caretaker.
    // Green "Give to caretaker" (something to do); calm grey "Change" once
    // given — like the heat check and Next check.
    final button = farrower == null && active.isEmpty
        ? null
        : WhoBoxButton(
            buttonKey: Key('farrowingSwitch-${breeding.id}'),
            give: farrower == null,
            label: context.t(farrower != null ? 'changeLink' : 'heatWhoChoose'),
            onPressed: () => showAppBottomSheet<void>(
              context,
              title: '${context.tRead('farrowingWhoTitle')} · ${breeding.sowNumber}',
              child: _FarrowingWhoSheet(breeding: breeding, caretakers: caretakers),
            ),
          );
    final builder = whoBuilder;
    if (builder != null) {
      return builder(context, farrower?.name ?? context.t('heatWhoNobody'), farrower != null, button);
    }
    final compact = CompactCardRows.of(context);
    return Padding(
      padding: EdgeInsets.symmetric(vertical: compact ? 2 : 6),
      child: WhoBox(
        key: Key('farrowingWho-${breeding.id}'),
        compact: compact,
        title: context.t('farrowingWhoLabel'),
        given: farrower != null,
        valueKey: Key('farrowingWhoValue-${breeding.id}'),
        value: farrower != null
            ? farrower.name
            : active.isEmpty
                ? '${context.t('heatWhoNobody')} · ${context.t('heatNoCaretakerNote')}'
                : context.t('heatWhoNobody'),
        note: farrower != null
            ? context.t('farrowGivenNote', {'name': farrower.name})
            : context.t('farrowMineNote'),
        button: button,
      ),
    );
  }
}

/// The "Who will farrow her?" sheet — the shared "Who will do it?" list
/// (names only), then Save.
class _FarrowingWhoSheet extends StatefulWidget {
  const _FarrowingWhoSheet({required this.breeding, required this.caretakers});

  final Breeding breeding;
  final List<Caretaker> caretakers;

  @override
  State<_FarrowingWhoSheet> createState() => _FarrowingWhoSheetState();
}

class _FarrowingWhoSheetState extends State<_FarrowingWhoSheet> {
  late String? _who = widget.breeding.farrowingCaretakerId;
  bool _saving = false;

  Future<void> _save() async {
    final b = widget.breeding;
    Caretaker? picked;
    for (final c in widget.caretakers) {
      if (c.id == _who && c.status == CaretakerStatus.active) picked = c;
    }
    // Nothing changed: just close.
    if (picked?.id == b.farrowingCaretakerId) {
      Navigator.of(context).pop();
      return;
    }
    setState(() => _saving = true);
    try {
      await context.read<BreedingController>().setFarrowingHandler(b.id, picked?.id);
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(
        context,
        picked == null
            ? context.tRead('farrowingTakenToast', {'sow': b.sowNumber})
            : context.tRead('farrowingHandedToast', {'name': picked.name, 'sow': b.sowNumber}),
      );
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      key: Key('farrowingGive-${widget.breeding.id}'),
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          context.t('heatWhoLabel'),
          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: AppColors.neutral700),
        ),
        const SizedBox(height: 8),
        CaretakerAssigneeDropdown(
          caretakers: widget.caretakers,
          value: _who,
          enabled: !_saving,
          onChanged: (v) => setState(() => _who = v),
        ),
        const SizedBox(height: 8),
        Text(
          context.t('farrowingGiveHelp'),
          style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
        ),
        const SizedBox(height: 20),
        PrimaryButton(
          key: Key('farrowingSave-${widget.breeding.id}'),
          label: context.t('save'),
          loading: _saving,
          onPressed: _saving ? null : _save,
        ),
      ],
    );
  }
}

/// On a gestation card (Owner): who will farrow her — you, or the caretaker
/// you give THIS farrowing to.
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
    if (breeding.farrowingCaretakerId == null && !hasActive) return const SizedBox.shrink();
    return KeyedSubtree(
      key: Key('farrowingHandler-${breeding.id}'),
      child: FarrowingSwitch(breeding: breeding),
    );
  }
}
