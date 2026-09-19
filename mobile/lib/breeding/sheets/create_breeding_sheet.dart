import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/boar.dart';
import '../../models/sow.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../state/boar_controller.dart';
import '../../state/breeding_controller.dart';

const _standardGestationDays = 114;

/// Selectable Gestation Days for a given sow: always the 114-day standard,
/// plus that specific sow's own previously-recorded gestation length if she
/// has one. Never another sow's value.
List<int> _gestationOptionsFor(Sow? sow) {
  final options = <int>{_standardGestationDays};
  final previous = sow?.previousGestationDays;
  if (previous != null) options.add(previous);
  return options.toList()..sort();
}

/// Figma `modals/CreateBreedingModal.tsx` → `POST /api/breedings`.
Future<void> openCreateBreedingSheet(BuildContext context) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('createBreeding'),
    child: const _CreateBreedingForm(),
  );
}

class _CreateBreedingForm extends StatefulWidget {
  const _CreateBreedingForm();

  @override
  State<_CreateBreedingForm> createState() => _CreateBreedingFormState();
}

class _CreateBreedingFormState extends State<_CreateBreedingForm> {
  final _formKey = GlobalKey<FormState>();
  final _notes = TextEditingController();

  String? _sowId;
  String? _boarId;
  String _breedingDate = todayString();
  int _gestationDays = _standardGestationDays;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    // Boars power the required "Boar ID" picker.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<BoarController>().ensureLoaded();
    });
  }

  @override
  void dispose() {
    _notes.dispose();
    super.dispose();
  }

  Future<void> _submit(List<Sow> availableSows) async {
    if (!_formKey.currentState!.validate() || _sowId == null || _boarId == null) {
      if (_sowId == null) {
        showSnack(context, context.tRead('selectSowError'), isError: true);
      } else if (_boarId == null) {
        showSnack(context, context.tRead('selectBoarError'), isError: true);
      }
      return;
    }
    final sow = availableSows.firstWhere((s) => s.id == _sowId);
    setState(() => _saving = true);
    try {
      await context.read<BreedingController>().createBreeding(
            sowId: sow.id,
            sowNumber: sow.tagId,
            breed: sow.breed,
            breedingDate: _breedingDate,
            boarId: _boarId!,
            gestationDays: _gestationDays,
            notes: _notes.text.trim().isEmpty ? null : _notes.text.trim(),
          );
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, context.tRead('breedingRecordedMessage'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final available = context.select<BreedingController, List<Sow>>(
      (c) => c.sowsWithoutActiveBreeding,
    );
    final boars = context.select<BoarController, List<Boar>>(
      (c) => c.activeBoars,
    );
    Sow? selectedSow;
    for (final s in available) {
      if (s.id == _sowId) {
        selectedSow = s;
        break;
      }
    }
    final gestationOptions = _gestationOptionsFor(selectedSow);

    return Form(
      key: _formKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _Label(context.t('selectSow')),
          const SizedBox(height: 6),
          if (available.isEmpty)
            _MutedBox(context.t('noSowsAvailable'))
          else
            DropdownButtonFormField<String>(
              initialValue: _sowId,
              isExpanded: true,
              decoration: InputDecoration(hintText: context.t('chooseSow')),
              items: [
                for (final s in available)
                  DropdownMenuItem(
                    value: s.id,
                    child: Text('${s.tagId} - ${s.breed}'),
                  ),
              ],
              // A different sow may not have the previously-selected
              // Gestation Days as an option (that belonged to another sow) —
              // fall back to the 114-day standard rather than silently
              // keeping a value that no longer applies.
              onChanged: (v) => setState(() {
                _sowId = v;
                _gestationDays = _standardGestationDays;
              }),
            ),
          const SizedBox(height: 16),
          DateField(
            label: context.t('breedingDate'),
            value: _breedingDate,
            enabled: !_saving,
            onChanged: (v) => setState(() => _breedingDate = v),
          ),
          const SizedBox(height: 16),
          _Label(context.t('gestationDaysLabel')),
          const SizedBox(height: 6),
          DropdownButtonFormField<int>(
            initialValue: _gestationDays,
            isExpanded: true,
            items: [
              for (final d in gestationOptions)
                DropdownMenuItem(
                  value: d,
                  child: Text(
                    '$d days'
                    '${d == _standardGestationDays ? ' (${context.t('standard')})' : ' (${context.t('previousRecord')})'}',
                  ),
                ),
            ],
            onChanged: _saving
                ? null
                : (v) => setState(
                      () => _gestationDays = v ?? _standardGestationDays,
                    ),
          ),
          const SizedBox(height: 16),
          _Label(context.t('selectBoar')),
          const SizedBox(height: 6),
          if (boars.isEmpty)
            _MutedBox(
              context.t('noBoarsRegisteredLong'),
              tone: _BoxTone.error,
            )
          else
            DropdownButtonFormField<String>(
              initialValue: _boarId,
              isExpanded: true,
              decoration: InputDecoration(hintText: context.t('chooseBoar')),
              items: [
                for (final b in boars)
                  DropdownMenuItem(
                    value: b.id,
                    child: Text(
                      '${b.boarNumber} — ${b.breed}',
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
              ],
              onChanged: _saving ? null : (v) => setState(() => _boarId = v),
            ),
          const SizedBox(height: 16),
          _Label('${context.t('notes')} (${context.t('optional')})'),
          const SizedBox(height: 6),
          TextFormField(
            controller: _notes,
            enabled: !_saving,
            maxLines: 3,
            decoration: InputDecoration(hintText: context.t('notesPlaceholder')),
          ),
          const SizedBox(height: 24),
          PrimaryButton(
            label: context.t('createBreeding'),
            loading: _saving,
            onPressed: available.isEmpty || boars.isEmpty
                ? null
                : () => _submit(available),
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

enum _BoxTone { neutral, error }

class _MutedBox extends StatelessWidget {
  const _MutedBox(this.text, {this.tone = _BoxTone.neutral});
  final String text;
  final _BoxTone tone;
  @override
  Widget build(BuildContext context) {
    final isError = tone == _BoxTone.error;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: isError ? AppColors.red50 : AppColors.neutral50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: isError ? AppColors.red200 : AppColors.neutral300,
        ),
      ),
      child: Text(
        text,
        style: TextStyle(
          fontSize: 13,
          color: isError ? AppColors.red600 : AppColors.neutral500,
        ),
      ),
    );
  }
}
