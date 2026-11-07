import 'package:flutter/material.dart';
import '../../shared/widgets/menu_select.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/gestation.dart';
import '../../i18n/t.dart';
import '../../models/boar.dart';
import '../../models/breeding.dart';
import '../../home/widgets/litter_end_sheet.dart';
import '../../models/sow.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../state/boar_controller.dart';
import '../../state/breeding_controller.dart';
import '../../shared/widgets/form_notes.dart';
import '../../core/litter_care.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../core/vaccination_timeline.dart' show vaxDaysBetween;
import '../../shared/widgets/highlight_frame.dart';

const _standardGestationDays = 114;

/// Where she is now, after her name in the sow list: "never bred", "nursing
/// Day 4", "weaned Oct 27" (not bred since) — or nothing.
String? _sowState(
  BuildContext context,
  List<Breeding> all,
  Sow sow,
  String today,
) {
  final mine = all.where((b) => b.sowId == sow.id).toList();
  if (mine.isEmpty) return context.t('breedSowNeverBred');
  Breeding? last;
  for (final b in mine) {
    final fd = b.farrowingDate ?? '';
    if (fd.isEmpty) continue;
    if (last == null || fd.compareTo(last.farrowingDate!) > 0) last = b;
  }
  if (last == null) return null;
  if (breedBlockOf(all, sow.id, today)?.reason == 'STILL_NURSING') {
    return context.t('breedSowNursing', {
      'n': vaxDaysBetween(last.farrowingDate!, today),
    });
  }
  final weaned = last.weanedOn ?? '';
  final bredAfter = mine.any(
    (b) => b.breedingDate.compareTo(last!.farrowingDate!) > 0,
  );
  if (weaned.isEmpty || bredAfter) return null;
  return context.t('breedSowWeaned', {
    'date': context.fmtDate(weaned).replaceAll(RegExp(r',? \d{4}$'), ''),
  });
}

/// Figma `modals/CreateBreedingModal.tsx` → `POST /api/breedings`.
/// [sowId]: opens with her already picked ("Breed her" after her piglets
/// were recorded).
Future<void> openCreateBreedingSheet(BuildContext context, {String? sowId}) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('createBreeding'),
    child: _CreateBreedingForm(initialSowId: sowId),
  );
}

class _CreateBreedingForm extends StatefulWidget {
  const _CreateBreedingForm({this.initialSowId});

  final String? initialSowId;

  @override
  State<_CreateBreedingForm> createState() => _CreateBreedingFormState();
}

class _CreateBreedingFormState extends State<_CreateBreedingForm> {
  /// The note under Breeding Date: a date too early (the only hard rule),
  /// her weaning (bred from that day), or — no date yet — from when.
  String _dateNote(
    BuildContext context,
    String sow,
    String farrowed,
    String earliest,
    bool tooEarly,
    String? weanedOn,
  ) {
    if (tooEarly) {
      return context.t('breedDateMustBeAfter', {
        'date': context.fmtDate(farrowed),
        'from': context.fmtDate(earliest),
      });
    }
    if (weanedOn != null) {
      return context.t('breedWeanedOn', {'date': context.fmtDate(weanedOn)});
    }
    return context.t('canBreedFrom', {
      'sow': sow,
      'date': context.fmtDate(farrowed),
      'from': context.fmtDate(earliest),
    });
  }

  /// "Record how her litter ended" (her piglets still nursing): saving.
  bool _weaning = false;

  /// Her latest farrowed litter, or null.
  Breeding? _latestLitterOf(String? sowId) {
    if (sowId == null) return null;
    Breeding? latest;
    for (final b in context.read<BreedingController>().breedings) {
      final fd = b.farrowingDate ?? '';
      if (b.sowId != sowId || fd.isEmpty) continue;
      if (latest == null || fd.compareTo(latest.farrowingDate!) > 0) latest = b;
    }
    return latest;
  }

