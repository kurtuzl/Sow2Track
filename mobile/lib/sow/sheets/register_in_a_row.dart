import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../shared/widgets/menu_select.dart';

import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../core/next_id.dart';
import '../../core/pens.dart';
import '../../i18n/t.dart';
import '../../models/sow.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/pen_controls.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../state/boar_controller.dart';
import '../../state/sow_controller.dart';
import '../widgets/archive_sow_dialog.dart' show archiveLine;
import '../widgets/identification_fields.dart' show idTypeEarTag;

enum RegisterWay { oneByOne, inARow }

/// Register Multiple: one by one (names, notches, scattered tags) or ear
/// tags in a row (001 to 100). Same as Web.
class RegisterWayPicker extends StatelessWidget {
  const RegisterWayPicker({
    super.key,
    required this.way,
    required this.onWay,
    this.enabled = true,
  });

  final RegisterWay way;
  final ValueChanged<RegisterWay> onWay;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    Widget card(RegisterWay value, String title, String sub) {
      final on = way == value;
      return Expanded(
        child: InkWell(
          key: Key('registerWay-${value.name}'),
          borderRadius: BorderRadius.circular(12),
          onTap: enabled ? () => onWay(value) : null,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(
              color: on ? AppColors.emerald50 : AppColors.white,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                color: on ? AppColors.emerald500 : AppColors.neutral200,
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                    color: on ? AppColors.emerald700 : AppColors.neutral800,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  sub,
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.neutral500,
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    }

    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        card(
          RegisterWay.oneByOne,
          context.t('regWayOneByOne'),
          context.t('regWayOneByOneSub'),
        ),
        const SizedBox(width: 8),
        card(
          RegisterWay.inARow,
          context.t('regWayRow'),
          context.t('regWayRowSub'),
        ),
      ],
    );
  }
}

/// One by one: "Same as S-040: Duroc · Pen 2" — what's kept from the last.
class RegisterKeptLine extends StatelessWidget {
  const RegisterKeptLine({super.key, required this.prev, required this.what});

  final String prev;
  final String what;

