import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../sow_condition/vaccination/farrowing_day_plan.dart';
import '../../state/breeding_controller.dart';
import '../../state/vaccination_controller.dart';
import '../../shared/widgets/confirm_dialog.dart';

/// Figma `modals/FarrowingResultModal.tsx` → `POST /api/breedings/:id/farrow`.
///
/// [lockDateToToday] — when recording from the Calendar's farrowing event,
/// the farrowing date is always "today" (the event the Owner is actually
/// completing right now) and is shown as a fixed, disabled field rather than
/// an editable date picker.
Future<void> openFarrowingResultSheet(
  BuildContext context,
  Breeding breeding, {
  bool lockDateToToday = false,
  // Correct an already-recorded farrowing (Owner).
  bool edit = false,
}) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead(edit ? 'editFarrowingRecord' : 'farrowingResult'),
    child: _FarrowingResultForm(
      breeding: breeding,
      lockDateToToday: lockDateToToday,
      edit: edit,
    ),
  );
}

class _FarrowingResultForm extends StatefulWidget {
  const _FarrowingResultForm({
    required this.breeding,
    this.lockDateToToday = false,
    this.edit = false,
  });

  final bool edit;

  final Breeding breeding;
  final bool lockDateToToday;

  @override
  State<_FarrowingResultForm> createState() => _FarrowingResultFormState();
}

class _FarrowingResultFormState extends State<_FarrowingResultForm> {
  final _formKey = GlobalKey<FormState>();
  final _total = TextEditingController();
  final _alive = TextEditingController();
  final _still = TextEditingController();
  final _mummified = TextEditingController();
  final _notes = TextEditingController();

  String _farrowingDate = todayString();
  bool _saving = false;
  final Set<String> _givenIds = {};

