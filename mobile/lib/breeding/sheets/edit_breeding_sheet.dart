import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/errors.dart';
import '../../models/breeding.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../state/breeding_controller.dart';

/// Figma `modals/EditBreedingModal.tsx` → `PATCH /api/breedings/:id`.
Future<void> openEditBreedingSheet(BuildContext context, Breeding breeding) {
  return showAppBottomSheet<void>(
    context,
    title: 'Edit Breeding',
    child: _EditBreedingForm(breeding: breeding),
  );
}

class _EditBreedingForm extends StatefulWidget {
  const _EditBreedingForm({required this.breeding});

  final Breeding breeding;

  @override
  State<_EditBreedingForm> createState() => _EditBreedingFormState();
}

class _EditBreedingFormState extends State<_EditBreedingForm> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _boarId =
      TextEditingController(text: widget.breeding.boarId);
  late final TextEditingController _notes =
      TextEditingController(text: widget.breeding.notes);
  late String _breedingDate = widget.breeding.breedingDate;
  late int _gestationDays = widget.breeding.gestationDays;
  bool _saving = false;

  @override
  void dispose() {
    _boarId.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _saving = true);
    try {
      await context.read<BreedingController>().updateBreeding(
            widget.breeding.id,
            breedingDate: _breedingDate,
            gestationDays: _gestationDays,
            boarId: _boarId.text.trim(),
            notes: _notes.text.trim(),
          );
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, 'Breeding updated');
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
          _Label('Sow'),
          const SizedBox(height: 6),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            decoration: BoxDecoration(
              color: AppColors.neutral50,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.neutral200),
            ),
            child: Text(
              '${widget.breeding.sowNumber} - ${widget.breeding.breed}',
              style: const TextStyle(color: AppColors.neutral700),
            ),
          ),
          const SizedBox(height: 16),
          DateField(
            label: 'Breeding Date',
            value: _breedingDate,
            enabled: !_saving,
            onChanged: (v) => setState(() => _breedingDate = v),
          ),
          const SizedBox(height: 16),
          _Label('Gestation Days'),
          const SizedBox(height: 6),
          DropdownButtonFormField<int>(
            initialValue: _gestationDays,
            isExpanded: true,
            items: [
              for (var d = 105; d <= 125; d++)
                DropdownMenuItem(
                  value: d,
                  child: Text('$d days${d == 114 ? ' (default)' : ''}'),
                ),
            ],
            onChanged: _saving
                ? null
                : (v) => setState(() => _gestationDays = v ?? _gestationDays),
          ),
          const SizedBox(height: 16),
          _Label('Boar ID'),
          const SizedBox(height: 6),
          TextFormField(
            controller: _boarId,
            enabled: !_saving,
            decoration: const InputDecoration(hintText: 'BOAR-001'),
            validator: (v) =>
                (v == null || v.trim().isEmpty) ? 'Enter the boar ID' : null,
          ),
          const SizedBox(height: 16),
          _Label('Notes'),
          const SizedBox(height: 6),
          TextFormField(
            controller: _notes,
            enabled: !_saving,
            maxLines: 3,
            decoration:
                const InputDecoration(hintText: 'Any additional information...'),
          ),
          const SizedBox(height: 24),
          PrimaryButton(
            label: 'Update Breeding',
            loading: _saving,
            onPressed: _submit,
          ),
        ],
      ),
    );
  }
}

class _Label extends StatelessWidget {
  const _Label(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Align(
        alignment: Alignment.centerLeft,
        child: Text(
          text,
          style: Theme.of(context)
              .textTheme
              .bodyMedium
              ?.copyWith(fontSize: 14, fontWeight: FontWeight.w500),
        ),
      );
}
