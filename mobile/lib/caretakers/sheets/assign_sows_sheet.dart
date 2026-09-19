import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/caretaker.dart';
import '../../models/sow.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../state/caretaker_controller.dart';
import '../../state/sow_controller.dart';

/// Assigns/unassigns [caretaker]'s sows by PATCHing each changed sow's
/// `assignedTo`. Lists the farm's non-archived sows, pre-checking ones
/// already assigned to this caretaker and disabling ones assigned to a
/// *different* caretaker (mirrors the Figma prototype's own disabling
/// logic). Only reachable for an active caretaker — the backend rejects a
/// pending/declined one.
Future<void> openAssignSowsSheet(BuildContext context, Caretaker caretaker) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('assignSows'),
    child: _AssignSowsForm(caretaker: caretaker),
  );
}

class _AssignSowsForm extends StatefulWidget {
  const _AssignSowsForm({required this.caretaker});

  final Caretaker caretaker;

  @override
  State<_AssignSowsForm> createState() => _AssignSowsFormState();
}

class _AssignSowsFormState extends State<_AssignSowsForm> {
  Set<String>? _selected;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final c = context.read<SowController>();
      if (!c.initialised) c.load();
    });
  }

  List<Sow> _assignable(SowController c) =>
      c.sows.where((s) => !s.archived).toList();

  void _ensureSelectionInitialised(List<Sow> assignable) {
    _selected ??= assignable
        .where((s) => s.assignedTo == widget.caretaker.id)
        .map((s) => s.id)
        .toSet();
  }

  String? _assignedElsewhereEmail(Sow sow, List<Caretaker> caretakers) {
    if (sow.assignedTo == null || sow.assignedTo == widget.caretaker.id) {
      return null;
    }
    for (final c in caretakers) {
      if (c.id == sow.assignedTo) return c.email;
    }
    return null;
  }

  Future<void> _submit(List<Sow> assignable) async {
    final selected = _selected ?? <String>{};
    final currentlyMine = assignable
        .where((s) => s.assignedTo == widget.caretaker.id)
        .map((s) => s.id)
        .toSet();
    final toAssign = selected.difference(currentlyMine);
    final toUnassign = currentlyMine.difference(selected);
    if (toAssign.isEmpty && toUnassign.isEmpty) {
      Navigator.of(context).pop();
      return;
    }

    setState(() => _saving = true);
    try {
      final controller = context.read<SowController>();
      for (final id in toAssign) {
        await controller.assignSow(id, widget.caretaker.id);
      }
      for (final id in toUnassign) {
        await controller.assignSow(id, null);
      }
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, context.tRead('sowsAssignedMessage'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final sowController = context.watch<SowController>();
    final caretakers = context.watch<CaretakerController>().caretakers;

    if (!sowController.initialised && sowController.status == SowLoadStatus.loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 32),
        child: Center(child: CircularProgressIndicator()),
      );
    }

    final assignable = _assignable(sowController);
    _ensureSelectionInitialised(assignable);
    final selected = _selected!;

    if (assignable.isEmpty) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 32),
        child: Column(
          children: [
            const Icon(Icons.savings_outlined, size: 48, color: AppColors.neutral300),
            const SizedBox(height: 12),
            Text(
              context.t('noAssignableSows'),
              textAlign: TextAlign.center,
              style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.neutral900),
            ),
          ],
        ),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          context.t('selectSowsToAssignHint'),
          style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
        ),
        const SizedBox(height: 8),
        for (final sow in assignable)
          Builder(builder: (context) {
            final elsewhereEmail = _assignedElsewhereEmail(sow, caretakers);
            return CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              controlAffinity: ListTileControlAffinity.leading,
              value: selected.contains(sow.id),
              onChanged: (_saving || elsewhereEmail != null)
                  ? null
                  : (checked) => setState(() {
                        if (checked ?? false) {
                          selected.add(sow.id);
                        } else {
                          selected.remove(sow.id);
                        }
                      }),
              title: Text(
                sow.tagId,
                style: const TextStyle(fontWeight: FontWeight.w500, color: AppColors.neutral900),
              ),
              subtitle: Text(
                elsewhereEmail != null
                    ? context.tRead('assignedToOtherCaretaker', {'email': elsewhereEmail})
                    : sow.breed,
                style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
              ),
            );
          }),
        const SizedBox(height: 16),
        PrimaryButton(
          label: context.t('saveAssignedSows'),
          loading: _saving,
          onPressed: () => _submit(assignable),
        ),
      ],
    );
  }
}
