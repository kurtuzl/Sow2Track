import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/errors.dart';
import '../../models/sow.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../state/sow_controller.dart';
import 'add_sow_sheet.dart';

/// Figma `modals/EditSowModal.tsx` → `PATCH /api/sows/:id`. Same fields as Add
/// Sow (no Register Single/Multiple toggle).
Future<void> openEditSowSheet(BuildContext context, Sow sow) {
  return showAppBottomSheet<void>(
    context,
    title: 'Edit Sow',
    child: _EditSowForm(sow: sow),
  );
}

class _EditSowForm extends StatefulWidget {
  const _EditSowForm({required this.sow});

  final Sow sow;

  @override
  State<_EditSowForm> createState() => _EditSowFormState();
}

class _EditSowFormState extends State<_EditSowForm> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _sowId =
      TextEditingController(text: widget.sow.tagId);
  late final TextEditingController _weight =
      TextEditingController(text: widget.sow.weight);
  late final TextEditingController _notes =
      TextEditingController(text: widget.sow.notes);
  late final TextEditingController _previousGestationDays =
      TextEditingController(
    text: widget.sow.previousGestationDays?.toString() ?? '',
  );

  late final List<String> _breedOptions = {
    ...sowBreedOptions,
    if (widget.sow.breed.trim().isNotEmpty) widget.sow.breed.trim(),
  }.toList();
  late String _breed = widget.sow.breed.trim().isEmpty
      ? _breedOptions.first
      : widget.sow.breed.trim();
  late bool _hasPreviousGestation = widget.sow.previousGestationDays != null;

  bool _saving = false;

  @override
  void dispose() {
    _sowId.dispose();
    _weight.dispose();
    _notes.dispose();
    _previousGestationDays.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;

    int? previousGestationDays;
    if (_hasPreviousGestation) {
      final parsed = int.tryParse(_previousGestationDays.text.trim());
      if (parsed == null ||
          parsed < minGestationDays ||
          parsed > maxGestationDays) {
        showSnack(
          context,
          'Previous Gestation Days must be a whole number between '
          '$minGestationDays and $maxGestationDays.',
          isError: true,
        );
        return;
      }
      previousGestationDays = parsed;
    }

    setState(() => _saving = true);
    try {
      await context.read<SowController>().updateSow(
            widget.sow.id,
            tagId: _sowId.text.trim(),
            breed: _breed,
            weight: _weight.text.trim(),
            notes: _notes.text.trim(),
            previousGestationDays: previousGestationDays,
            clearPreviousGestationDays: !_hasPreviousGestation,
          );
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, 'Sow updated successfully');
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Form(
      key: _formKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SowFormFields(
            sowId: _sowId,
            weight: _weight,
            notes: _notes,
            breed: _breed,
            enabled: !_saving,
            breedOptions: _breedOptions,
            onBreedChanged: (v) => setState(() => _breed = v),
            hasPreviousGestation: _hasPreviousGestation,
            onHasPreviousGestationChanged: (v) => setState(() {
              _hasPreviousGestation = v;
              if (!v) _previousGestationDays.clear();
            }),
            previousGestationDays: _previousGestationDays,
          ),
          const SizedBox(height: 24),
          PrimaryButton(
            label: 'Update Sow',
            loading: _saving,
            onPressed: _submit,
          ),
        ],
      ),
    );
  }
}