  /// Her latest farrowing's weaning day, or null.
  String? _weanedOnOf(String? sowId) {
    if (sowId == null) return null;
    Breeding? latest;
    for (final b in context.read<BreedingController>().breedings) {
      final fd = b.farrowingDate ?? '';
      if (b.sowId != sowId || fd.isEmpty) continue;
      if (latest == null || fd.compareTo(latest.farrowingDate!) > 0) latest = b;
    }
    final w = latest?.weanedOn ?? '';
    return w.isEmpty ? null : w;
  }

  Future<void> _recordWeaning(Breeding litter, String sowTag) async {
    final picked = await openLitterEndSheet(
      context,
      breeding: litter,
      sowTag: sowTag,
    );
    if (picked == null || !mounted) return;
    setState(() => _weaning = true);
    try {
      await context.read<BreedingController>().recordWeaning(
        litter.id,
        picked.weanedOn,
        reason: picked.reason,
        weanedCount: picked.weanedCount,
        why: picked.why,
        note: picked.note,
        backPen: picked.backPen,
      );
      if (!mounted) return;
      setState(() {
        _weaning = false;
        // Bred on or after her weaning.
        if (_breedingDate.isNotEmpty &&
            _breedingDate.compareTo(picked.weanedOn) < 0) {
          _breedingDate = picked.weanedOn;
        }
      });
      showSnack(context, context.tRead('litterEndRecorded'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _weaning = false);
      final message = describeError(error);
      showSnack(
        context,
        message.isEmpty ? context.tRead('couldNotRecordWeaning') : message,
        isError: true,
      );
    }
  }

  final _formKey = GlobalKey<FormState>();
  final _notes = TextEditingController();

  late String? _sowId = widget.initialSowId;
  String? _boarId;
  String _breedingDate = todayString();
  bool _saving = false;

  /// Create was pressed: what's missing shows in red.
  bool _tried = false;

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
    final dayAfter = dateString(DateTime(d.year, d.month, d.day + 1));
    // On or after her weaning.
    final weaned = _weanedOnOf(sowId);
    return weaned != null && weaned.compareTo(dayAfter) > 0 ? weaned : dayAfter;
  }

