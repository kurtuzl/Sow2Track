import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/errors.dart';
import '../../models/breeding.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../state/boar_controller.dart';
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
  late final TextEditingController _notes =
      TextEditingController(text: widget.breeding.notes);
  late String _breedingDate = widget.breeding.breedingDate;
  late int _gestationDays = widget.breeding.gestationDays;
  late String? _boarId =
      widget.breeding.boarId.isEmpty ? null : widget.breeding.boarId;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<BoarController>().ensureLoaded();
    });
  }

  @override
  void dispose() {
    _notes.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    if (_boarId == null) {
      showSnack(context, 'Choose a boar', isError: true);
      return;
    }
    setState(() => _saving = true);
    try {
      await context.read<BreedingController>().updateBreeding(
            widget.breeding.id,
            breedingDate: _breedingDate,
            gestationDays: _gestationDays,
            boarId: _boarId,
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
    final boarCtrl = context.watch<BoarController>();
    // Non-archived boars, plus the breeding's current boar even if since
    // archived, plus a legacy free-text boarId so an edit never blanks it.
    final options = <_BoarOption>[
      for (final b in boarCtrl.activeBoars)
        _BoarOption(b.id, '${b.boarNumber} — ${b.breed}'),
    ];
    final current = _boarId;
    if (current != null && !options.any((o) => o.value == current)) {
      final boar = boarCtrl.boarById(current);
      options.add(
        _BoarOption(
          current,
          boar != null
              ? '${boar.boarNumber} — ${boar.breed} (archived)'
              : current,
        ),
      );
    }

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
          if (options.isEmpty)
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AppColors.neutral50,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppColors.neutral300),
              ),
              child: const Text(
                'No boars registered yet.',
                style: TextStyle(fontSize: 13, color: AppColors.neutral500),
              ),
            )
          else
            DropdownButtonFormField<String>(
              initialValue: _boarId,
              isExpanded: true,
              decoration: const InputDecoration(hintText: 'Choose a boar'),
              items: [
                for (final o in options)
                  DropdownMenuItem(
                    value: o.value,
                    child: Text(o.label, overflow: TextOverflow.ellipsis),
                  ),
              ],
              onChanged: _saving ? null : (v) => setState(() => _boarId = v),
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
            onPressed: options.isEmpty ? null : _submit,
          ),
        ],
      ),
    );
  }
}

class _BoarOption {
  const _BoarOption(this.value, this.label);
  final String value;
  final String label;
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
