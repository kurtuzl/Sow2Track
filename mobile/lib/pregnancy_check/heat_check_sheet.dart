import 'package:flutter/material.dart';

import '../core/api_exception.dart';
import '../core/app_colors.dart';
import '../core/errors.dart';
import '../core/date_utils.dart';
import '../core/pregnancy_check.dart';
import '../i18n/t.dart';
import '../shared/widgets/date_field.dart';
import '../shared/widgets/form_notes.dart';
import '../shared/widgets/lucide_icons.dart';
import 'heat_meaning_box.dart';

/// "Already recorded today — Heat seen, Oct 24 by Ana Reyes. Nothing was
/// added." in the user's language. Same as Web.
String duplicateCheckText(BuildContext context, DuplicateCheck d) {
  final e = d.existing;
  final date = context
      .fmtDate(e.checkDate)
      .replaceFirst(RegExp(r',? \d{4}$'), '');
  if (d.reason == 'heatCheckSameDay') {
    return context.tRead(
      e.checkDate == todayString()
          ? 'heatCheckSameDayToday'
          : 'heatCheckSameDayOther',
      {
        'result': context.tRead(
          checkResultKeys[e.result] ?? 'heatResultHeatShort',
        ),
        'date': date,
        'name': e.checkedByName,
      },
    );
  }
  return context.tRead('heatCheckNoHeatDone', {
    'round': context.tRead(d.round == 2 ? 'heatRowSecond' : 'heatRowFirst'),
    'date': date,
    'name': e.checkedByName,
  });
}

/// A heat check save's error in words: the server said a check already
/// covers it (in the user's language), else its message.
String heatCheckErrorText(BuildContext context, Object error) {
  if (error is ApiException && error.reason == 'heatCheckUndoTooLate') {
    return context.tRead('heatUndoTooLate');
  }
  if (error is ApiException && error.reason == 'heatCheckUndoDecided') {
    return context.tRead('heatUndoDecided');
  }
  if (error is ApiException &&
      (error.reason == 'heatCheckSameDay' ||
          error.reason == 'heatCheckNoHeatDone') &&
      error.body?['existing'] is Map) {
    final e = error.body!['existing'] as Map;
    return duplicateCheckText(context, (
      reason: error.reason!,
      existing: (
        checkDate: '${e['checkDate'] ?? ''}',
        result: '${e['result'] ?? ''}',
        checkedByName: '${e['checkedByName'] ?? ''}',
      ),
      round: e['round'] is int ? e['round'] as int : null,
    ));
  }
  return describeError(error);
}

/// "Record heat check": which check it is, whether she is in heat, how she
/// was checked — and what that means, shown while choosing. Pops the answers
/// (method, result, date, notes); null on cancel. Same as Web.
class HeatCheckSheet extends StatefulWidget {
  const HeatCheckSheet({
    super.key,
    required this.breedingDate,
    this.taskLine,
    this.checks = const [],
  });

  final String breedingDate;

  /// This attempt's checks so far — "What this means" counts them too.
  final List<PregnancyCheck> checks;

  /// "This completes the heat check task (due Nov 1)" — when she has one.
  final String? taskLine;

  @override
  State<HeatCheckSheet> createState() => _HeatCheckSheetState();
}

class _HeatCheckSheetState extends State<HeatCheckSheet> {
  // This heat check already has "No heat": only heat can still be recorded.
  late final _saw = sawHeatOf(
    widget.breedingDate,
    widget.checks,
    todayString(),
  );
  List<String> _methods = const [];
  String? get _method => methodOfChoices(_methods);
  bool get _scanning => _method == 'ultrasound';
  late String? _result = _saw != null ? 'heat' : null;
  late String _date = todayString();
  final _notes = TextEditingController();

  /// Save was pressed: what's missing shows in red.
  bool _tried = false;

  @override
  void dispose() {
    _notes.dispose();
    super.dispose();
  }

  /// A scan has its own answers, so switching to or from it clears the answer.
  void _pickMethod(String m) => setState(() {
    final next = toggleMethodChoice(_methods, m);
    if (next.contains('ultrasound') != _scanning) {
      _result = _scanning && _saw != null ? 'heat' : null;
    }
    _methods = next;
  });