  Future<void> _submit(List<Sow> availableSows) async {
    // Everything that needs fixing turns red at once; the sheet goes to the
    // first.
    setState(() => _tried = true);
    final formOk = _formKey.currentState!.validate();
    if (!formOk || _sowId == null || _boarId == null || _breedingDate.isEmpty) {
      goToFirstProblem(context);
      return;
    }
    final sow = availableSows.firstWhere((s) => s.id == _sowId);
    // Two cycles can't overlap: bred after her last farrowing…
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
    // …and after her litter is weaned (one cycle at a time).
    if (breedBlockOf(
          context.read<BreedingController>().breedings,
          sow.id,
          _breedingDate,
        ) !=
        null) {
      return;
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
      // She waits for her Day 18 check: Awaiting Check, outlined.
      JustDone.mark([JustDone.sow(sow.id)], context.tRead('flashJustAdded'));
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
    // One cycle at a time: she's bred only after her litter is weaned (or 37
    // days after farrowing). Same rule as the server and Web.
    final today = todayString();
    final block = pickedSow == null
        ? null
        : breedBlockOf(
            all,
            pickedSow.id,
            _breedingDate.isEmpty ? today : _breedingDate,
          );
    final weanedOn = _weanedOnOf(pickedSow?.id);
    final missing = [
      if (_sowId == null) context.t('sow'),
      if (_breedingDate.isEmpty) context.t('breedingDate'),
      if (_boarId == null) context.t('boar'),
    ];
    return Form(
      key: _formKey,
      // After Save: each red message goes as soon as it is fixed.
      autovalidateMode: _tried
          ? AutovalidateMode.always
          : AutovalidateMode.disabled,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _Label(context.t('selectSow')),
          const SizedBox(height: 6),
          if (available.isEmpty)
            _MutedBox(context.t('noSowsAvailable'))
          else
            AppDropdownField<String>(
              initialValue: _sowId,
              isExpanded: true,
              decoration: InputDecoration(hintText: context.t('chooseSow')),
              validator: (v) =>
                  v == null ? context.tRead('selectSowError') : null,
              // Two groups — ready, and still nursing (she can be picked to
              // record her weaning) — each sow with where she is now. Same as
              // Web.
              items: () {
                bool nursing(Sow s) =>
                    breedBlockOf(all, s.id, today)?.reason == 'STILL_NURSING';
                final ready = available.where((s) => !nursing(s)).toList();
                final nursingSows = available.where(nursing).toList();
                DropdownMenuItem<String> header(String key, String text) =>
                    DropdownMenuItem(
                      value: key,
                      enabled: false,
                      child: Text(
                        text,
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: AppColors.neutral500,
                        ),
                      ),
                    );
                DropdownMenuItem<String> option(Sow s) {
                  final state = _sowState(context, all, s, today);
                  return DropdownMenuItem(
                    value: s.id,
                    child: Text(
                      '${s.tagId} · ${s.breed.isEmpty ? context.t('unknownBreed') : s.breed}'
                      '${state == null ? '' : ' · $state'}',
                      overflow: TextOverflow.ellipsis,
                    ),
                  );
                }

                return [
                  if (ready.isNotEmpty) ...[
                    header(
                      '#ready',
                      context.t('breedGroupReady', {'n': ready.length}),
                    ),
                    for (final s in ready) option(s),
                  ],
                  if (nursingSows.isNotEmpty) ...[
                    header(
                      '#nursing',
                      context.t('breedGroupNursing', {'n': nursingSows.length}),
                    ),
                    for (final s in nursingSows) option(s),
                  ],
                ];
              }(),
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
          // Her piglets are still nursing: record the weaning first (one
          // cycle at a time) — right here, then the breeding.
          if (pickedSow != null && block?.reason == 'STILL_NURSING')
            _StillNursing(
              sow: pickedSow.tagId,
              litter: block!.litter,
              saving: _weaning,
              onRecord: () => _recordWeaning(block.litter, pickedSow.tagId),
            )
          // She farrowed today: no date can be right yet (on/before her
          // farrowing, or in the future) — say from when, not an empty picker.
          else if (canBreedFrom != null &&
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
              errorText: _tried && _breedingDate.isEmpty
                  ? context.t('pickBreedingDate')
                  : null,
            ),
          if (pickedSow != null &&
              block == null &&
              canBreedFrom != null &&
              lastFarrowing != null &&
              // No live piglets: her second-heat tip says when, not "the day after".
              (dateTooEarly ||
                  (_breedingDate.isEmpty &&
                      _latestLitterOf(pickedSow.id)?.bornAlive != 0) ||
                  weanedOn != null)) ...[
            const SizedBox(height: 8),
            FieldNote(
              key: const Key('breedingDateNote'),
              tone: dateTooEarly ? NoteTone.error : NoteTone.info,
              text: _dateNote(
                context,
                pickedSow.tagId,
                lastFarrowing,
                canBreedFrom,
                dateTooEarly,
                weanedOn,
              ),
            ),
          ],
          if (block?.reason == 'BEFORE_WEANING' && weanedOn != null) ...[
            const SizedBox(height: 8),
            FieldNote(
              key: const Key('breedBeforeWeaning'),
              tone: NoteTone.error,
              text: context.t('breedBeforeWeaning', {
                'date': context.fmtDate(weanedOn),
              }),
            ),
          ],
          // Breed her by her heat signs [51] — no days or dates; just weaned
          // (not bred since), her heat usually comes soon [52]. Same as Web.
          if (pickedSow != null && block == null)
            ...() {
              final litter = _latestLitterOf(pickedSow.id);
              final justWeaned =
                  litter != null &&
                  (litter.weanedOn ?? '').isNotEmpty &&
                  !all.any(
                    (x) =>
                        x.sowId == pickedSow.id &&
                        x.breedingDate.compareTo(litter.farrowingDate!) > 0,
                  );
              return [
                const SizedBox(height: 8),
                FieldNote(
                  key: const Key('breedHeatSoon'),
                  tone: NoteTone.tip,
                  text: justWeaned
                      ? '${context.t('breedHeatAfterWeaning')} ${context.t('breedHeatSoon')}'
                      : context.t('breedHeatSoon'),
                ),
              ];
            }(),
          if (block?.reason != 'STILL_NURSING') ...[
            const SizedBox(height: 16),
            _Label(context.t('gestationDaysLabel')),
            const SizedBox(height: 6),
            _FixedGestationDays(days: _standardGestationDays),
            const SizedBox(height: 16),
            _Label(context.t('selectBoar')),
            const SizedBox(height: 6),
            if (boars.isEmpty)
              _MutedBox(
                context.t('noBoarsRegisteredLong'),
                tone: _BoxTone.error,
              )
            else
              AppDropdownField<String>(
                initialValue: _boarId,
                isExpanded: true,
                decoration: InputDecoration(hintText: context.t('chooseBoar')),
                validator: (v) =>
                    v == null ? context.tRead('selectBoarError') : null,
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
          ],
          const SizedBox(height: 24),
          if (block?.reason != 'STILL_NURSING')
            StillNeeded(items: missing, tried: _tried),
          PrimaryButton(
            label: context.t('createBreeding'),
            loading: _saving,
            onPressed:
                available.isEmpty ||
                    boars.isEmpty ||
                    dateTooEarly ||
                    block != null ||
                    // No date can be right yet (she farrowed today).
                    (canBreedFrom != null && canBreedFrom.compareTo(today) > 0)
                ? null
                : () => _submit(available),
          ),
        ],
      ),
    );
  }
}