  /// Edit mode, her latest cycle only: "Recorded on the wrong sow? Remove
  /// this record" — asks first; she goes back to In Gestation.
  Future<void> _remove() async {
    final c = context.read<BreedingController>();
    final ok = await showConfirmDialog(
      context,
      icon: Icons.delete_outline_rounded,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red50,
      title: context.tRead('removeFarrowingTitle'),
      message: context.tRead('removeFarrowingMessage'),
      confirmLabel: context.tRead('removeFarrowingRecord'),
      confirmColor: AppColors.red600,
    );
    if (!ok || !mounted) return;
    setState(() => _saving = true);
    final nav = Navigator.of(context);
    try {
      await c.removeFarrowing(widget.breeding.id);
      if (!nav.mounted) return;
      nav.pop();
      showSnack(nav.context, nav.context.tRead('farrowingRecordRemoved'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  void initState() {
    super.initState();
    // Editing: start from what was recorded.
    final b = widget.breeding;
    if (widget.edit) {
      _farrowingDate = b.farrowingDate ?? _farrowingDate;
      _total.text = b.totalBorn?.toString() ?? '';
      _alive.text = b.bornAlive?.toString() ?? '';
      _still.text = (b.stillborn ?? 0).toString();
      _mummified.text = (b.mummified ?? 0).toString();
      _notes.text = b.farrowingNotes ?? '';
    }
  }

  @override
  void dispose() {
    _total.dispose();
    _alive.dispose();
    _still.dispose();
    _mummified.dispose();
    _notes.dispose();
    super.dispose();
  }

  int _int(TextEditingController c) => int.tryParse(c.text.trim()) ?? 0;

  bool get _allEntered =>
      _total.text.isNotEmpty &&
      _alive.text.isNotEmpty &&
      _still.text.isNotEmpty &&
      _mummified.text.isNotEmpty;

  bool get _sumMismatch =>
      _allEntered &&
      _int(_alive) + _int(_still) + _int(_mummified) != _int(_total);

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    if (_sumMismatch) return;

    // Captured before the await: the farrowing dates (and may tick off)
    // this cycle's vaccination plan, so it's refreshed afterwards.
    final vax = readVaxController<VaccinationController>(context);
    setState(() => _saving = true);
    if (widget.edit) {
      try {
        await context.read<BreedingController>().updateFarrowing(
              widget.breeding.id,
              farrowingDate: _farrowingDate,
              totalBorn: _int(_total),
              bornAlive: _int(_alive),
              stillborn: _int(_still),
              mummified: _int(_mummified),
              notes: _notes.text.trim(),
            );
        if (!mounted) return;
        Navigator.of(context).pop();
        showSnack(context, context.tRead('farrowingRecordUpdated'));
      } catch (error) {
        if (!mounted) return;
        setState(() => _saving = false);
        showSnack(context, describeError(error), isError: true);
      }
      return;
    }
    try {
      await context.read<BreedingController>().recordFarrowing(
            widget.breeding.id,
            farrowingDate: _farrowingDate,
            totalBorn: _int(_total),
            bornAlive: _int(_alive),
            stillborn: _int(_still),
            mummified: _int(_mummified),
            notes: _notes.text.trim().isEmpty ? null : _notes.text.trim(),
            completeVaccinationIds: _givenIds.toList(),
          );
      vax?.load(silent: true);
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, context.tRead('farrowingResultSaved'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final total = _int(_total);
    final sum = _int(_alive) + _int(_still) + _int(_mummified);
    final plan = widget.edit
        ? const <Never>[]
        : farrowingDayPlanFrom(
            watchVaxController<VaccinationController>(context),
            widget.breeding.id,
          );

    return Form(
      key: _formKey,
      onChanged: () => setState(() {}),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          DateField(
            label: context.t('farrowingDate'),
            value: _farrowingDate,
            enabled: !_saving && !widget.lockDateToToday,
            minDate: widget.breeding.breedingDate,
            maxDate: todayString(),
            onChanged: (v) => setState(() => _farrowingDate = v),
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                  child: _NumberField(
                      context.t('totalBorn'), _total, !_saving)),
              const SizedBox(width: 16),
              Expanded(
                  child: _NumberField(
                      context.t('bornAlive'), _alive, !_saving)),
            ],
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                  child: _NumberField(
                      context.t('stillborn'), _still, !_saving)),
              const SizedBox(width: 16),
              Expanded(
                  child: _NumberField(
                      context.t('mummified'), _mummified, !_saving)),
            ],
          ),
          if (_allEntered) ...[
            const SizedBox(height: 12),
            _SumHint(mismatch: _sumMismatch, total: total, sum: sum, alive: _int(_alive), still: _int(_still), mumm: _int(_mummified)),
          ],
          if (plan.isNotEmpty) ...[
            const SizedBox(height: 16),
            FarrowingDayChecklist(
              plan: plan,
              selectedIds: _givenIds,
              enabled: !_saving,
              onToggle: (id) => setState(
                () => _givenIds.contains(id)
                    ? _givenIds.remove(id)
                    : _givenIds.add(id),
              ),
            ),
          ],
          const SizedBox(height: 16),
          Align(
            alignment: Alignment.centerLeft,
            child: Text(
              '${context.t('notes')} (${context.t('optional')})',
              style: Theme.of(context)
                  .textTheme
                  .bodyMedium
                  ?.copyWith(fontSize: 14, fontWeight: FontWeight.w500),
            ),
          ),
          const SizedBox(height: 6),
          TextFormField(
            controller: _notes,
            enabled: !_saving,
            maxLines: 3,
            decoration: InputDecoration(
                hintText: context.t('additionalObservationsPlaceholder')),
          ),
          const SizedBox(height: 24),
          PrimaryButton(
            label: context.t(widget.edit ? 'updateFarrowingRecord' : 'saveFarrowingResult'),
            loading: _saving,
            onPressed: _sumMismatch ? null : _submit,
          ),
          if (widget.edit && context.watch<BreedingController>().isLatestCycle(widget.breeding)) ...[
            const SizedBox(height: 12),
            Wrap(
              alignment: WrapAlignment.center,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Text('${context.t('removeFarrowingPrompt')} ',
                    style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
                InkWell(
                  key: const Key('removeFarrowingRecord'),
                  onTap: _saving ? null : _remove,
                  child: Text(context.t('removeFarrowingLink'),
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.red600)),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

class _NumberField extends StatelessWidget {
  const _NumberField(this.label, this.controller, this.enabled);

  final String label;
  final TextEditingController controller;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: Theme.of(context)
              .textTheme
              .bodyMedium
              ?.copyWith(fontSize: 14, fontWeight: FontWeight.w500),
        ),
        const SizedBox(height: 6),
        TextFormField(
          controller: controller,
          enabled: enabled,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(hintText: '0'),
          validator: (v) {
            final n = int.tryParse((v ?? '').trim());
            if (n == null || n < 0) return context.t('enterANumber');
            return null;
          },
        ),
      ],
    );
  }
}

class _SumHint extends StatelessWidget {
  const _SumHint({
    required this.mismatch,
    required this.total,
    required this.sum,
    required this.alive,
    required this.still,
    required this.mumm,
  });

  final bool mismatch;
  final int total;
  final int sum;
  final int alive;
  final int still;
  final int mumm;

  @override
  Widget build(BuildContext context) {
    final color = mismatch ? AppColors.red700 : AppColors.emerald700;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      decoration: BoxDecoration(
        color: mismatch ? AppColors.red50 : AppColors.emerald50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: mismatch ? AppColors.red200 : AppColors.emerald200,
        ),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.info_rounded, size: 16, color: color),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              mismatch
                  ? context.t('farrowingCountsMismatch',
                      {'total': total, 'sum': sum})
                  : context.t('farrowingSummaryLine', {
                      'alive': alive,
                      'still': still,
                      'mumm': mumm,
                      'total': total,
                    }),
              style: TextStyle(fontSize: 14, color: color),
            ),
          ),
        ],
      ),
    );
  }
}
