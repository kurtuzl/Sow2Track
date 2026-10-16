import 'package:flutter/material.dart';

import '../core/app_colors.dart';
import '../core/date_utils.dart';
import '../core/pregnancy_check.dart';
import '../i18n/t.dart';
import '../shared/widgets/date_field.dart';
import '../shared/widgets/lucide_icons.dart';

/// "Record heat check": how she was checked and what was seen. Pops the
/// answers (method, result, date, notes); null on cancel. Same as Web.
class HeatCheckSheet extends StatefulWidget {
  const HeatCheckSheet({super.key, required this.breedingDate, this.taskLine});

  final String breedingDate;

  /// "This completes the heat check task (due Nov 1)" — when she has one.
  final String? taskLine;

  @override
  State<HeatCheckSheet> createState() => _HeatCheckSheetState();
}

class _HeatCheckSheetState extends State<HeatCheckSheet> {
  String? _method;
  String? _result;
  late String _date = todayString();
  final _notes = TextEditingController();

  @override
  void dispose() {
    _notes.dispose();
    super.dispose();
  }

  bool get _scan => _method == 'ultrasound';

  Widget _choice(String key, String label, bool selected, VoidCallback onTap) => InkWell(
        key: Key(key),
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          decoration: BoxDecoration(
            color: selected ? AppColors.emerald50 : AppColors.white,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: selected ? AppColors.emerald600 : AppColors.neutral200, width: 2),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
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
        child: Text(text, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.neutral800)),
      );

  @override
  Widget build(BuildContext context) {
    final today = todayString();
    final error = _method == null || _result == null
        ? null
        : checkInputError(method: _method!, checkDate: _date, breedingDate: widget.breedingDate, today: today);
    final canSave = _method != null && _result != null && error == null;
    final results = _scan
        ? const [('pregnant', 'scanResultPregnant'), ('not-pregnant', 'scanResultNotPregnant')]
        : const [('heat', 'heatResultHeat'), ('no-heat', 'heatResultNoHeat')];

    return Column(
      key: const Key('heatCheckForm'),
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (widget.taskLine != null) ...[
          Container(
            key: const Key('heatSheetTaskLine'),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
            decoration: BoxDecoration(color: AppColors.emerald50, borderRadius: BorderRadius.circular(10)),
            child: Row(
              children: [
                const LucideIcon(Lucide.clipboardCheck, size: 16, color: AppColors.emerald700),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(widget.taskLine!,
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.emerald700)),
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
        ],
        Text(
          context.t('heatCheckDayLine', {'day': checkDayOf(widget.breedingDate, _date.isEmpty ? today : _date)}),
          style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
        ),
        const SizedBox(height: 12),
        _label(context.t('heatCheckHowLabel')),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final m in const ['boar', 'back-pressure', 'ultrasound'])
              _choice('heatMethod-$m', context.t(checkMethodKeys[m]!), _method == m, () {
                setState(() {
                  // Heat results and scan results are different answers.
                  if ((m == 'ultrasound') != _scan) _result = null;
                  _method = m;
                });
              }),
          ],
        ),
        if (_method != null) ...[
          const SizedBox(height: 16),
          _label(context.t(_scan ? 'scanResultLabel' : 'heatCheckSignsLabel')),
          if (!_scan)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Text(context.t('heatSignsHint'), style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
            ),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final (value, key) in results)
                _choice('heatResult-$value', context.t(key), _result == value, () => setState(() => _result = value)),
            ],
          ),
        ],
        const SizedBox(height: 16),
        DateField(
          label: context.t('heatCheckDateLabel'),
          value: _date,
          onChanged: (v) => setState(() => _date = v),
          minDate: addCheckDays(widget.breedingDate, firstWindowFrom),
          maxDate: today,
        ),
        const SizedBox(height: 12),
        TextField(
          key: const Key('heatCheckNotes'),
          controller: _notes,
          maxLines: 2,
          maxLength: 500,
          decoration: InputDecoration(labelText: context.t('heatCheckNotesLabel')),
        ),
        if (error != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Text(context.t(error),
                key: const Key('heatCheckError'), style: const TextStyle(fontSize: 13, color: AppColors.red600)),
          ),
        const SizedBox(height: 8),
        ElevatedButton(
          key: const Key('saveHeatCheck'),
          style: ElevatedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
          onPressed: canSave
              ? () => Navigator.of(context).pop((
                    method: _method!,
                    result: _result!,
                    checkDate: _date,
                    notes: _notes.text.trim(),
                  ))
              : null,
          child: Text(context.t('saveHeatCheck')),
        ),
      ],
    );
  }
}
