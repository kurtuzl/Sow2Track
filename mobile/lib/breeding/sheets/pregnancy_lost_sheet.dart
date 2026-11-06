import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/gestation.dart';
import '../../core/vaccination_timeline.dart' show vaxAddDays;
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/snack.dart';
import '../../sow_condition/vaccination/farrowing_day_plan.dart';
import '../../state/breeding_controller.dart';
import '../../state/vaccination_controller.dart';
import '../../shared/widgets/highlight_frame.dart';
import '../../shared/widgets/form_notes.dart';
import '../../home/widgets/awaiting_confirmation_card.dart' show openRebreedFor;
import 'rebreed_ask_dialog.dart';
import '../../shared/widgets/pen_controls.dart';

/// "Pregnancy lost?" on a confirmed card — she came back into heat or
/// aborted before farrowing (`POST /api/breedings/:id/lost`). Kept as a
/// failed breeding (she moves to Needs Rebreeding), never deleted. Then it
/// asks: rebreed her now, not yet, or sell / cull her. Same as Web's
/// PregnancyLostModal + RebreedAskDialog.
Future<void> openPregnancyLostSheet(
  BuildContext context,
  Breeding breeding,
) async {
  // Taken now: her gestation card (this context) leaves its list on save.
  final root = Navigator.of(context, rootNavigator: true).context;
  final reason = await showAppBottomSheet<String>(
    context,
    title: context.tRead('pregnancyLostTitle', {'sow': breeding.sowNumber}),
    child: _PregnancyLostForm(
      breeding: breeding,
      // Moved to a farrowing pen: which pen she goes back to. Same as Web.
      pens: breeding.penMovedTo == null ? const [] : farmPensOf(context),
      sowPen: breeding.penMovedTo == null ? '' : sowPenOf(context, breeding.sowId),
    ),
  );
  if (reason == null || !root.mounted) return;
  final choice = await showRebreedAskDialog(
    root,
    sowTag: breeding.sowNumber,
  );
  if (!root.mounted) return;
  if (choice == 'rebreed') {
    final updated = root
        .read<BreedingController>()
        .breedings
        .where((b) => b.id == breeding.id)
        .firstOrNull;
    if (updated != null) await openRebreedFor(root, updated);
  }
}

// How a confirmed pregnancy is found to have failed (RRL 3.2.7 [51][52]; abortion [12]); "Other"
// needs a short note.
const _choices = [
  'returned-to-heat',
  'aborted',
  'negative-scan',
  'not-farrowed',
  'other',
];
const _noteMax = 200;

class _PregnancyLostForm extends StatefulWidget {
  const _PregnancyLostForm({required this.breeding, this.pens = const [], this.sowPen = ''});

  final Breeding breeding;

  /// The farm's pens (empty: not asked) and hers now.
  final List<String> pens;
  final String sowPen;

  @override
  State<_PregnancyLostForm> createState() => _PregnancyLostFormState();
}

class _PregnancyLostFormState extends State<_PregnancyLostForm> {
  String _lostDate = todayString();
  // Her pen before the farrowing pen, picked for her.
  late String _backPen = widget.breeding.penBeforeMove ?? '';
  String? _reason;
  final _note = TextEditingController();
  bool _saving = false;

  /// Save was pressed: what's missing shows in red.
  bool _tried = false;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  /// "Didn't farrow by her due date" — only from her due date.
  bool get _beforeDue =>
      _lostDate.compareTo(widget.breeding.expectedFarrowingDate) < 0;

  /// Gestation can run up to about 125 days (her due date is Day 114).
  String get _latestFarrowing =>
      vaxAddDays(widget.breeding.expectedFarrowingDate, 11);

  /// "Didn't farrow" before about Day 125: a note, never a block. Same as Web.
  bool get _mayStillFarrow =>
      _reason == 'not-farrowed' &&
      !_beforeDue &&
      _lostDate.compareTo(_latestFarrowing) < 0;
  bool get _blocked =>
      (_reason == 'other' && _note.text.trim().isEmpty) ||
      (_reason == 'not-farrowed' && _beforeDue);