/// "{sow}'s piglets are still nursing … Record the weaning first" with the
/// weaning day and [Record weaning] (also when her piglets died or were
/// moved). Same as Web.
class _StillNursing extends StatelessWidget {
  const _StillNursing({
    required this.sow,
    required this.litter,
    required this.saving,
    required this.onRecord,
  });

  final String sow;
  final Breeding litter;
  final bool saving;
  final VoidCallback onRecord;

  @override
  Widget build(BuildContext context) {
    final farrowed = litter.farrowingDate!;
    final bornToday = farrowed.compareTo(todayString()) >= 0;
    return Container(
      key: const Key('breedStillNursing'),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.red50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.red200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Padding(
                padding: EdgeInsets.only(top: 1),
                child: LucideIcon(
                  Lucide.triangleAlert,
                  size: 16,
                  color: AppColors.red600,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      bornToday
                          ? context.t('breedBlockedBornToday', {
                              'sow': sow,
                              'date': context.fmtDate(farrowed),
                            })
                          : context.t('breedBlockedNursing', {
                              'sow': sow,
                              'n': vaxDaysBetween(farrowed, todayString()),
                            }),
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        color: AppColors.red700,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      context.t('breedOnlyAfterWeaning'),
                      style: const TextStyle(
                        fontSize: 13,
                        color: AppColors.red700,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          // Her litter ended already (weaned, died, taken from her)? Recorded
          // here, in the litter window. Same as Web.
          ...[
            const SizedBox(height: 12),
            Container(
              key: const Key('breedWeaningRecord'),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.white,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: AppColors.neutral200),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    context.t('breedRecordWeaningIfDone'),
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.neutral600,
                    ),
                  ),
                  const SizedBox(height: 10),
                  OutlinedButton(
                    key: const Key('breedRecordWeaning'),
                    onPressed: saving ? null : onRecord,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.emerald700,
                      side: const BorderSide(color: AppColors.emerald600),
                      minimumSize: const Size(0, 44),
                    ),
                    child: saving
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : Text(context.t('breedRecordLitterEnd')),
                  ),
                ],
              ),
            ),
          ],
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
