import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/pen_controls.dart';
import 'litter_end_words.dart';

/// Piglets are weaned from 3 weeks old (same as the server).
const _weanMinDays = 21;

/// What the farmer picked in the litter window (same fields as Web's
/// `LitterEndInput`).
typedef LitterEndResult = ({
  String weanedOn,
  String reason,
  int? weanedCount,
  String? why,
  String? note,
  /// Out of the farrowing pen: the pen she goes back to (optional).
  String? backPen,
});

/// "What happened to all her piglets?" — weaned (from 3 weeks old), all died
/// (why, optional; "Other" is typed), or gone early (sold or moved, with a
/// typed note). Nothing is picked first; each choice shows only its own
/// fields. Same as Web's `LitterEndWindow`.
Future<LitterEndResult?> openLitterEndSheet(
  BuildContext context, {
  required Breeding breeding,
  required String sowTag,
  bool initial = false,
  bool startWeaned = false,
}) {
  final farrowed = breeding.farrowingDate!;
  final today = todayString();
  final day = vaxDaysBetween(farrowed, today).clamp(0, 999);
  // Read, not watch: this runs in a tap handler, outside any build.
  String short(String iso) =>
      context.fmtDateRead(iso).replaceFirst(RegExp(r',? \d{4}$'), '');
  // Moved to a farrowing pen this cycle: which pen she goes back to (not
  // when fixing a saved record). Same as Web.
  final pens = initial || breeding.penMovedTo == null ? const <String>[] : farmPensOf(context);
  return showAppBottomSheet<LitterEndResult>(
    context,
    title: context.tRead('litterEndTitle', {'sow': sowTag}),
    child: _LitterEndForm(
      breeding: breeding,
      initial: initial,
      startWeaned: startWeaned,
      pens: pens,
      sowPen: pens.isEmpty ? '' : sowPenOf(context, breeding.sowId),
      subtitle: context.tRead('litterWindowSub', {
        'date': short(farrowed),
        'alive': breeding.bornAlive ?? 0,
        'day': day,
        'total': plannedWeaningDays,
        'wean': short(vaxAddDays(farrowed, plannedWeaningDays)),
      }),
    ),
  );
}

class _LitterEndForm extends StatefulWidget {
  const _LitterEndForm({
    required this.breeding,
    required this.subtitle,
    this.initial = false,
    this.startWeaned = false,
    this.pens = const [],
    this.sowPen = '',
  });

  final Breeding breeding;

  /// The farm's pens (empty: "which pen does she go back to?" isn't asked)
  /// and hers now.
  final List<String> pens;
  final String sowPen;

  /// Fixing a saved record: start from what was saved.
  final bool initial;
  final String subtitle;

  /// Opened from her Weaning plan's Mark done: Weaned picked (from Day 21).
  final bool startWeaned;

  @override
  State<_LitterEndForm> createState() => _LitterEndFormState();
}

class _LitterEndFormState extends State<_LitterEndForm> {
  final _today = todayString();

  // Fixing: start from what was saved (older "moved away" records start empty).
  late final Breeding? _saved =
      widget.initial && (widget.breeding.weanedOn ?? '').isNotEmpty
      ? widget.breeding
      : null;
  late String? _reason = _saved?.litterEndReason == 'fostered'
      ? null
      : _saved?.litterEndReason ??
            (widget.startWeaned && _weanFrom.compareTo(_today) <= 0
                ? 'weaned'
                : null);
  late String _date = _saved?.weanedOn ?? _today;
  // Her pen before the farrowing pen, picked for her.
  late String _backPen = widget.breeding.penBeforeMove ?? '';
  late final _count = TextEditingController(
    text: _saved?.weanedCount == null ? '' : '${_saved!.weanedCount}',
  );
  // All died: why; gone early: what happened — one each, "Other" is typed.
  // (Older gone records kept only a typed note: that's "Other".)
  late final String _savedText = _reason == 'died' || _reason == 'gone'
      ? _saved?.litterEndNote ?? ''
      : '';
  late String? _why = _reason == 'died' || _reason == 'gone'
      ? _saved?.litterEndWhy ?? (_savedText.isEmpty ? null : 'other')
      : null;
  late final _whyText = TextEditingController(text: _savedText);

