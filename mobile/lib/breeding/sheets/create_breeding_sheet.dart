import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/gestation.dart';
import '../../i18n/t.dart';
import '../../models/boar.dart';
import '../../models/sow.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/confirm_dialog.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../state/boar_controller.dart';
import '../../state/breeding_controller.dart';
import '../../shared/widgets/form_notes.dart';
import '../../core/litter_care.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../sow_condition/vaccination/farrowing_day_plan.dart'
    show watchVaxController, readVaxController;
import '../../state/vaccination_controller.dart';
import '../../core/vaccination_timeline.dart'
    show vaxAddDays, vaxDaysBetween, lactationWindowDays;

const _standardGestationDays = 114;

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
  /// The note under Breeding Date: a date too early (the only hard rule),
  /// or — no date yet — when it usually makes sense to breed her (Day 25–35).
  String _dateNote(
    BuildContext context,
    String sow,
    String farrowed,
    String earliest,
    bool tooEarly,
  ) {
    if (tooEarly) {
      return context.t('breedDateMustBeAfter', {
        'date': context.fmtDate(farrowed),
        'from': context.fmtDate(earliest),
      });
    }
    final today = todayString();
    if (vaxDaysBetween(farrowed, today) > lactationWindowDays) {
      return context.t('canBreedFrom', {
        'sow': sow,
        'date': context.fmtDate(farrowed),
        'from': context.fmtDate(earliest),
      });
    }
    final key = farrowed == today
        ? 'breedFarrowedToday'
        : farrowed == vaxAddDays(today, -1)
        ? 'breedFarrowedYesterday'
        : 'breedFarrowedOn';
    return '${context.t(key, {'sow': sow, 'date': context.fmtDate(farrowed)})} '
        '${context.t(earliest.compareTo(today) > 0 ? 'breedUsualWindowFuture' : 'breedUsualWindow', {'from': context.fmtDate(vaxAddDays(farrowed, 25)), 'to': context.fmtDate(vaxAddDays(farrowed, 35)), 'earliest': context.fmtDate(earliest)})}';
  }

  /// Care records asked for once (to say what stays open / closes).
  bool _askedVax = false;

  /// "If you breed her now: • piglets' care stays open … • her own care
  /// closes …", or null when nothing is open.
  String? _careText(
    BuildContext context,
    ({String weaning, int pigletOpen, int sowOpen})? care, {
    bool listen = true,
  }) {
    if (care == null || (care.pigletOpen == 0 && care.sowOpen == 0)) {
      return null;
    }
    String tr(String key, [Map<String, Object>? v]) =>
        listen ? context.t(key, v) : context.tRead(key, v);
    return [
      tr('breedIfNow'),
      if (care.pigletOpen > 0)
        '• ${tr('breedPigletCareOpen', {'date': listen ? context.fmtDate(care.weaning) : context.fmtDateRead(care.weaning), 'n': care.pigletOpen})}',
      if (care.sowOpen > 0)
        '• ${tr('breedSowCareCloses', {'n': care.sowOpen})}',
    ].join('\n');
  }

  final _formKey = GlobalKey<FormState>();
  final _notes = TextEditingController();

  String? _sowId;
  String? _boarId;
  String _breedingDate = todayString();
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

  String? _minBreedingDate(BuildContext context) {
    final sowId = _sowId;
    if (sowId == null) return null;
    final last = lastFarrowingOf(
      context.read<BreedingController>().breedings,
      sowId,
    );
    if (last == null) return null;
    final d = parseDate(last)!;
    return dateString(DateTime(d.year, d.month, d.day + 1));
  }

  Future<void> _submit(List<Sow> availableSows) async {
    if (!_formKey.currentState!.validate() ||
        _sowId == null ||
        _boarId == null) {
      if (_sowId == null) {
        showSnack(context, context.tRead('selectSowError'), isError: true);
      } else if (_boarId == null) {
        showSnack(context, context.tRead('selectBoarError'), isError: true);
      }
      return;
    }
    final sow = availableSows.firstWhere((s) => s.id == _sowId);
    // Two cycles can't overlap: bred after her last farrowing.
    final lastFarrowing = lastFarrowingOf(
      context.read<BreedingController>().breedings,
      sow.id,
    );
    if (lastFarrowing != null && _breedingDate.compareTo(lastFarrowing) <= 0) {
      showSnack(
        context,
        context.tRead('breedingAfterFarrowing', {
          'date': context.fmtDateRead(lastFarrowing),
        }),
        isError: true,
      );
      return;
    }
    // Still nursing her last litter: say so first.
    final day = nursingDayOf(
      context.read<BreedingController>().breedings,
      sow.id,
      _breedingDate,
    );
    if (day != null) {
      final ok = await showConfirmDialog(
        context,
        icon: Icons.child_friendly_outlined,
        iconColor: AppColors.amber600,
        iconBackground: AppColors.amber100,
        title: context.tRead('nursingWarnTitle', {'sow': sow.tagId}),
        message: [
          context.tRead('nursingWarnBody', {
            'n': day,
            'from': context.fmtDateRead(vaxAddDays(lastFarrowing!, 25)),
            'to': context.fmtDateRead(vaxAddDays(lastFarrowing, 35)),
          }),
          ?_careText(
            context,
            litterCareOnBreeding(
              context.read<BreedingController>().breedings,
              readVaxController<VaccinationController>(context)?.records ??
                  const [],
              sow.id,
              _breedingDate,
            ),
            listen: false,
          ),
        ].join('\n\n'),
        confirmLabel: context.tRead('breedAnyway'),
        confirmColor: AppColors.amber600,
      );
      if (!ok || !mounted) return;
    }
    setState(() => _saving = true);
    try {
      await context.read<BreedingController>().createBreeding(
        sowId: sow.id,
        sowNumber: sow.tagId,
        breed: sow.breed,
        breedingDate: _breedingDate,
        boarId: _boarId!,
        gestationDays: _standardGestationDays,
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
    // Early warnings for the picked sow + date (before Create, not after).
    final all = context.read<BreedingController>().breedings;
    final pickedSow = available.where((s) => s.id == _sowId).firstOrNull;
    final lastFarrowing = _sowId == null ? null : lastFarrowingOf(all, _sowId!);
    final canBreedFrom = _minBreedingDate(context);
    final dateTooEarly =
        canBreedFrom != null &&
        _breedingDate.isNotEmpty &&
        _breedingDate.compareTo(canBreedFrom) < 0;
    final nursingNow =
        pickedSow != null && _breedingDate.isNotEmpty && !dateTooEarly
        ? nursingDayOf(all, pickedSow.id, _breedingDate)
        : null;
    // Her last litter still nursing on that date (≤ 37 days): what care is
    // still open — said before saving, never blocking.
    final vax = watchVaxController<VaccinationController>(context);
    if (vax != null && !vax.initialised && !_askedVax) {
      _askedVax = true;
      WidgetsBinding.instance.addPostFrameCallback(
        (_) => vax.load(silent: true),
      );
    }
    final careText =
        pickedSow != null && _breedingDate.isNotEmpty && !dateTooEarly
        ? _careText(
            context,
            litterCareOnBreeding(
              all,
              vax?.records ?? const [],
              pickedSow.id,
              _breedingDate,
            ),
          )
        : null;
    final missing = [
      if (_sowId == null) context.t('sow'),
      if (_breedingDate.isEmpty) context.t('breedingDate'),
      if (_boarId == null) context.t('boar'),
    ];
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
              onChanged: (v) => setState(() {
                _sowId = v;
                // Her last farrowing rules out the date (e.g. she farrowed
                // today): start it empty.
                final last = v == null
                    ? null
                    : lastFarrowingOf(
                        context.read<BreedingController>().breedings,
                        v,
                      );
                if (last != null && _breedingDate.compareTo(last) <= 0) {
                  _breedingDate = '';
                }
              }),
            ),
          const SizedBox(height: 16),
          // She farrowed today: no date can be right yet (on/before her
          // farrowing, or in the future) — say from when, not an empty picker.
          if (canBreedFrom != null &&
              canBreedFrom.compareTo(todayString()) > 0) ...[
            _Label(context.t('breedingDate')),
            const SizedBox(height: 6),
            Container(
              key: const Key('breedingDateUnavailable'),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
              decoration: BoxDecoration(
                color: AppColors.neutral100,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppColors.neutral200),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      context.t('breedDateAvailableFrom', {
                        'date': context.fmtDate(canBreedFrom),
                      }),
                      style: const TextStyle(
                        fontSize: 14,
                        color: AppColors.neutral500,
                      ),
                    ),
                  ),
                  const LucideIcon(
                    Lucide.calendarDays,
                    size: 18,
                    color: AppColors.neutral400,
                  ),
                ],
              ),
            ),
          ] else
            DateField(
              label: context.t('breedingDate'),
              value: _breedingDate,
              enabled: !_saving,
              maxDate: todayString(),
              // Starts the day after her last farrowing.
              minDate: _minBreedingDate(context),
              onChanged: (v) => setState(() => _breedingDate = v),
            ),
          if (pickedSow != null &&
              canBreedFrom != null &&
              lastFarrowing != null &&
              (dateTooEarly || _breedingDate.isEmpty)) ...[
            const SizedBox(height: 8),
            FieldNote(
              key: const Key('breedingDateNote'),
              tone: dateTooEarly
                  ? NoteTone.error
                  : vaxDaysBetween(lastFarrowing, todayString()) <=
                        lactationWindowDays
                  ? NoteTone.tip
                  : NoteTone.info,
              text: _dateNote(
                context,
                pickedSow.tagId,
                lastFarrowing,
                canBreedFrom,
                dateTooEarly,
              ),
            ),
          ],
          if (nursingNow != null) ...[
            const SizedBox(height: 8),
            FieldNote(
              key: const Key('nursingNote'),
              tone: NoteTone.warn,
              text: [
                context.t('nursingWarnBody', {
                  'n': nursingNow,
                  'from': context.fmtDate(vaxAddDays(lastFarrowing!, 25)),
                  'to': context.fmtDate(vaxAddDays(lastFarrowing, 35)),
                }),
                ?careText,
              ].join('\n\n'),
            ),
          ],
          // Day 21–37: a normal time to breed again — only a calm note, when
          // her litter still has care open.
          if (nursingNow == null && careText != null) ...[
            const SizedBox(height: 8),
            FieldNote(
              key: const Key('litterCareNote'),
              tone: NoteTone.tip,
              text: careText,
            ),
          ],
          const SizedBox(height: 16),
          _Label(context.t('gestationDaysLabel')),
          const SizedBox(height: 6),
          _FixedGestationDays(days: _standardGestationDays),
          const SizedBox(height: 16),
          _Label(context.t('selectBoar')),
          const SizedBox(height: 6),
          if (boars.isEmpty)
            _MutedBox(context.t('noBoarsRegisteredLong'), tone: _BoxTone.error)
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
            decoration: InputDecoration(
              hintText: context.t('notesPlaceholder'),
            ),
          ),
          const SizedBox(height: 24),
          StillNeeded(items: missing),
          PrimaryButton(
            label: context.t('createBreeding'),
            loading: _saving,
            onPressed:
                available.isEmpty ||
                    boars.isEmpty ||
                    missing.isNotEmpty ||
                    dateTooEarly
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
      style: Theme.of(context).textTheme.bodyMedium
          ?.copyWith(fontSize: 14, fontWeight: FontWeight.w500),
    ),
  );
}

/// Gestation Days is fixed, not user-editable — just the 114-day standard
/// shown as plain read-only text.
class _FixedGestationDays extends StatelessWidget {
  const _FixedGestationDays({required this.days});

  final int days;

  @override
  Widget build(BuildContext context) {
    return Container(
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
            '$days days',
            style: const TextStyle(color: AppColors.neutral700),
          ),
          if (days == _standardGestationDays)
            Text(
              context.t('standard'),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
        ],
      ),
    );
  }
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