  Widget _choice(
    String key,
    String label,
    bool selected,
    VoidCallback onTap, {
    bool invalid = false,
    bool many = false,
  }) => InkWell(
    key: Key(key),
    onTap: onTap,
    borderRadius: BorderRadius.circular(12),
    child: Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: selected ? AppColors.emerald50 : AppColors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: selected
              ? AppColors.emerald600
              : invalid
              ? AppColors.red500
              : AppColors.neutral200,
          width: 2,
        ),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (many)
            Container(
              width: 16,
              height: 16,
              decoration: BoxDecoration(
                color: selected ? AppColors.emerald600 : AppColors.white,
                borderRadius: BorderRadius.circular(4),
                border: Border.all(
                  color: selected ? AppColors.emerald600 : AppColors.neutral300,
                  width: 2,
                ),
              ),
              child: selected
                  ? const LucideIcon(
                      Lucide.check,
                      size: 12,
                      color: AppColors.white,
                    )
                  : null,
            )
          else
            LucideIcon(
              selected ? Lucide.circleDot : Lucide.circle,
              size: 16,
              color: selected ? AppColors.emerald600 : AppColors.neutral300,
            ),
          const SizedBox(width: 8),
          Flexible(
            child: Text(
              label,
              style: TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w500,
                color: selected ? AppColors.emerald800 : AppColors.neutral700,
              ),
            ),
          ),
        ],
      ),
    ),
  );

  Widget _label(String text) => Padding(
    padding: const EdgeInsets.only(bottom: 8),
    child: Text(
      text,
      style: const TextStyle(
        fontSize: 14,
        fontWeight: FontWeight.w600,
        color: AppColors.neutral800,
      ),
    ),
  );

  @override
  Widget build(BuildContext context) {
    final today = todayString();
    // Before Day 18 the sheet opens so people can see inside; it can't save yet.
    final opensOn = checkDayOf(widget.breedingDate, today) < firstWindowFrom
        ? addCheckDays(widget.breedingDate, firstWindowFrom)
        : null;
    final error = _method == null || _result == null
        ? null
        : checkInputError(
            method: _method!,
            checkDate: _date,
            breedingDate: widget.breedingDate,
            today: today,
          );
    // One record per day, one "No heat" per heat check (the server checks too).
    final duplicate = _result == null || error != null
        ? null
        : duplicateCheckOf(
            checkDate: _date,
            result: _result!,
            checks: widget.checks,
            breedingDate: widget.breedingDate,
          );
    final resultMissing = _tried && _result == null;
    final methodMissing = _tried && _method == null;
    final results = _scanning
        ? const [
            ('pregnant', 'scanResultPregnant'),
            ('not-pregnant', 'scanResultNotPregnant'),
          ]
        : const [('no-heat', 'heatResultNoHeat'), ('heat', 'heatResultHeat')];
    final date = _date.isEmpty ? today : _date;
    final round = checkRoundOf(widget.breedingDate, date);
    // What this check would mean, counted with her earlier ones.
    final preview = _result == null || error != null || opensOn != null
        ? null
        : meaningOf(widget.breedingDate, [
            for (final c in widget.checks)
              (
                checkDate: c.checkDate,
                result: c.result,
                createdAt: c.createdAt,
              ),
            (checkDate: date, result: _result!, createdAt: '~'),
          ], today);
    String short(String iso) =>
        context.fmtDate(iso).replaceFirst(RegExp(r',? \d{4}$'), '');

    return Column(
      key: const Key('heatCheckForm'),
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (opensOn != null) ...[
          Container(
            key: const Key('heatSheetEarly'),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
            decoration: BoxDecoration(
              color: AppColors.amber50,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: AppColors.amber200),
            ),
            child: Text(
              context.t('heatTaskBannerFrom', {'date': short(opensOn)}),
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: AppColors.amber800,
              ),
            ),
          ),
          const SizedBox(height: 10),
        ],
        if (widget.taskLine != null) ...[
          Container(
            key: const Key('heatSheetTaskLine'),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
            decoration: BoxDecoration(
              color: AppColors.emerald50,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Row(
              children: [
                const LucideIcon(
                  Lucide.clipboardCheck,
                  size: 16,
                  color: AppColors.emerald700,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    widget.taskLine!,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: AppColors.emerald700,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
        ],
        if (_saw != null && !_scanning) ...[
          Container(
            key: const Key('heatSheetSawNote'),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
            decoration: BoxDecoration(
              color: AppColors.emerald50,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Text(
              context.t('sawHeatSheetNote', {
                'round': context.t(
                  _saw.round == 2 ? 'heatRowSecond' : 'heatRowFirst',
                ),
                'date': short(_saw.check.checkDate),
                'name': _saw.check.checkedByName,
              }),
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: AppColors.emerald700,
              ),
            ),
          ),
          const SizedBox(height: 10),
        ],
        Text(
          '${context.t(round == 1 ? 'heatRowFirst' : 'heatRowSecond')} · '
          '${context.t('heatCheckDayLine', {'day': checkDayOf(widget.breedingDate, date)})}',
          key: const Key('heatCheckRound'),
          style: const TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w600,
            color: AppColors.neutral600,
          ),
        ),
        const SizedBox(height: 12),
        _label(
          context.t(_scanning ? 'scanResultLabel' : 'heatCheckSignsLabel'),
        ),
        if (!_scanning)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Text(
              context.t('heatSignsHint'),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
          ),
        ProblemSpot(
          on: resultMissing,
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final (value, key) in results)
                if (_scanning || _saw == null || value == 'heat')
                  _choice(
                    'heatResult-$value',
                    context.t(key),
                    _result == value,
                    () => setState(() => _result = value),
                    invalid: resultMissing,
                  ),
            ],
          ),
        ),
        FieldError(
          resultMissing
              ? context.t(_scanning ? 'pickScanResult' : 'pickHeatResult')
              : null,
        ),
        if (_saw != null && !_scanning)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(
              context.t('sawHeatNoHeatHidden'),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
          ),
        const SizedBox(height: 16),
        // Pressing and the boar can be picked together; a scan is on its own.
        _label(context.t('heatCheckHowLabel')),
        Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: Text(
            context.t('heatMethodPickHint'),
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
        ),
        ProblemSpot(
          on: methodMissing,
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final m in const ['back-pressure', 'boar', 'ultrasound'])
                _choice(
                  'heatMethod-$m',
                  context.t(checkMethodKeys[m]!),
                  _methods.contains(m),
                  () => _pickMethod(m),
                  invalid: methodMissing,
                  many: true,
                ),
            ],
          ),
        ),
        FieldError(methodMissing ? context.t('pickHeatMethod') : null),
        if (_scanning &&
            opensOn == null &&
            checkDayOf(widget.breedingDate, date) < ultrasoundFromDay)
          Container(
            key: const Key('heatScanEarlyNote'),
            margin: const EdgeInsets.only(top: 8),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
            decoration: BoxDecoration(
              color: AppColors.amber50,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: AppColors.amber200),
            ),
            child: Text(
              context.t('heatCheckUltrasoundFrom'),
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: AppColors.amber800,
              ),
            ),
          ),
        const SizedBox(height: 16),
        DateField(
          label: context.t('heatCheckDateLabel'),
          value: _date,
          onChanged: (v) => setState(() => _date = v),
          minDate: addCheckDays(widget.breedingDate, firstWindowFrom),
          maxDate: today,
        ),
        if (preview != null) ...[
          const SizedBox(height: 12),
          HeatMeaningBox(
            key: const Key('heatCheckMeaning'),
            meaning: preview,
            title: context.t('heatMeaningTitle'),
            text: context.t(preview.key, {
              if (preview.next != null) 'from': short(preview.next!.from),
              if (preview.next != null) 'to': short(preview.next!.to),
            }),
          ),
        ],
        const SizedBox(height: 12),
        // Label above, text-sm box — same as Web.
        Text(
          context.t('heatCheckNotesLabel'),
          style: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w500,
            color: AppColors.neutral700,
          ),
        ),
        const SizedBox(height: 6),
        TextField(
          key: const Key('heatCheckNotes'),
          controller: _notes,
          maxLines: 2,
          maxLength: 500,
          style: const TextStyle(fontSize: 14, color: AppColors.neutral900),
          decoration: const InputDecoration(
            isDense: true,
            contentPadding: EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          ),
        ),
        if (duplicate != null)
          Container(
            key: const Key('heatCheckDuplicate'),
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
            decoration: BoxDecoration(
              color: AppColors.red50,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: AppColors.red200),
            ),
            child: Text(
              duplicateCheckText(context, duplicate),
              style: const TextStyle(fontSize: 12, color: AppColors.red700),
            ),
          ),
        if (error != null && error != 'heatCheckTooEarly')
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Text(
              context.t(error),
              key: const Key('heatCheckError'),
              style: const TextStyle(fontSize: 13, color: AppColors.red600),
            ),
          ),
        const SizedBox(height: 8),
        ElevatedButton(
          key: const Key('saveHeatCheck'),
          style: ElevatedButton.styleFrom(
            minimumSize: const Size.fromHeight(48),
          ),
          // A date outside her check days already says why (red, above).
          onPressed: opensOn != null || error != null || duplicate != null
              ? null
              : () {
                  if (_method == null || _result == null) {
                    setState(() => _tried = true);
                    goToFirstProblem(context);
                    return;
                  }
                  Navigator.of(context).pop((
                    method: _method!,
                    result: _result!,
                    checkDate: _date,
                    notes: _notes.text.trim(),
                  ));
                },
          child: Text(context.t('saveHeatCheck')),
        ),
      ],
    );
  }
}