  String get _farrowed => widget.breeding.farrowingDate!;
  String get _weanFrom => vaxAddDays(_farrowed, _weanMinDays);
  String get _weaning => vaxAddDays(_farrowed, plannedWeaningDays);
  String get _minDate => _reason == 'weaned' ? _weanFrom : _farrowed;

  @override
  void dispose() {
    _count.dispose();
    _whyText.dispose();
    super.dispose();
  }

  void _pick(String reason) => setState(() {
    _reason = reason;
    _why = null;
    _whyText.clear();
    final min = reason == 'weaned' ? _weanFrom : _farrowed;
    if (_date.compareTo(min) < 0) {
      _date = min.compareTo(_today) <= 0 ? min : _today;
    }
  });

  String _short(String iso) =>
      context.fmtDate(iso).replaceFirst(RegExp(r',? \d{4}$'), '');

  /// [items] in rows of [per].
  static List<List<(String, String)>> _rows(
    List<(String, String)> items,
    int per,
  ) => [
    for (var i = 0; i < items.length; i += per)
      items.sublist(i, i + per > items.length ? items.length : i + per),
  ];

  String? _typed(TextEditingController c) =>
      c.text.trim().isEmpty ? null : c.text.trim();

  @override
  Widget build(BuildContext context) {
    final bornAlive = widget.breeding.bornAlive ?? 0;
    final canWean = _weanFrom.compareTo(_today) <= 0;
    final count = int.tryParse(_count.text.trim());
    final lost = count == null ? 0 : bornAlive - count;
    final early = _reason == 'weaned' && _date.compareTo(_weaning) < 0;

    Widget dateField() => DateField(
      label: context.t('litterEndDateLabel'),
      value: _date,
      minDate: _minDate,
      maxDate: _today,
      onChanged: (v) => setState(() => _date = v),
    );

    Widget textBox(
      TextEditingController c,
      String hint,
      String key,
    ) => TextField(
      key: Key(key),
      controller: c,
      maxLength: litterNoteMax,
      minLines: 2,
      maxLines: 4,
      textCapitalization: TextCapitalization.sentences,
      // Web's size: text-sm, px-3 py-[9px].
      style: const TextStyle(fontSize: 14, color: AppColors.neutral900),
      decoration: InputDecoration(
        hintText: hint,
        hintStyle: const TextStyle(fontSize: 14, color: AppColors.neutral400),
        counterText: '',
        isDense: true,
        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
      ),
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          widget.subtitle,
          style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
        ),
        const SizedBox(height: 14),
        Text(
          context.t('litterEndQuestion'),
          style: const TextStyle(
            fontSize: 13.5,
            fontWeight: FontWeight.w600,
            color: AppColors.neutral700,
          ),
        ),
        const SizedBox(height: 10),
        IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (final (value, key, icon) in const [
                ('weaned', 'litterEndWeaned', Lucide.shieldCheck),
                ('died', 'litterChoiceDied', Lucide.heartCrack),
                ('gone', 'litterEndGone', Lucide.arrowRight),
              ]) ...[
                if (value != 'weaned') const SizedBox(width: 8),
                Expanded(
                  child: _Tile(
                    keyName: 'afterFarrowingReason-$value',
                    label: context.t(key),
                    sub: value == 'weaned' && !canWean
                        ? context.t('litterWeanedFrom', {
                            'date': _short(_weanFrom),
                          })
                        : value == 'gone'
                        ? context.t('litterGoneSub')
                        : null,
                    icon: icon,
                    selected: _reason == value,
                    red: value == 'died',
                    enabled: value != 'weaned' || canWean,
                    onTap: () => _pick(value),
                  ),
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 10),
        Text(
          context.t('litterOnlySome'),
          style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
        ),
        if (_reason == 'weaned') ...[
          const _Divider(),
          dateField(),
          if (early) ...[
            const SizedBox(height: 8),
            _Note(
              context.t('litterWeanEarly', {'date': _short(_weaning)}),
              amber: true,
            ),
          ],
          const _Divider(),
          _Header(context.t('litterCountLabel')),
          const SizedBox(height: 8),
          Row(
            children: [
              SizedBox(
                width: 96,
                child: TextField(
                  key: const Key('afterFarrowingCount'),
                  controller: _count,
                  keyboardType: TextInputType.number,
                  decoration: InputDecoration(hintText: '$bornAlive'),
                  // 0 up to born alive: weaning more than she had is a typo.
                  inputFormatters: [
                    FilteringTextInputFormatter.digitsOnly,
                    TextInputFormatter.withFunction((old, next) {
                      final n = int.tryParse(next.text);
                      if (n == null || n <= bornAlive) return next;
                      final text = '$bornAlive';
                      return TextEditingValue(
                        text: text,
                        selection: TextSelection.collapsed(offset: text.length),
                      );
                    }),
                  ],
                  onChanged: (_) => setState(() {}),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  context.t('litterCountOf', {'n': bornAlive}),
                  style: const TextStyle(
                    fontSize: 13.5,
                    color: AppColors.neutral500,
                  ),
                ),
              ),
            ],
          ),
          if (lost > 0) ...[
            const SizedBox(height: 8),
            Text(
              lost == 1
                  ? context.t('litterCountLostOne')
                  : context.t('litterCountLost', {'n': lost}),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
          ],
        ],
        if (_reason == 'died' || _reason == 'gone') ...[
          const _Divider(),
          _Header(
            context.t(
              _reason == 'died' ? 'litterWhyLabel' : 'litterGoneNoteLabel',
            ),
            optional: true,
          ),
          const SizedBox(height: 8),
          // 3 per row. Same as Web.
          for (final (r, row) in _rows(
            _reason == 'died' ? litterDiedWhy : litterGoneWhy,
            3,
          ).indexed) ...[
            if (r > 0) const SizedBox(height: 6),
            Row(
              children: [
                for (final (i, (value, key)) in row.indexed) ...[
                  if (i > 0) const SizedBox(width: 6),
                  Expanded(
                    child: _WhyChip(
                      keyName: _reason == 'died'
                          ? 'litterDiedWhy-$value'
                          : 'litterGoneWhy-$value',
                      label: context.t(key),
                      selected: _why == value,
                      onTap: () =>
                          setState(() => _why = _why == value ? null : value),
                    ),
                  ),
                ],
              ],
            ),
          ],
          if (_why == 'other') ...[
            const SizedBox(height: 8),
            textBox(
              _whyText,
              context.t(
                _reason == 'died'
                    ? 'litterDiedOtherHint'
                    : 'litterGoneNoteHint',
              ),
              _reason == 'died' ? 'litterDiedOtherText' : 'litterGoneNote',
            ),
          ],
          const _Divider(),
          dateField(),
        ],
        if (_reason != null) ...[
          const SizedBox(height: 12),
          // Breed her by her heat signs — no days or dates. Same as Web.
          _Note(
            '${context.t(_reason == 'weaned' ? 'litterSumWeaned' : 'litterSumEnded')} '
            '${context.t('litterHeatSoon')}',
          ),
          if (widget.pens.isNotEmpty)
            PenPickField(
              key: const Key('litterBackPen'),
              label: context.t('penQBack'),
              hint: context.t('penBackHint'),
              pens: widget.pens,
              current: widget.sowPen,
              initial: _backPen,
              onChanged: (v) => _backPen = v,
            ),
        ],
        const SizedBox(height: 16),
        PrimaryButton(
          key: const Key('afterFarrowingWeanSave'),
          label: _reason == null
              ? context.t('litterPickFirst')
              : context.t('save'),
          // Save waits for a choice; Weaned also needs how many (a survival
          // count for every weaning). Same as Web.
          onPressed: _reason == null || (_reason == 'weaned' && count == null)
              ? null
              : () => Navigator.of(context).pop((
                  weanedOn: _date,
                  reason: _reason!,
                  weanedCount: _reason == 'weaned' ? count : null,
                  why: _reason == 'died' || _reason == 'gone' ? _why : null,
                  note:
                      (_reason == 'died' || _reason == 'gone') &&
                          _why == 'other'
                      ? _typed(_whyText)
                      : null,
                  backPen: widget.pens.isNotEmpty && _backPen.trim().isNotEmpty ? _backPen.trim() : null,
                )),
        ),
      ],
    );
  }
}

