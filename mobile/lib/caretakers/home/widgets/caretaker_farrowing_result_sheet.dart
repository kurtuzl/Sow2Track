import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/app_colors.dart';
import '../../../core/date_utils.dart';
import '../../../core/errors.dart';
import '../../../i18n/t.dart';
import '../../../models/breeding.dart';
import '../../../shared/widgets/app_bottom_sheet.dart';
import '../../../shared/widgets/date_field.dart';
import '../../../shared/widgets/primary_button.dart';
import '../../../shared/widgets/snack.dart';
import '../../../shared/widgets/highlight_frame.dart' show JustDone;
import '../../../sow_condition/vaccination/farrowing_day_plan.dart';
import '../../../state/my_home_controller.dart';
import '../../../state/vaccination_controller.dart';
import '../../../shared/widgets/lucide_icons.dart';
import '../../../breeding/widgets/farrowing_sow_check.dart';
import '../../../core/vaccination_timeline.dart' show vaxAddDays;

/// Caretaker farrowing-result sheet — Phase 7. Visually and functionally
/// matches Owner's `breeding/sheets/farrowing_result_sheet.dart` /
/// Figma's `FarrowingResultModal.tsx` field-for-field (Farrowing Date, Total
/// Born, Born Alive, Stillborn, Mummified with a live sum-mismatch hint,
/// optional Notes), but submits via `MyHomeController.recordFarrowing`
/// (`POST /api/breedings/mine/:id/farrow`) instead of Owner's
/// `BreedingController` — a Caretaker's own data flow end to end, per the
/// established "duplicate rather than touch Owner files" precedent (this
/// form has no Owner-specific coupling; only the submit target differs).
/// [lockDateToToday] — when recording from the Calendar's farrowing event,
/// the farrowing date is always "today" and is shown as a fixed, disabled
/// field rather than an editable date picker (mirrors the Owner's
/// farrowing_result_sheet.dart).
Future<void> openCaretakerFarrowingResultSheet(
  BuildContext context,
  Breeding breeding, {
  bool lockDateToToday = false,
}) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('farrowingResult'),
    child: _CaretakerFarrowingResultForm(
      breeding: breeding,
      lockDateToToday: lockDateToToday,
    ),
  );
}

class _CaretakerFarrowingResultForm extends StatefulWidget {
  const _CaretakerFarrowingResultForm({
    required this.breeding,
    this.lockDateToToday = false,
  });

  final Breeding breeding;
  final bool lockDateToToday;

  @override
  State<_CaretakerFarrowingResultForm> createState() =>
      _CaretakerFarrowingResultFormState();
}

