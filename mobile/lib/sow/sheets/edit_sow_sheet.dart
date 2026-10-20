import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/sow.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../state/sow_controller.dart';
import 'add_sow_sheet.dart';
import '../../shared/widgets/form_notes.dart';
import '../widgets/identification_fields.dart';
import '../../shared/widgets/highlight_frame.dart';

/// Figma `modals/EditSowModal.tsx` → `PATCH /api/sows/:id`. Same fields as Add
/// Sow (no Register Single/Multiple toggle).
Future<void> openEditSowSheet(BuildContext context, Sow sow) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('editSow'),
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
  late final TextEditingController _looks =
      TextEditingController(text: widget.sow.looks);
  late final TextEditingController _pen =
      TextEditingController(text: widget.sow.pen);

  /// Null: not set yet (registered before this was asked).
  late String? _idType = widget.sow.idType;
  late final TextEditingController _previousGestationDays =
      TextEditingController(
    text: widget.sow.previousGestationDays?.toString() ?? '',
  );

  // A sow registered before the breed list changed (e.g. a plain "Yorkshire"
  // or "Large White") won't exact-match any predefined option — that's
  // expected, not a bug. It falls into "Other" so the original value is
  // never lost.
  late final bool _isKnownBreed = sowBreedOptions.contains(widget.sow.breed.trim()) &&
      widget.sow.breed.trim() != sowOtherBreedOption;
  late String _breed = _isKnownBreed ? widget.sow.breed.trim() : sowOtherBreedOption;
  late final TextEditingController _otherBreedText = TextEditingController(
    text: _isKnownBreed ? '' : widget.sow.breed.trim(),
  );
  late bool _hasPreviousGestation = widget.sow.previousGestationDays != null;

  bool _saving = false;

  /// Save was pressed: what's missing shows in red.
  bool _tried = false;

  @override
  void dispose() {
    _sowId.dispose();
    _weight.dispose();
    _notes.dispose();
    _previousGestationDays.dispose();
    _otherBreedText.dispose();
    _looks.dispose();
    _pen.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    // Everything that needs fixing turns red at once; the sheet goes to the
    // first.
    setState(() => _tried = true);
    if (!_formKey.currentState!.validate()) {
      goToFirstProblem(context);
      return;
    }

    int? previousGestationDays;
    if (_hasPreviousGestation) {
      final parsed = int.tryParse(_previousGestationDays.text.trim());
      if (parsed == null ||
          parsed < minGestationDays ||
          parsed > maxGestationDays) {
        showSnack(
          context,
          context.tRead('previousGestationDaysRange', {
            'min': minGestationDays,
            'max': maxGestationDays,
          }),
          isError: true,
        );
        return;
      }
      previousGestationDays = parsed;
    }

    // "Other" saves the typed text as the actual breed — never the literal
    // word "Other".
    final finalBreed =
        _breed == sowOtherBreedOption ? _otherBreedText.text.trim() : _breed;
    if (_breed == sowOtherBreedOption && finalBreed.isEmpty) {
      showSnack(context, context.tRead('pleaseEnterBreed'), isError: true);
      return;
    }

    setState(() => _saving = true);
    try {
      await context.read<SowController>().updateSow(
            widget.sow.id,
            tagId: _sowId.text.trim(),
            // Not set yet stays not set.
            idType: _idType,
            looks: _idType == null
                ? null
                : (_idType == idTypeName ? _looks.text.trim() : ''),
            pen: _pen.text.trim(),
            breed: finalBreed,
            weight: _weight.text.trim(),
            notes: _notes.text.trim(),
            previousGestationDays: previousGestationDays,
            clearPreviousGestationDays: !_hasPreviousGestation,
          );
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, context.tRead('sowUpdatedSuccess'));
      JustDone.mark([JustDone.sow(widget.sow.id)], context.tRead('flashUpdated'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final taken = {
      for (final s in context.watch<SowController>().sows)
        if (s.id != widget.sow.id) s.tagId.trim().toLowerCase(),
    };
    final typed = _sowId.text.trim();
    final missing = [
      if (typed.isEmpty) context.t('sowIdLabel'),
      if (_breed == sowOtherBreedOption && _otherBreedText.text.trim().isEmpty) context.t('otherBreed'),
      if (_hasPreviousGestation && _previousGestationDays.text.trim().isEmpty) context.t('previousGestationDays'),
    ];
    return Form(
      key: _formKey,
      autovalidateMode: AutovalidateMode.onUserInteraction,
      onChanged: () => setState(() {}),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SowFormFields(
            idField: IdentificationFields(
              boar: false,
              editing: true,
              idType: _idType,
              onIdType: (v) => setState(() => _idType = v),
              id: _sowId,
              looks: _looks,
              pen: _pen,
              enabled: !_saving,
              takenIds: taken,
            ),
            takenIds: taken,
            sowId: _sowId,
            weight: _weight,
            notes: _notes,
            breed: _breed,
            enabled: !_saving,
            onBreedChanged: (v) => setState(() => _breed = v),
            otherBreedText: _otherBreedText,
            hasPreviousGestation: _hasPreviousGestation,
            onHasPreviousGestationChanged: (v) => setState(() {
              _hasPreviousGestation = v;
              if (!v) _previousGestationDays.clear();
            }),
            previousGestationDays: _previousGestationDays,
          ),
          const SizedBox(height: 24),
          StillNeeded(items: missing, tried: _tried),
          PrimaryButton(
            label: context.t('updateSow'),
            loading: _saving,
            onPressed: _submit,
          ),
        ],
      ),
    );
  }
}