/// One of the three choices: icon on top, its name, and a small line.
class _Tile extends StatelessWidget {
  const _Tile({
    required this.keyName,
    required this.label,
    required this.icon,
    required this.selected,
    required this.onTap,
    this.sub,
    this.red = false,
    this.enabled = true,
  });

  final String keyName;
  final String label;
  final String? sub;
  final LucideGlyph icon;
  final bool selected;
  final bool red;
  final bool enabled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final on = selected && enabled;
    final fg = !enabled
        ? AppColors.neutral400
        : on
        ? (red ? AppColors.red700 : AppColors.emerald900)
        : AppColors.neutral700;
    final iconColor = !enabled
        ? AppColors.neutral300
        : on
        ? (red ? AppColors.red700 : AppColors.emerald700)
        : AppColors.neutral500;
    return InkWell(
      key: Key(keyName),
      onTap: enabled ? onTap : null,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.fromLTRB(6, 12, 6, 10),
        decoration: BoxDecoration(
          color: !enabled
              ? AppColors.neutral50
              : on
              ? (red ? AppColors.red50 : AppColors.emerald50)
              : AppColors.white,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: on
                ? (red ? AppColors.red200 : AppColors.emerald600)
                : AppColors.neutral200,
            width: on ? 2 : 1,
          ),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            LucideIcon(icon, size: 22, color: iconColor),
            const SizedBox(height: 6),
            Text(
              label,
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 13,
                height: 1.25,
                fontWeight: on ? FontWeight.w600 : FontWeight.w400,
                color: fg,
              ),
            ),
            if (sub != null)
              Text(
                sub!,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 11,
                  height: 1.25,
                  color: AppColors.neutral400,
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header(this.text, {this.optional = false});
  final String text;
  final bool optional;
  @override
  Widget build(BuildContext context) => Row(
    children: [
      Expanded(
        child: Text(
          text,
          style: const TextStyle(
            fontSize: 13.5,
            fontWeight: FontWeight.w600,
            color: AppColors.neutral700,
          ),
        ),
      ),
      if (optional)
        Text(
          context.t('optional').toLowerCase(),
          style: const TextStyle(fontSize: 12, color: AppColors.neutral400),
        ),
    ],
  );
}

class _Divider extends StatelessWidget {
  const _Divider();
  @override
  Widget build(BuildContext context) => const Padding(
    padding: EdgeInsets.symmetric(vertical: 12),
    child: Divider(height: 1, color: AppColors.neutral100),
  );
}

class _WhyChip extends StatelessWidget {
  const _WhyChip({
    required this.keyName,
    required this.label,
    required this.selected,
    required this.onTap,
  });
  final String keyName;
  final String label;
  final bool selected;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => InkWell(
    key: Key(keyName),
    onTap: onTap,
    borderRadius: BorderRadius.circular(8),
    child: Container(
      alignment: Alignment.center,
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 8),
      decoration: BoxDecoration(
        color: selected ? AppColors.emerald50 : AppColors.white,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(
          color: selected ? AppColors.emerald600 : AppColors.neutral200,
        ),
      ),
      child: Text(
        label,
        textAlign: TextAlign.center,
        // One line: a long word ends in "…" instead of making the row taller.
        maxLines: 1,
        softWrap: false,
        overflow: TextOverflow.ellipsis,
        style: TextStyle(
          fontSize: 12,
          height: 1.3,
          fontWeight: selected ? FontWeight.w600 : FontWeight.w400,
          color: selected ? AppColors.emerald800 : AppColors.neutral700,
        ),
      ),
    ),
  );
}

class _Note extends StatelessWidget {
  const _Note(this.text, {this.amber = false});
  final String text;
  final bool amber;
  @override
  Widget build(BuildContext context) => Container(
    padding: amber
        ? const EdgeInsets.symmetric(horizontal: 10, vertical: 8)
        : const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
    decoration: BoxDecoration(
      color: amber ? AppColors.amber50 : AppColors.neutral50,
      borderRadius: BorderRadius.circular(amber ? 8 : 12),
      border: Border.all(
        color: amber ? AppColors.amber200 : AppColors.neutral200,
      ),
    ),
    child: Text(
      text,
      style: TextStyle(
        fontSize: 12,
        height: amber ? 1.45 : 1.55,
        color: amber ? AppColors.amber800 : AppColors.neutral700,
      ),
    ),
  );
}
