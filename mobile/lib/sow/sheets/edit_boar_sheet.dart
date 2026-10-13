import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/boar.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../state/boar_controller.dart';
import 'add_boar_sheet.dart';
import '../../shared/widgets/form_notes.dart';

/// Figma `pages/SowProfile.tsx` → `EditBoarModal` → `PATCH /api/boars/:id`. Same
/// fields as Add Boar (no Register Single/Multiple toggle). Mirrors
/// `openEditSowSheet`.
Future<void> openEditBoarSheet(BuildContext context, Boar boar) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('editBoar'),
    child: _EditBoarForm(boar: boar),
  );
}

class _EditBoarForm extends StatefulWidget {
  const _EditBoarForm({required this.boar});

  final Boar boar;

  @override
  State<_EditBoarForm> createState() => _EditBoarFormState();
}

class _EditBoarFormState extends State<_EditBoarForm> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _boarId =
      TextEditingController(text: widget.boar.boarNumber);
  late final TextEditingController _weight =
      TextEditingController(text: widget.boar.weight);
  late final TextEditingController _notes =
      TextEditingController(text: widget.boar.notes);

  // A boar registered before the breed list changed (e.g. a plain
  // "Yorkshire" or "Large White") won't exact-match any predefined option —
  // that's expected, not a bug. It falls into "Other" so the original value
  // is never lost.
  late final bool _isKnownBreed =
      boarBreedOptions.contains(widget.boar.breed.trim()) &&
          widget.boar.breed.trim() != boarOtherBreedOption;
  late String _breed =
      _isKnownBreed ? widget.boar.breed.trim() : boarOtherBreedOption;
  late final TextEditingController _otherBreedText = TextEditingController(
    text: _isKnownBreed ? '' : widget.boar.breed.trim(),
  );

  bool _saving = false;

  @override
  void dispose() {
    _boarId.dispose();
    _weight.dispose();
    _notes.dispose();
    _otherBreedText.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;

    // "Other" saves the typed text as the actual breed — never the literal
    // word "Other".
    final finalBreed =
        _breed == boarOtherBreedOption ? _otherBreedText.text.trim() : _breed;
    if (_breed == boarOtherBreedOption && finalBreed.isEmpty) {
      showSnack(context, context.tRead('pleaseEnterBreed'), isError: true);
      return;
    }

    setState(() => _saving = true);
    try {
      await context.read<BoarController>().updateBoar(
            widget.boar.id,
            boarNumber: _boarId.text.trim(),
            breed: finalBreed,
            weight: _weight.text.trim(),
            notes: _notes.text.trim(),
          );
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, context.tRead('boarUpdatedSuccess'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final taken = {
      for (final b in context.watch<BoarController>().boars)
        if (b.id != widget.boar.id) b.boarNumber.trim().toLowerCase(),
    };
    final typed = _boarId.text.trim();
    final missing = [
      if (typed.isEmpty) context.t('boarId'),
      if (_breed == boarOtherBreedOption && _otherBreedText.text.trim().isEmpty) context.t('otherBreed'),
    ];
    return Form(
      key: _formKey,
      autovalidateMode: AutovalidateMode.onUserInteraction,
      onChanged: () => setState(() {}),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          BoarFormFields(
            boarId: _boarId,
            weight: _weight,
            notes: _notes,
            breed: _breed,
            enabled: !_saving,
            onBreedChanged: (v) => setState(() => _breed = v),
            otherBreedText: _otherBreedText,
            takenIds: taken,
          ),
          const SizedBox(height: 24),
          StillNeeded(items: missing),
          PrimaryButton(
            label: context.t('saveChanges'),
            loading: _saving,
            onPressed: missing.isNotEmpty || taken.contains(typed.toLowerCase()) ? null : _submit,
          ),
        ],
      ),
    );
  }
}
