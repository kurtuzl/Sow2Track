import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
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
import '../../state/sow_controller.dart';
import '../../state/vaccination_controller.dart';
import '../../shared/widgets/confirm_dialog.dart';
import '../../core/gestation.dart';
import '../../shared/widgets/form_notes.dart';
import '../../core/edit_consequences.dart';
import '../widgets/edit_consequences_notes.dart';
import '../widgets/farrowing_sow_check.dart';
import 'remove_farrowing_dialog.dart';
import '../../core/vaccination_timeline.dart' show vaxAddDays;
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/highlight_frame.dart';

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

  /// Save was pressed: what's missing shows in red.
  bool _tried = false;
  final Set<String> _givenIds = {};
  final Set<String> _givenNames = {};

  /// Edit mode, her latest cycle only: "Recorded on the wrong sow? Remove
  /// this record" — asks what is true now (still pregnant only up to Day
  /// 125; or she didn't farrow → Needs Rebreeding; or just fix the date).
  Future<void> _remove() async {
    final c = context.read<BreedingController>();
    final b = widget.breeding;
    final records =
        readVaxController<VaccinationController>(context)?.records ?? const [];
    final choice = await showRemoveFarrowingDialog(
      context,
      breeding: b,
      doneLitterCare: records
          .where(
            (r) =>
                r.breedingId == b.id &&
                r.completed &&
                (b.farrowingDate ?? '').isNotEmpty &&
                (r.completedDate ?? '').compareTo(b.farrowingDate!) >= 0,
          )
          .length,
    );
    // "She farrowed on another date": stay here and fix the date.
    if (choice == null || choice.outcome == 'other-date' || !mounted) return;
    setState(() => _saving = true);
    final nav = Navigator.of(context);
    try {
      await c.removeFarrowing(
        b.id,
        outcome: choice.outcome,
        lostDate: choice.lostDate,
      );
      if (!nav.mounted) return;
      nav.pop();
      if (choice.outcome == 'not-farrowed') {
        showSnack(
          nav.context,
          nav.context.tRead('farrowingRemovedNotFarrowed'),
        );
      } else {
        // The wrong sow: offer to record it on the right one (Breeding & Farrowing).
        final router = GoRouter.of(nav.context);
        showSnack(
          nav.context,
          nav.context.tRead('fixRemovedWrongSow', {'sow': b.sowNumber}),
          actionLabel: nav.context.tRead('fixRecordOnRightSow'),
          onAction: () => router.go('/'),
        );
      }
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

  /// Real-farm limits: Day 105–125 (an unchanged date on an edit is left
  /// alone), 1–30 piglets. Shown on the form; Save waits until it's fixed.
  String? _limitError(BuildContext context) {
    final b = widget.breeding;
    final issue = !widget.edit || _farrowingDate != b.farrowingDate
        ? farrowingDayIssue(b.breedingDate, _farrowingDate)
        : null;
    if (issue != null) {
      return context.t(
        issue.kind == 'early' ? 'farrowTooEarly' : 'farrowTooLate',
        {'n': issue.day},
      );
    }
    final total = _int(_total);
    if (_allEntered && total == 0) return context.t('noPigletsAtAll');
    if (total > maxLitter) return context.t('litterTooBig', {'n': total});
    return null;
  }

  /// Editing the farrowing date: it must be before her next breeding, and
  /// before her weaning (said up front).
  String? _overlapError(BuildContext context, {bool listen = true}) {
    if (!widget.edit || _farrowingDate == widget.breeding.farrowingDate) {
      return null;
    }
    String say(String key, Map<String, Object> values) =>
        listen ? context.t(key, values) : context.tRead(key, values);
    final all = listen
        ? context.watch<BreedingController>().breedings
        : context.read<BreedingController>().breedings;
    final next = nextBreedingAfter(all, widget.breeding);
    if (next != null && _farrowingDate.compareTo(next) >= 0) {
      return say('editNextBreeding', {'date': formatDate(next)});
    }
    final weaned = widget.breeding.weanedOn;
    if (weaned != null &&
        weaned.isNotEmpty &&
        _farrowingDate.compareTo(weaned) >= 0) {
      return say('farrowBeforeWeaning', {'date': formatDate(weaned)});
    }
    return null;
  }

  /// The calendar only offers allowed days: Day 105–125 after breeding, not
  /// in the future, before her weaning and her next breeding.
  ({String min, String max}) _dateLimits(BuildContext context) {
    final b = widget.breeding;
    final today = todayString();
    final next = nextBreedingAfter(
      context.watch<BreedingController>().breedings,
      b,
    );
    final caps = [
      today,
      vaxAddDays(b.breedingDate, 125),
      if (widget.edit && (b.weanedOn ?? '').isNotEmpty)
        vaxAddDays(b.weanedOn!, -1),
      if (next != null) vaxAddDays(next, -1),
    ]..sort();
    final earliest = vaxAddDays(b.breedingDate, 105);
    return earliest.compareTo(caps.first) <= 0
        ? (min: earliest, max: caps.first)
        : (min: b.breedingDate, max: today);
  }

  /// Farrowed: other sows due within 3 days of this date.
  List<Breeding> _dueAround(BuildContext context, {bool listen = true}) =>
      widget.edit
      ? const []
      : sowsDueAround(
          listen
              ? context.watch<BreedingController>().breedings
              : context.read<BreedingController>().breedings,
          widget.breeding,
          _farrowingDate,
        );

  /// What a corrected farrowing date changes (null when nothing does).
  FarrowingEditPreview? _editPreview(
    BuildContext context, {
    bool listen = true,
  }) {
    if (!widget.edit || _overlapError(context, listen: listen) != null) {
      return null;
    }
    final vax = listen
        ? watchVaxController<VaccinationController>(context)
        : readVaxController<VaccinationController>(context);
    return farrowingEditPreview(
      breeding: widget.breeding,
      newFarrowingDate: _farrowingDate,
      records: vax?.records ?? const [],
      today: todayString(),
    );
  }

  Future<void> _submit() async {
    // Every empty or wrong number turns red at once; the sheet goes to the
    // first.
    setState(() => _tried = true);
    final formOk = _formKey.currentState!.validate();
    if (!formOk || _farrowingDate.isEmpty) {
      goToFirstProblem(context);
      return;
    }
    if (_sumMismatch || _limitError(context) != null) return;
    if (_overlapError(context, listen: false) != null) return;
    // Something to look at (amber): ask once.
    if (_editPreview(context, listen: false)?.warns ?? false) {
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
    // 26–30 piglets: asked once before saving.
    if (_int(_total) > bigLitter) {
      final ok = await showConfirmDialog(
        context,
        icon: Lucide.users,
        iconColor: AppColors.amber600,
        iconBackground: AppColors.amber100,
        title: context.tRead('bigLitterTitle', {'n': _int(_total)}),
        message: context.tRead('bigLitterBody'),
        confirmLabel: context.tRead('saveAnyway'),
        confirmColor: AppColors.emerald600,
      );
      if (!ok || !mounted) return;
    }

    // A new farrowing: one last look — is this the right sow?
    if (!widget.edit) {
      final ok = await confirmFarrowingSow(
        context,
        breeding: widget.breeding,
        date: _farrowingDate,
        total: _int(_total),
        alive: _int(_alive),
        dueAround: _dueAround(context, listen: false),
        sow: context.read<SowController?>()?.sowById(widget.breeding.sowId),
      );
      if (!ok || !mounted) return;
    }

    // Captured before the await: the farrowing dates (and may tick off)
    // this cycle's vaccination plan, so it's refreshed afterwards.
    final vax = readVaxController<VaccinationController>(context);
    setState(() => _saving = true);
    if (widget.edit) {
      try {
        final moved = await context.read<BreedingController>().updateFarrowing(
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
        showSnack(
          context,
          movedSnack(context, moved) ?? context.tRead('farrowingRecordUpdated'),
        );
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
        recordGivenNames: _givenNames.toList(),
      );
      vax?.load(silent: true);
      if (!mounted) return;
      final breedings = context.read<BreedingController>();
      final overlay = Overlay.of(context, rootOverlay: true);
      final sowKey = JustDone.sow(widget.breeding.sowId);
      final moved = context.tRead('flashMovedHere');
      final undone = context.tRead('farrowUndone', {'sow': widget.breeding.sowNumber});
      final id = widget.breeding.id;
      Navigator.of(context).pop();
      showSnack(
        context,
        context.tRead('farrowingResultSaved'),
        // Undo: the record goes (still pregnant), care ticked back to planned.
        actionLabel: context.tRead('undoAction'),
        long: true,
        onAction: () => breedings
            .removeFarrowing(id)
            .then((_) async {
              await vax?.load(silent: true);
              showSnackIn(overlay, undone);
              JustDone.mark([sowKey], moved);
            })
            .catchError((Object error) {
              showSnackIn(overlay, describeError(error), tone: SnackTone.error);
            }),
      );
      JustDone.mark([sowKey], context.tRead(widget.edit ? 'flashUpdated' : 'flashMovedHere'));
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
      // After Save: each red message goes as soon as it is fixed.
      autovalidateMode: _tried
          ? AutovalidateMode.always
          : AutovalidateMode.disabled,
      onChanged: () => setState(() {}),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Farrowed: who you're recording, big and clear.
          if (!widget.edit) ...[
            FarrowingSowCard(
              breeding: widget.breeding,
              date: _farrowingDate,
              dueAround: _dueAround(context),
              sow: context.watch<SowController?>()?.sowById(
                widget.breeding.sowId,
              ),
            ),
            const SizedBox(height: 16),
          ],
          DateField(
            label: context.t('farrowingDate'),
            value: _farrowingDate,
            enabled: !_saving && !widget.lockDateToToday,
            minDate: _dateLimits(context).min,
            maxDate: _dateLimits(context).max,
            onChanged: (v) => setState(() => _farrowingDate = v),
            errorText: _tried && _farrowingDate.isEmpty
                ? context.t('pickFarrowingDate')
                : null,
          ),
          if (_overlapError(context) case final overlap?) ...[
            const SizedBox(height: 8),
            FieldNote(
              key: const Key('editFarrowingOverlap'),
              tone: NoteTone.error,
              text: overlap,
            ),
          ],
          FarrowingEditNotes(preview: _editPreview(context)),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: _NumberField(context.t('totalBorn'), _total, !_saving),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: _NumberField(context.t('bornAlive'), _alive, !_saving),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: _NumberField(context.t('stillborn'), _still, !_saving),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: _NumberField(
                  context.t('mummified'),
                  _mummified,
                  !_saving,
                ),
              ),
            ],
          ),
          // No live piglets: nothing to give piglet care to.
          if (_alive.text.trim().isNotEmpty && _int(_alive) == 0) ...[
            const SizedBox(height: 12),
            Container(
              key: const Key('noLivePigletsNote'),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.amber50,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppColors.amber200),
              ),
              child: Text(
                context.t('noLivePigletsNote'),
                style: const TextStyle(fontSize: 13, color: AppColors.amber700),
              ),
            ),
          ],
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
          if (!widget.edit) ...[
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
              style: Theme.of(context).textTheme.bodyMedium
                  ?.copyWith(fontSize: 14, fontWeight: FontWeight.w500),
            ),
          ),
          const SizedBox(height: 6),
          TextFormField(
            controller: _notes,
            enabled: !_saving,
            maxLines: 3,
            decoration: InputDecoration(
              hintText: context.t('additionalObservationsPlaceholder'),
            ),
          ),
          if (_limitError(context) == null &&
              _int(_total) > bigLitter &&
              _int(_total) <= maxLitter) ...[
            const SizedBox(height: 12),
            FieldNote(
              key: const Key('bigLitterNote'),
              tone: NoteTone.warn,
              text: context.t('bigLitterNote', {'n': _int(_total)}),
            ),
          ],
          if (_limitError(context) case final error?) ...[
            const SizedBox(height: 16),
            Container(
              key: const Key('farrowingLimitError'),
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.red50,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppColors.red200),
              ),
              child: Text(
                error,
                style: const TextStyle(fontSize: 13, color: AppColors.red700),
              ),
            ),
          ],
          const SizedBox(height: 24),
          StillNeeded(
            tried: _tried,
            items: [
              if (_total.text.trim().isEmpty) context.t('totalBorn'),
              if (_alive.text.trim().isEmpty) context.t('bornAlive'),
              if (_still.text.trim().isEmpty) context.t('stillborn'),
              if (_mummified.text.trim().isEmpty) context.t('mummified'),
            ],
          ),
          PrimaryButton(
            label: context.t(
              widget.edit ? 'updateFarrowingRecord' : 'saveFarrowingResult',
            ),
            loading: _saving,
            onPressed:
                _sumMismatch ||
                    _limitError(context) != null ||
                    _overlapError(context) != null
                ? null
                : _submit,
          ),
          if (widget.edit &&
              context.watch<BreedingController>().isLatestCycle(
                widget.breeding,
              )) ...[
            const SizedBox(height: 12),
            // Calm grey link: no red until you're inside the window.
            Center(
              child: InkWell(
                key: const Key('removeFarrowingRecord'),
                onTap: _saving ? null : _remove,
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    vertical: 4,
                    horizontal: 6,
                  ),
                  child: Text(
                    context.t('fixFarrowingLink'),
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w500,
                      color: AppColors.neutral600,
                      decoration: TextDecoration.underline,
                      decorationColor: AppColors.neutral400,
                    ),
                  ),
                ),
              ),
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
          style: Theme.of(context).textTheme.bodyMedium
              ?.copyWith(fontSize: 14, fontWeight: FontWeight.w500),
        ),
        const SizedBox(height: 6),
        TextFormField(
          controller: controller,
          enabled: enabled,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(hintText: '0'),
          validator: (v) {
            final text = (v ?? '').trim();
            if (text.isEmpty) return context.tRead('enterNumberOrZero');
            final n = int.tryParse(text);
            if (n == null || n < 0) return context.tRead('enterWholeNumber');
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
          LucideIcon(Lucide.info, size: 16, color: color),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              mismatch
                  ? context.t('farrowingCountsMismatch', {
                      'total': total,
                      'sum': sum,
                    })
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