  @override
  Widget build(BuildContext context) {
    return Container(
      key: const Key('registerKept'),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: AppColors.neutral50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral200),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Padding(
            padding: EdgeInsets.only(top: 1),
            child: LucideIcon(
              Lucide.rotateCcw,
              size: 14,
              color: AppColors.neutral400,
            ),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text.rich(
              TextSpan(
                children: [
                  TextSpan(
                    text: context.t('regKept', {'prev': prev, 'what': what}),
                    style: const TextStyle(
                      fontWeight: FontWeight.w600,
                      color: AppColors.neutral800,
                    ),
                  ),
                  TextSpan(text: '\n${context.t('regKeptNote')}'),
                ],
              ),
              style: const TextStyle(
                fontSize: 12,
                height: 1.4,
                color: AppColors.neutral600,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// One ID already used on this farm: still here, or archived (left).
class _Taken {
  const _Taken({required this.archived, this.sow});
  final bool archived;
  final Sow? sow;
}

class _Row {
  _Row({
    required this.tag,
    required this.used,
    required this.breed,
    required this.pen,
  });
  final String tag;
  final _Taken? used;
  String breed;
  String pen;
  String weight = '';
  bool removed = false;
  String? error;
}

/// Register Multiple → "Numbers in a row": ear tags From … To with one breed
/// and pen for all, then the list — each row's breed, pen and weight can be
/// changed right there, ✕ leaves one out (Undo), numbers already used are
/// skipped with why, and Register saves them one after another (the same
/// save as one by one). Sows and boars. Same as Web.
class RegisterInARow extends StatefulWidget {
  const RegisterInARow({
    super.key,
    required this.boar,
    required this.breeds,
    required this.otherBreed,
    required this.onSaved,
  });

  final bool boar;

  /// The form's breed list (its last one is "Other").
  final List<String> breeds;
  final String otherBreed;

  /// Each one saved (its id).
  final ValueChanged<String> onSaved;

  @override
  State<RegisterInARow> createState() => _RegisterInARowState();
}

class _RegisterInARowState extends State<RegisterInARow> {
  final _from = TextEditingController();
  final _to = TextEditingController();
  final _otherText = TextEditingController();
  final _pen = TextEditingController();
  late String _breed = widget.breeds.first;
  List<_Row>? _rows;

  /// How many she asked for (001–100 → 100) — "Need all … new?" fills up to it.
  int _target = 0;

  /// Left out at the end: the list just got shorter (Undo puts them back).
  List<_Row> _trimmed = [];
  ({int done, int n})? _progress;

  /// The row whose Pen is being typed ("+ New pen…").
  String? _typingPen;
  static const _newPen = '__new__';

  @override
  void dispose() {
    _from.dispose();
    _to.dispose();
    _otherText.dispose();
    _pen.dispose();
    super.dispose();
  }

  String get _one => context.t(widget.boar ? 'regOneBoar' : 'regOneSow');
  String get _many => context.t(widget.boar ? 'regManyBoars' : 'regManySows');
  String get _sharedBreed =>
      _breed == widget.otherBreed ? _otherText.text.trim() : _breed;
  String get _sharedPen =>
      _pen.text.trim().isEmpty ? '' : penToSave(_pen.text, farmPensOf(context));

  Map<String, _Taken> _taken() => widget.boar
      ? {
          for (final b in context.read<BoarController>().boars)
            b.boarNumber.trim().toLowerCase(): _Taken(archived: b.archived),
        }
      : {
          for (final s in context.read<SowController>().sows)
            s.tagId.trim().toLowerCase(): _Taken(archived: s.archived, sow: s),
        };

  _Row _newRow(String tag, Map<String, _Taken> taken) => _Row(
    tag: tag,
    used: taken[tag.toLowerCase()],
    breed: _sharedBreed,
    pen: _sharedPen,
  );

  Future<void> _registerAll(List<_Row> todo) async {
    setState(() => _progress = (done: 0, n: todo.length));
    final failed = <String, String>{};
    var saved = 0;
    final pens = farmPensOf(context);
    for (final r in todo) {
      try {
        final pen = r.pen.trim().isEmpty ? '' : penToSave(r.pen, pens);
        final weight = r.weight.trim().isEmpty ? null : r.weight.trim();
        final String id;
        if (widget.boar) {
          id = (await context.read<BoarController>().createBoar(
            boarNumber: r.tag,
            idType: idTypeEarTag,
            looks: '',
            pen: pen,
            breed: r.breed,
            weight: weight,
            registrationDate: todayString(),
          )).id;
        } else {
          id = (await context.read<SowController>().createSow(
            tagId: r.tag,
            idType: idTypeEarTag,
            looks: '',
            pen: pen,
            breed: r.breed,
            weight: weight,
          )).id;
        }
        widget.onSaved(id);
        saved += 1;
      } catch (error) {
        failed[r.tag] = describeError(error);
      }
      if (!mounted) return;
      setState(() => _progress = (done: saved + failed.length, n: todo.length));
    }
    if (!mounted) return;
    setState(() => _progress = null);
    if (failed.isEmpty) {
      // After a tap (not while drawing): tRead.
      final message = context.tRead('multipleRegisteredSuccess', {
        'count': saved,
        'type': context.tRead(widget.boar ? 'regManyBoars' : 'regManySows'),
      });
      Navigator.of(context).pop();
      showSnack(context, message);
      return;
    }
    // Only the ones not saved stay, each with why.
    setState(() {
      _rows = [
        for (final r in _rows!)
          if (failed.containsKey(r.tag)) r..error = failed[r.tag],
      ];
      _target = failed.length;
      _trimmed = [];
    });
    showSnack(
      context,
      context.tRead('regSomeFailed', {'n': failed.length}),
      isError: true,
    );
  }

  @override
  Widget build(BuildContext context) {
    final rows = _rows;
    return rows == null ? _step1(context) : _step2(context, rows);
  }

  // ── Step 1: From … To, one breed and pen for all ──
  Widget _step1(BuildContext context) {
    final r = numbersInRow(_from.text, _to.text);
    final numbers = r.numbers;
    final preview = numbers.length > 2
        ? '${numbers[0]}, ${numbers[1]} … ${numbers.last}'
        : numbers.join(', ');
    final problemText = switch (r.problem) {
      RowProblem.notNumbers => context.t('regRowNotNumbers'),
      RowProblem.backwards => context.t('regRowBackwards'),
      RowProblem.tooMany => context.t('regRowTooMany', {'max': maxInARow}),
      null => null,
    };
    Widget numberBox(
      TextEditingController c,
      String label,
      String hint,
      Key key,
    ) => Expanded(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _label(context, label),
          const SizedBox(height: 6),
          TextField(
            key: key,
            controller: c,
            keyboardType: TextInputType.number,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly],
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(hintText: hint),
          ),
        ],
      ),
    );
    return Column(
      key: const Key('registerInARow'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            numberBox(_from, context.t('regFrom'), '001', const Key('rowFrom')),
            const SizedBox(width: 12),
            numberBox(_to, context.t('regTo'), '100', const Key('rowTo')),
          ],
        ),
        const SizedBox(height: 6),
        Text(
          problemText ??
              (numbers.isEmpty
                  ? ''
                  : '${context.t('idLabelEarTag')}: ${context.t('regRowPreview', {'list': preview, 'n': numbers.length})}'),
          key: const Key('rowPreview'),
          style: TextStyle(
            fontSize: 13,
            color: problemText != null
                ? AppColors.red600
                : AppColors.neutral500,
          ),
        ),
        const SizedBox(height: 16),
        Text(
          context.t('regSameForAll').toUpperCase(),
          style: const TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w600,
            letterSpacing: 0.6,
            color: AppColors.neutral400,
          ),
        ),
        const SizedBox(height: 10),
        _label(context, context.t('breed')),
        const SizedBox(height: 6),
        AppDropdownField<String>(
          initialValue: _breed,
          isExpanded: true,
          items: [
            for (final b in widget.breeds)
              DropdownMenuItem(value: b, child: Text(b)),
          ],
          onChanged: (v) => setState(() => _breed = v ?? _breed),
        ),
        if (_breed == widget.otherBreed) ...[
          const SizedBox(height: 16),
          _label(context, context.t('otherBreed')),
          const SizedBox(height: 6),
          TextField(
            controller: _otherText,
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(hintText: context.t('enterBreedName')),
          ),
        ],
        const SizedBox(height: 16),
        _label(context, context.t('penLabel'), optional: true),
        const SizedBox(height: 6),
        TextField(
          controller: _pen,
          decoration: InputDecoration(
            hintText: context.t('penPlaceholder'),
            helperText: context.t('penHint'),
            helperMaxLines: 2,
          ),
        ),
        ValueListenableBuilder<TextEditingValue>(
          valueListenable: _pen,
          builder: (context, value, _) => PenSuggestions(
            typed: value.text,
            pens: farmPensOf(context),
            onPick: (p) => _pen.text = p,
          ),
        ),
        const SizedBox(height: 24),
        PrimaryButton(
          key: const Key('rowSeeList'),
          label: context.t('regSeeList', {'n': numbers.length}),
          onPressed: numbers.isEmpty || _sharedBreed.isEmpty
              ? null
              : () {
                  final taken = _taken();
                  setState(() {
                    _rows = [for (final n in numbers) _newRow(n, taken)];
                    _target = numbers.length;
                    _trimmed = [];
                  });
                },
        ),
      ],
    );
  }

  // ── Step 2: the list ──
  Widget _step2(BuildContext context, List<_Row> rows) {
    final fresh = [
      for (final r in rows)
        if (r.used == null) r,
    ];
    final kept = [
      for (final r in fresh)
        if (!r.removed) r,
    ];
    final used = [
      for (final r in rows)
        if (r.used != null) r,
    ];
    final leftOut = fresh.length - kept.length + _trimmed.length;
    final last = rows.last.tag;
    final taken = _taken();
    // Short because numbers were SKIPPED (they already have one): offer the
    // next free ones. Left out is her choice — never replaced.
    final missing = math.max(0, _target - fresh.length - _trimmed.length);
    final extra = missing == 0
        ? const <String>[]
        : nextFreeNumbers(last, missing, taken.containsKey);
    final badWeight = kept.any(
      (r) =>
          r.weight.trim().isNotEmpty && !((double.tryParse(r.weight) ?? 0) > 0),
    );
    final shared = _sharedBreed;
    final sharedPen = _sharedPen;
    // Rows' pen choices: the farm's pens and any new one typed in this list.
    final rowPens = farmPens([
      ...farmPensOf(context),
      sharedPen,
      for (final r in rows) r.pen,
    ]);
    final rowBreeds = {
      for (final b in widget.breeds)
        if (b != widget.otherBreed) b,
      if (shared.isNotEmpty) shared,
      for (final r in rows)
        if (r.breed.isNotEmpty) r.breed,
    }.toList();
    String why(_Taken a) => !a.archived
        ? context.t('regInFarm')
        : a.sow != null
        ? context.t('regArchived', {
            'one': _one,
            'line': archiveLine(context, a.sow!, context.fmtDate),
          })
        : context.t('regArchivedNoLine', {'one': _one});

    void leaveOut(_Row r) => setState(() {
      r.removed = true;
      // Left out at the END: the list gets shorter (Undo below).
      final cut = <_Row>[];
      while (rows.length > 1 && rows.last.removed) {
        cut.insert(0, rows.removeLast());
      }
      if (cut.isNotEmpty) _trimmed = [...cut, ..._trimmed];
    });

    InputDecoration box(bool changed, {bool bad = false, String? hint}) =>
        InputDecoration(
          isDense: true,
          hintText: hint,
          contentPadding: const EdgeInsets.symmetric(
            horizontal: 8,
            vertical: 9,
          ),
          filled: true,
          fillColor: bad
              ? AppColors.red50
              : changed
              ? AppColors.emerald50
              : AppColors.white,
          enabledBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(8),
            borderSide: BorderSide(
              color: bad
                  ? const Color(0xFFF87171)
                  : changed
                  ? const Color(0xFF34D399)
                  : AppColors.neutral200,
            ),
          ),
        );
    final changedStyle = const TextStyle(
      fontSize: 13,
      fontWeight: FontWeight.w600,
      color: AppColors.neutral900,
    );
    const plainStyle = TextStyle(fontSize: 13, color: AppColors.neutral900);

    Widget rowCard(_Row r) {
      if (r.removed) {
        return Padding(
          key: Key('row-${r.tag}'),
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
          child: Row(
            children: [
              SizedBox(
                width: 44,
                child: Text(
                  r.tag,
                  style: const TextStyle(
                    fontWeight: FontWeight.w700,
                    color: AppColors.neutral400,
                    decoration: TextDecoration.lineThrough,
                  ),
                ),
              ),
              Expanded(
                child: Text(
                  context.t('regLeftOut'),
                  style: const TextStyle(
                    fontSize: 13,
                    color: AppColors.neutral400,
                  ),
                ),
              ),
              TextButton(
                key: Key('rowUndo-${r.tag}'),
                onPressed: () => setState(() => r.removed = false),
                child: Text(context.t('regUndo')),
              ),
            ],
          ),
        );
      }
      final weightBad =
          r.weight.trim().isNotEmpty && !((double.tryParse(r.weight) ?? 0) > 0);
      return Container(
        key: Key('row-${r.tag}'),
        margin: const EdgeInsets.only(bottom: 6),
        padding: const EdgeInsets.fromLTRB(10, 4, 4, 8),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.neutral100),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    r.tag,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: AppColors.neutral900,
                    ),
                  ),
                ),
                IconButton(
                  key: Key('rowRemove-${r.tag}'),
                  tooltip: context.t('regLeaveOut'),
                  visualDensity: VisualDensity.compact,
                  onPressed: _progress != null ? null : () => leaveOut(r),
                  icon: const LucideIcon(
                    Lucide.x,
                    size: 16,
                    color: AppColors.neutral400,
                  ),
                ),
              ],
            ),
            Padding(
              padding: const EdgeInsets.only(right: 6),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    flex: 13,
                    child: AppDropdownField<String>(
                      key: Key('rowBreed-${r.tag}'),
                      initialValue: r.breed,
                      isExpanded: true,
                      isDense: true,
                      style: r.breed != shared ? changedStyle : plainStyle,
                      decoration: box(r.breed != shared),
                      items: [
                        for (final b in rowBreeds)
                          DropdownMenuItem(
                            value: b,
                            child: Text(b, overflow: TextOverflow.ellipsis),
                          ),
                      ],
                      onChanged: (v) => setState(() => r.breed = v ?? r.breed),
                    ),
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    flex: 10,
                    child: _typingPen == r.tag
                        // "+ New pen…": type it (Done or leaving the box keeps it).
                        ? Focus(
                            onFocusChange: (focused) {
                              if (focused) return;
                              setState(() {
                                _typingPen = null;
                                r.pen = r.pen.trim().isEmpty
                                    ? ''
                                    : penToSave(r.pen, rowPens);
                              });
                            },
                            child: TextFormField(
                              key: Key('rowPenNew-${r.tag}'),
                              autofocus: true,
                              initialValue: r.pen,
                              maxLength: 100,
                              style: changedStyle,
                              decoration: box(
                                true,
                                hint: context.t('penNewPlaceholder'),
                              ).copyWith(counterText: ''),
                              onChanged: (v) => r.pen = v,
                              onFieldSubmitted: (_) =>
                                  FocusScope.of(context).unfocus(),
                            ),
                          )
                        : AppDropdownField<String>(
                            key: Key('rowPen-${r.tag}'),
                            initialValue: r.pen,
                            isDense: true,
                            style: r.pen != sharedPen
                                ? changedStyle
                                : plainStyle,
                            decoration: box(r.pen != sharedPen),
                            hint: Text(context.t('penNone')),
                            items: [
                              for (final p in rowPens)
                                DropdownMenuItem(
                                  value: p,
                                  child: Text(
                                    p,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                              DropdownMenuItem(
                                value: '',
                                child: Text(
                                  context.t('penNone'),
                                  style: const TextStyle(
                                    color: AppColors.neutral500,
                                  ),
                                ),
                              ),
                              DropdownMenuItem(
                                value: _newPen,
                                child: Text(
                                  context.t('penNewOption'),
                                  style: const TextStyle(
                                    color: AppColors.emerald700,
                                  ),
                                ),
                              ),
                            ],
                            onChanged: (v) => setState(() {
                              if (v == _newPen) {
                                r.pen = '';
                                _typingPen = r.tag;
                              } else {
                                r.pen = v ?? '';
                              }
                            }),
                          ),
                  ),
                  const SizedBox(width: 6),
                  SizedBox(
                    width: 64,
                    child: TextFormField(
                      key: Key('rowWeight-${r.tag}'),
                      initialValue: r.weight,
                      keyboardType: const TextInputType.numberWithOptions(
                        decimal: true,
                      ),
                      inputFormatters: [
                        FilteringTextInputFormatter.allow(RegExp(r'[0-9.]')),
                      ],
                      style: r.weight.isNotEmpty ? changedStyle : plainStyle,
                      decoration: box(
                        r.weight.isNotEmpty,
                        bad: weightBad,
                        hint: 'kg',
                      ),
                      onChanged: (v) => setState(() => r.weight = v),
                    ),
                  ),
                ],
              ),
            ),
            if (r.error != null) ...[
              const SizedBox(height: 4),
              Text(
                r.error!,
                style: const TextStyle(fontSize: 12, color: AppColors.red600),
              ),
            ],
          ],
        ),
      );
    }

    Widget chip(String text, Color bg, Color fg) => Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        text,
        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: fg),
      ),
    );

    final first = kept.isNotEmpty ? kept.first.tag : rows.first.tag;
    final lastKept = kept.isNotEmpty ? kept.last.tag : last;
    return Column(
      key: const Key('registerInARowList'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // What's being registered, in one look.
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppColors.neutral200),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          context.t('idLabelEarTag').toUpperCase(),
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            letterSpacing: 0.6,
                            color: AppColors.neutral400,
                          ),
                        ),
                        Text(
                          '$first – $lastKept',
                          key: const Key('rowRange'),
                          style: const TextStyle(
                            fontSize: 22,
                            fontWeight: FontWeight.w700,
                            color: AppColors.neutral900,
                          ),
                        ),
                        Text(
                          '$shared · ${sharedPen.isEmpty ? context.t('penNone') : sharedPen}',
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 13,
                            color: AppColors.neutral600,
                          ),
                        ),
                      ],
                    ),
                  ),
                  OutlinedButton(
                    key: const Key('rowChange'),
                    onPressed: _progress != null
                        ? null
                        : () => setState(() => _rows = null),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.neutral700,
                      side: const BorderSide(color: AppColors.neutral200),
                      minimumSize: const Size(0, 34),
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                    ),
                    child: Text(context.t('regChange')),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  chip(
                    context.t('regNNew', {'n': kept.length}),
                    AppColors.emerald100,
                    AppColors.emerald800,
                  ),
                  if (used.isNotEmpty)
                    chip(
                      context.t('regNSkipped', {'n': used.length}),
                      AppColors.amber100,
                      AppColors.amber800,
                    ),
                  if (leftOut > 0)
                    chip(
                      context.t('regNLeftOut', {'n': leftOut}),
                      AppColors.neutral100,
                      AppColors.neutral600,
                    ),
                ],
              ),
            ],
          ),
        ),
        // Skipped: why, in one box — and the offer to make up for them.
        if (used.isNotEmpty || extra.isNotEmpty) ...[
          const SizedBox(height: 12),
          Container(
            key: const Key('rowSkipped'),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppColors.amber50,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.amber200),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (used.isNotEmpty) ...[
                  Text(
                    '⚠ ${context.t('regSkippedTitle', {'one': _one})}',
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: AppColors.amber900,
                    ),
                  ),
                  const SizedBox(height: 4),
                  for (final r in used)
                    Padding(
                      padding: const EdgeInsets.only(top: 2),
                      child: Text.rich(
                        TextSpan(
                          children: [
                            TextSpan(
                              text: '${r.tag}  ',
                              style: const TextStyle(
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            TextSpan(text: why(r.used!)),
                          ],
                        ),
                        style: const TextStyle(
                          fontSize: 13,
                          color: AppColors.amber900,
                        ),
                      ),
                    ),
                ],
                if (extra.isNotEmpty) ...[
                  if (used.isNotEmpty)
                    const Divider(height: 20, color: AppColors.amber200),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Text(
                        context.t('regWantAll', {'n': _target}),
                        style: const TextStyle(
                          fontSize: 13,
                          color: AppColors.amber900,
                        ),
                      ),
                      OutlinedButton(
                        key: const Key('rowAddMore'),
                        onPressed: () => setState(
                          () => rows.addAll([
                            for (final n in extra) _newRow(n, taken),
                          ]),
                        ),
                        style: OutlinedButton.styleFrom(
                          foregroundColor: AppColors.emerald700,
                          backgroundColor: AppColors.white,
                          side: const BorderSide(
                            color: AppColors.emerald600,
                            width: 1.5,
                          ),
                          minimumSize: const Size(0, 32),
                          padding: const EdgeInsets.symmetric(horizontal: 10),
                        ),
                        child: Text(
                          '+ ${context.t('regAddThese', {'list': extra.join(context.t('regAnd'))})}',
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    context.t('regOnlyIf'),
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.amber800,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
        const SizedBox(height: 14),
        Wrap(
          alignment: WrapAlignment.spaceBetween,
          children: [
            Text(
              context.t('regNewOnes', {'many': _many, 'n': kept.length}),
              style: const TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w600,
                color: AppColors.neutral900,
              ),
            ),
            Text(
              context.t('regRowHelp'),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
          ],
        ),
        const SizedBox(height: 8),
        for (final r in fresh) rowCard(r),
        if (_trimmed.isNotEmpty)
          Container(
            key: const Key('rowTrimmed'),
            padding: const EdgeInsets.fromLTRB(12, 4, 4, 4),
            decoration: BoxDecoration(
              color: AppColors.neutral50,
              borderRadius: BorderRadius.circular(12),
            ),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    context.t('regTrimmed', {
                      'list': _trimmed.map((r) => r.tag).join(', '),
                      'last': last,
                    }),
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppColors.neutral500,
                    ),
                  ),
                ),
                TextButton(
                  key: const Key('rowUndoTrim'),
                  onPressed: () => setState(() {
                    for (final r in _trimmed) {
                      r.removed = false;
                    }
                    rows.addAll(_trimmed);
                    _trimmed = [];
                  }),
                  child: Text(context.t('regUndo')),
                ),
              ],
            ),
          ),
        const SizedBox(height: 20),
        // The math, then the button (it pulses when its number changes).
        Wrap(
          key: const Key('rowSum'),
          alignment: WrapAlignment.center,
          spacing: 6,
          children: [
            Text(
              context.t('regSumNumbers', {'n': rows.length + _trimmed.length}),
              style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
            ),
            if (used.isNotEmpty)
              Text(
                '− ${context.t('regSumUsed', {'n': used.length, 'one': _one})}',
                style: const TextStyle(
                  fontSize: 13,
                  color: AppColors.neutral500,
                ),
              ),
            if (leftOut > 0)
              Text(
                '− ${context.t('regSumOut', {'n': leftOut})}',
                style: const TextStyle(
                  fontSize: 13,
                  color: AppColors.neutral500,
                ),
              ),
            Text.rich(
              TextSpan(
                children: [
                  const TextSpan(text: '= '),
                  TextSpan(
                    text: context.t('regNNew', {'n': kept.length}),
                    style: const TextStyle(
                      fontWeight: FontWeight.w700,
                      color: AppColors.neutral900,
                    ),
                  ),
                ],
              ),
              style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
            ),
          ],
        ),
        if (badWeight) ...[
          const SizedBox(height: 4),
          Text(
            context.t('weightPositive'),
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 12, color: AppColors.red600),
          ),
        ],
        const SizedBox(height: 8),
        TweenAnimationBuilder<double>(
          key: ValueKey(kept.length),
          tween: Tween(begin: 0, end: 1),
          duration: const Duration(milliseconds: 450),
          builder: (context, v, child) => Transform.scale(
            scale: 1 + 0.02 * math.sin(v * math.pi),
            child: child,
          ),
          child: PrimaryButton(
            key: const Key('rowRegister'),
            label: _progress != null
                ? context.t('regRegistering', {
                    'done': _progress!.done,
                    'n': _progress!.n,
                  })
                : context.t('regRegisterNew', {
                    'n': kept.length,
                    'many': _many,
                  }),
            loading: _progress != null,
            onPressed: kept.isEmpty || badWeight
                ? null
                : () => _registerAll(kept),
          ),
        ),
      ],
    );
  }

  Widget _label(BuildContext context, String text, {bool optional = false}) {
    const style = TextStyle(
      fontSize: 14,
      fontWeight: FontWeight.w500,
      color: AppColors.neutral700,
    );
    return Text.rich(
      TextSpan(
        children: [
          TextSpan(text: text),
          if (optional)
            TextSpan(
              text: ' (${context.t('optional')})',
              style: const TextStyle(
                fontWeight: FontWeight.w400,
                color: AppColors.neutral500,
              ),
            ),
        ],
      ),
      style: style,
    );
  }
}
