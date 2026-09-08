import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/errors.dart';
import '../../models/boar.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../state/boar_controller.dart';
import 'add_boar_sheet.dart';

/// Figma `pages/SowProfile.tsx` → `EditBoarModal` → `PATCH /api/boars/:id`. Same
/// fields as Add Boar (no Register Single/Multiple toggle). Mirrors
/// `openEditSowSheet`.
Future<void> openEditBoarSheet(BuildContext context, Boar boar) {
  return showAppBottomSheet<void>(
    context,
    title: 'Edit Boar',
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

  late final List<String> _breedOptions = {
    ...boarBreedOptions,
    if (widget.boar.breed.trim().isNotEmpty) widget.boar.breed.trim(),
  }.toList();
  late String _breed = widget.boar.breed.trim().isEmpty
      ? _breedOptions.first
      : widget.boar.breed.trim();

  bool _saving = false;

  @override
  void dispose() {
    _boarId.dispose();
    _weight.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _saving = true);
    try {
      await context.read<BoarController>().updateBoar(
            widget.boar.id,
            boarNumber: _boarId.text.trim(),
            breed: _breed,
            weight: _weight.text.trim(),
            notes: _notes.text.trim(),
          );
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, 'Boar updated successfully');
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
          BoarFormFields(
            boarId: _boarId,
            weight: _weight,
            notes: _notes,
            breed: _breed,
            enabled: !_saving,
            breedOptions: _breedOptions,
            onBreedChanged: (v) => setState(() => _breed = v),
          ),
          const SizedBox(height: 24),
          PrimaryButton(
            label: 'Save Changes',
            loading: _saving,
            onPressed: _submit,
          ),
        ],
      ),
    );
  }
}