class _CaretakerFarrowingResultFormState
    extends State<_CaretakerFarrowingResultForm> {
  final _formKey = GlobalKey<FormState>();
  final _total = TextEditingController();
  final _alive = TextEditingController();
  final _still = TextEditingController();
  final _mummified = TextEditingController();
  final _notes = TextEditingController();

  String _farrowingDate = todayString();
  bool _saving = false;
  final Set<String> _givenIds = {};
  final Set<String> _givenNames = {};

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

  ({String min, String max}) get _limits {
    final b = widget.breeding;
    final today = todayString();
    final latest = [today, vaxAddDays(b.breedingDate, 125)]..sort();
    final earliest = vaxAddDays(b.breedingDate, 105);
    return earliest.compareTo(latest.first) <= 0
        ? (min: earliest, max: latest.first)
        : (min: b.breedingDate, max: today);
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    if (_sumMismatch) return;
    // One last look — is this the right sow?
    final ok = await confirmFarrowingSow(
      context,
      breeding: widget.breeding,
      date: _farrowingDate,
      total: _int(_total),
      alive: _int(_alive),
      dueAround: sowsDueAround(context.read<MyHomeController>().breedings, widget.breeding, _farrowingDate),
      sow: context.read<MyHomeController>().sowById(widget.breeding.sowId),
    );
    if (!ok || !mounted) return;

    // Captured before the await: the farrowing dates (and may tick off)
    // this cycle's vaccination plan, so it's refreshed afterwards.
    final vax = readVaxController<MyVaccinationController>(context);
    setState(() => _saving = true);
    try {
      await context.read<MyHomeController>().recordFarrowing(
            widget.breeding.id,
            farrowingDate: _farrowingDate,
            totalBorn: _int(_total),
            bornAlive: _int(_alive),
            stillborn: _int(_still),
            mummified: _int(_mummified),
            notes: _notes.text.trim().isEmpty ? null : _notes.text.trim(),
            completeVaccinationIds: _givenIds.toList(),
            recordGivenNames: _givenNames.toList(),
          );
      vax?.load(silent: true);
      if (!mounted) return;
      final home = context.read<MyHomeController>();
      final overlay = Overlay.of(context, rootOverlay: true);
      final sowKey = JustDone.sow(widget.breeding.sowId);
      final moved = context.tRead('flashMovedHere');
      final undone = context.tRead('farrowUndone', {'sow': widget.breeding.sowNumber});
      final id = widget.breeding.id;
      Navigator.of(context).pop();
      showSnack(
        context,
        context.tRead('farrowingResultSaved'),
        // Undo (their own, within 5 minutes): back in gestation.
        actionLabel: context.tRead('undoAction'),
        long: true,
        onAction: () => home
            .undoFarrowing(id)
            .then((_) async {
              await vax?.load(silent: true);
              showSnackIn(overlay, undone);
              JustDone.mark([sowKey], moved);
            })
            .catchError((Object error) {
              showSnackIn(overlay, describeError(error), tone: SnackTone.error);
            }),
      );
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
    final plan = farrowingDayPlanFrom(
      watchVaxController<MyVaccinationController>(context),
      widget.breeding.id,
    );

    return Form(
      key: _formKey,
      onChanged: () => setState(() {}),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Who you're recording, big and clear.
          FarrowingSowCard(
            breeding: widget.breeding,
            date: _farrowingDate,
            dueAround: sowsDueAround(context.watch<MyHomeController>().breedings, widget.breeding, _farrowingDate),
            sow: context.watch<MyHomeController>().sowById(widget.breeding.sowId),
          ),
          const SizedBox(height: 16),
          DateField(
            label: context.t('farrowingDate'),
            value: _farrowingDate,
            enabled: !_saving && !widget.lockDateToToday,
            // Only allowed days: Day 105–125 after breeding, not in the future.
            minDate: _limits.min,
            maxDate: _limits.max,
            onChanged: (v) => setState(() => _farrowingDate = v),
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(child: _NumberField(context.t('totalBorn'), _total, !_saving)),
              const SizedBox(width: 16),
              Expanded(child: _NumberField(context.t('bornAlive'), _alive, !_saving)),
            ],
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(child: _NumberField(context.t('stillborn'), _still, !_saving)),
              const SizedBox(width: 16),
              Expanded(
                  child: _NumberField(context.t('mummified'), _mummified, !_saving)),
            ],
          ),
          if (_allEntered) ...[
            const SizedBox(height: 12),
            _SumHint(
              mismatch: _sumMismatch,
              total: total,
              sum: sum,
              alive: _int(_alive),
              still: _int(_still),
              mumm: _int(_mummified),
            ),
          ],
          // Always asked on a new farrowing: planned + suggested care.
          if (true) ...[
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
              selectedNames: _givenNames,
              onToggleName: (name) => setState(
                () => _givenNames.contains(name)
                    ? _givenNames.remove(name)
                    : _givenNames.add(name),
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
            decoration:
                InputDecoration(hintText: context.t('additionalObservationsPlaceholder')),
          ),
          const SizedBox(height: 24),
          PrimaryButton(
            label: context.t('saveFarrowingResult'),
            loading: _saving,
            onPressed: _sumMismatch ? null : _submit,
          ),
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
            if (n == null || n < 0) return context.tRead('enterANumber');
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
        border: Border.all(color: mismatch ? AppColors.red200 : AppColors.emerald200),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          LucideIcon(Lucide.info, size: 16, color: color),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              mismatch
                  ? context.t('farrowingCountsMismatch', {'total': total, 'sum': sum})
                  : context.t('farrowingSummaryLine',
                      {'alive': alive, 'still': still, 'mumm': mumm, 'total': total}),
              style: TextStyle(fontSize: 14, color: color),
            ),
          ),
        ],
      ),
    );
  }
}
