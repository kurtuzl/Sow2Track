import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/gestation.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/vaccination_record.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/form_notes.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../state/boar_controller.dart';
import '../../state/breeding_controller.dart';
import '../../core/edit_consequences.dart';
import '../../shared/widgets/confirm_dialog.dart';
import '../../sow_condition/vaccination/farrowing_day_plan.dart'
    show watchVaxController;
import '../../state/pregnancy_check_controller.dart';
import '../../state/health_assessment_controller.dart';
import '../../models/health_assessment.dart';
import '../../state/vaccination_controller.dart';
import '../widgets/edit_consequences_notes.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/highlight_frame.dart';

const _standardGestationDays = 114;

/// Figma `modals/EditBreedingModal.tsx` → `PATCH /api/breedings/:id`.
Future<void> openEditBreedingSheet(BuildContext context, Breeding breeding) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('editBreedingTitle'),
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
  late final TextEditingController _notes = TextEditingController(
    text: widget.breeding.notes,
  );
  late String _breedingDate = widget.breeding.breedingDate;
  late String? _boarId = widget.breeding.boarId.isEmpty
      ? null
      : widget.breeding.boarId;
  bool _saving = false;

  // Gestation Days is fixed — not user-editable here. A breeding keeps
  // whatever value it already has (almost always the 114-day standard);
  // editing never changes it.
  int get _gestationDays => widget.breeding.gestationDays;

  /// Her last farrowing on another cycle (an active breeding only), or null.
  String? _otherLastFarrowing(BuildContext context) {
    if (widget.breeding.completed) return null;
    final others = context
        .read<BreedingController>()
        .breedings
        .where((b) => b.id != widget.breeding.id)
        .toList();
    return lastFarrowingOf(others, widget.breeding.sowId);
  }

  String? _canBreedFrom(BuildContext context) {
    final last = _otherLastFarrowing(context);
    if (last == null) return null;
    final d = parseDate(last)!;
    return dateString(DateTime(d.year, d.month, d.day + 1));
  }

  /// A changed date on or before her last farrowing — said under the date,
  /// and Update waits (an unchanged date is left alone).
  bool _dateTooEarly(BuildContext context) {
    final from = _canBreedFrom(context);
    return from != null &&
        _breedingDate != widget.breeding.breedingDate &&
        _breedingDate.compareTo(from) < 0;
  }

  String? _minDate(BuildContext context) {
    final from = _canBreedFrom(context);
    final prev = _previousAttemptDate;
    if (from == null) return prev;
    if (prev == null) return from;
    return from.compareTo(prev) > 0 ? from : prev;
  }

  // Picker range (same rules as the server): on/after the previous
  // unsuccessful attempt, never in the future (Philippine time), and never
  // after an existing farrowing date.
  String? get _previousAttemptDate {
    final attempts = widget.breeding.breedingAttempts;
    return attempts.length > 1 ? attempts[attempts.length - 2].date : null;
  }

  String get _latestBreedingDate {
    final today = todayString();
    final farrowed = widget.breeding.farrowingDate;
    return farrowed != null && farrowed.compareTo(today) < 0 ? farrowed : today;
  }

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

  /// What a corrected date changes (null when nothing does).
  BreedingEditPreview? _preview(BuildContext context, {bool listen = true}) {
    if (_breedingDate == widget.breeding.breedingDate || _dateTooEarly(context)) {
      return null;
    }
    final vax = listen
        ? watchVaxController<VaccinationController>(context)
        : null;
    if (vax != null) _records = vax.records;
    final checks = listen
        ? context.watch<PregnancyCheckController?>()
        : context.read<PregnancyCheckController?>();
    final health = listen
        ? context.watch<HealthAssessmentController?>()
        : context.read<HealthAssessmentController?>();
    return breedingEditPreview(
      breeding: widget.breeding,
      newBreedingDate: _breedingDate,
      records: vax?.records ?? _records,
      checks: checks?.checks ?? const [],
      openHeatTasks: checks?.openTasks ?? const [],
      healthCheckDates: [
        for (final a in health?.assessments ?? const <HealthAssessment>[])
          if (a.breedingId == widget.breeding.id) a.assessmentDate,
      ],
      today: todayString(),
    );
  }

  /// Care records (kept for the check on Save).
  List<VaccinationRecord> _records = const [];

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    if (_boarId == null) {
      showSnack(context, context.tRead('selectBoarError'), isError: true);
      return;
    }
    // Something to look at (amber): ask once.
    if (_preview(context, listen: false)?.warns ?? false) {
      final ok = await showConfirmDialog(
        context,
        icon: Lucide.triangleAlert,
        iconColor: AppColors.amber600,
        iconBackground: AppColors.amber100,
        title: context.tRead('editSaveAnywayTitle'),
        message: context.tRead('editSaveAnywayBody'),
        confirmLabel: context.tRead('saveAnyway'),
        confirmColor: AppColors.amber600,
      );
      if (!ok || !mounted) return;
    }
    setState(() => _saving = true);
    try {
      final moved = await context.read<BreedingController>().updateBreeding(
        widget.breeding.id,
        breedingDate: _breedingDate,
        gestationDays: _gestationDays,
        boarId: _boarId,
        notes: _notes.text.trim(),
      );
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(
        context,
        movedSnack(context, moved) ?? context.tRead('breedingUpdatedMessage'),
      );
      JustDone.mark([JustDone.sow(widget.breeding.sowId)], context.tRead('flashUpdated'));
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
              ? '${boar.boarNumber} — ${boar.breed} ${context.t('archivedTag')}'
              : current,
        ),
      );
    }

    return Form(
      key: _formKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _Label(context.t('sowLabel')),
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
            label: context.t('breedingDate'),
            value: _breedingDate,
            enabled: !_saving,
            minDate: _minDate(context),
            maxDate: _latestBreedingDate,
            onChanged: (v) => setState(() => _breedingDate = v),
          ),
          // What a corrected date changes — before saving.
          BreedingEditNotes(preview: _preview(context)),
          // Why the date can't go earlier — said up front (red if it does).
          if (_canBreedFrom(context) != null) ...[
            const SizedBox(height: 8),
            FieldNote(
              key: const Key('editBreedingDateNote'),
              tone: _dateTooEarly(context) ? NoteTone.error : NoteTone.info,
              text: context.t('canBreedFrom', {
                'sow': widget.breeding.sowNumber,
                'date': context.fmtDate(_otherLastFarrowing(context)),
                'from': context.fmtDate(_canBreedFrom(context)),
              }),
            ),
          ],
          const SizedBox(height: 16),
          _Label(context.t('gestationDaysLabel')),
          const SizedBox(height: 6),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            decoration: BoxDecoration(
              color: AppColors.neutral50,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.neutral200),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  '$_gestationDays days',
                  style: const TextStyle(color: AppColors.neutral700),
                ),
                if (_gestationDays == _standardGestationDays)
                  Text(
                    context.t('standard'),
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.neutral500,
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          _Label(context.t('selectBoar')),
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
              child: Text(
                context.t('noBoarsRegisteredYet'),
                style: const TextStyle(
                  fontSize: 13,
                  color: AppColors.neutral500,
                ),
              ),
            )
          else
            DropdownButtonFormField<String>(
              initialValue: _boarId,
              isExpanded: true,
              decoration: InputDecoration(hintText: context.t('chooseBoar')),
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
          _Label(context.t('notes')),
          const SizedBox(height: 6),
          TextFormField(
            controller: _notes,
            enabled: !_saving,
            maxLines: 3,
            decoration: InputDecoration(
              hintText: context.t('notesPlaceholder'),
            ),
          ),
          const SizedBox(height: 24),
          PrimaryButton(
            label: context.t('updateBreeding'),
            loading: _saving,
            onPressed:
                options.isEmpty ||
                    _dateTooEarly(context) ||
                    _preview(context)?.block != null
                ? null
                : _submit,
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
      style: Theme.of(context).textTheme.bodyMedium
          ?.copyWith(fontSize: 14, fontWeight: FontWeight.w500),
    ),
  );
}