  Future<void> _save() async {
    final reason = _reason;
    if (reason == null || _blocked || _lostDate.isEmpty) {
      setState(() => _tried = true);
      goToFirstProblem(context);
      return;
    }
    setState(() => _saving = true);
    final vax = readVaxController<VaccinationController>(context);
    try {
      await context.read<BreedingController>().markLost(
        widget.breeding.id,
        lostDate: _lostDate,
        reason: reason,
        note: reason == 'other' ? _note.text.trim() : null,
        backPen: widget.pens.isNotEmpty && _backPen.trim().isNotEmpty ? _backPen.trim() : null,
      );
      // Her open plans for this pregnancy are gone.
      await vax?.load(silent: true);
      if (vax != null && vax is! MyVaccinationController) {
        await vax.loadPreviousPlans();
      }
      if (!mounted) return;
      // The reason goes back, for the question that follows.
      Navigator.of(context).pop(reason);
      final c = context.read<BreedingController>();
      final overlay = Overlay.of(context, rootOverlay: true);
      final sowKey = JustDone.sow(widget.breeding.sowId);
      final moved = context.tRead('flashMovedHere');
      final undone = context.tRead('lostUndone', {'sow': widget.breeding.sowNumber});
      final id = widget.breeding.id;
      showSnack(
        context,
        context.tRead('pregnancyLostToast', {'sow': widget.breeding.sowNumber}),
        // Undo: pregnant again, her plans and tasks back.
        actionLabel: context.tRead('undoAction'),
        long: true,
        onAction: () => c
            .undoLost(id)
            .then((_) async {
              await vax?.load(silent: true);
              showSnackIn(overlay, undone);
              JustDone.mark([sowKey], moved);
            })
            .catchError((Object error) {
              showSnackIn(overlay, describeError(error), tone: SnackTone.error);
            }),
      );
      JustDone.mark([
        JustDone.sow(widget.breeding.sowId),
      ], context.tRead('flashMovedHere'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      key: const Key('pregnancyLostSheet'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          context.t('pregnancyLostHint'),
          style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
        ),
        const SizedBox(height: 16),
        DateField(
          label: context.t('pregnancyLostDate'),
          value: _lostDate,
          enabled: !_saving,
          minDate: widget.breeding.breedingDate,
          maxDate: todayString(),
          onChanged: (v) => setState(() => _lostDate = v),
          errorText: _tried && _lostDate.isEmpty ? context.t('pickDate') : null,
        ),
        const SizedBox(height: 16),
        Text(
          context.t('pregnancyLostReason'),
          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
        ),
        const SizedBox(height: 6),
        ProblemSpot(
          on: _tried && _reason == null,
          child: RadioGroup<String>(
            groupValue: _reason,
            onChanged: (v) {
              if (!_saving) setState(() => _reason = v);
            },
            child: Column(
              children: [
                for (final value in _choices)
                  RadioListTile<String>(
                    key: Key('lostReason-$value'),
                    value: value,
                    dense: true,
                    contentPadding: EdgeInsets.zero,
                    activeColor: AppColors.red600,
                    enabled: !(value == 'not-farrowed' && _beforeDue),
                    title: Text(context.t(lostReasonKeys[value]!)),
                    subtitle: value == 'not-farrowed' && _beforeDue
                        ? Text(
                            context.t('lostNotFarrowedFrom', {
                              'date': context.fmtDate(
                                widget.breeding.expectedFarrowingDate,
                              ),
                            }),
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppColors.neutral400,
                            ),
                          )
                        : null,
                  ),
                if (_mayStillFarrow)
                  FieldNote(
                    key: const Key('lostMayStillFarrow'),
                    tone: NoteTone.warn,
                    text: context.t('lostNotFarrowedLateNote', {
                      'date': context
                          .fmtDate(_latestFarrowing)
                          .replaceFirst(RegExp(r',? \d{4}$'), ''),
                    }),
                  ),
              ],
            ),
          ),
        ),
        FieldError(
          !_tried
              ? null
              : _reason == null
              ? context.t('pickWhatHappened')
              : _reason == 'not-farrowed' && _beforeDue
              ? context.t('lostNotFarrowedFrom', {
                  'date': context.fmtDate(
                    widget.breeding.expectedFarrowingDate,
                  ),
                })
              : null,
        ),
        if (_reason == 'other') ...[
          const SizedBox(height: 8),
          // Label above (with the red *), text-sm box — same as Web.
          Text.rich(
            TextSpan(
              text: '${context.t('lostOtherNoteLabel')} ',
              children: const [
                TextSpan(
                  text: '*',
                  style: TextStyle(color: AppColors.red500),
                ),
              ],
            ),
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w500,
              color: AppColors.neutral700,
            ),
          ),
          const SizedBox(height: 6),
          TextField(
            key: const Key('lostNote'),
            controller: _note,
            enabled: !_saving,
            maxLines: 2,
            maxLength: _noteMax,
            onChanged: (_) => setState(() {}),
            // Web's size: text-sm, px-3 py-2.
            style: const TextStyle(fontSize: 14, color: AppColors.neutral900),
            decoration: InputDecoration(
              isDense: true,
              contentPadding: const EdgeInsets.symmetric(
                horizontal: 12,
                vertical: 10,
              ),
              hintText: context.t('lostOtherNotePlaceholder'),
              hintStyle: const TextStyle(
                fontSize: 14,
                color: AppColors.neutral400,
              ),
              errorText: _tried && _note.text.trim().isEmpty
                  ? context.t('writeWhatHappened')
                  : null,
            ),
          ),
        ],
        if (widget.pens.isNotEmpty)
          PenPickField(
            key: const Key('lostBackPen'),
            label: context.t('penQBack'),
            hint: context.t('penBackHint'),
            pens: widget.pens,
            current: widget.sowPen,
            initial: _backPen,
            onChanged: (v) => _backPen = v,
          ),
        const SizedBox(height: 16),
        Row(
          children: [
            Expanded(
              child: OutlinedButton(
                onPressed: _saving ? null : () => Navigator.of(context).pop(),
                child: Text(context.t('cancel')),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: ElevatedButton(
                key: const Key('pregnancyLostSave'),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.red600,
                ),
                onPressed: _saving ? null : _save,
                child: Text(context.t('markPregnancyLost')),
              ),
            ),
          ],
        ),
      ],
    );
  }
}
