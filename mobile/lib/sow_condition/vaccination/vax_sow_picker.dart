import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/pig_icons.dart';

/// `nursing`: not in a cycle (or bred, not confirmed) while her last litter
/// still nurses. Same as Web.
enum VaxSowStage { gestation, lactating, nursing, none }

/// One sow in Select Sow: her stage (and day in it) and her care that needs
/// doing — overdue, or due within a week. Same as Web's `VaxSowOption`.
class VaxSowOption {
  const VaxSowOption({
    required this.id,
    required this.tagId,
    required this.breed,
    required this.stage,
    required this.day,
    required this.overdue,
    required this.dueSoon,
    this.bredOn,
  });

  final String id;
  final String tagId;
  final String breed;
  final VaxSowStage stage;

  /// Day of gestation / lactation (none: null).
  final int? day;
  final int overdue;
  final int dueSoon;

  /// `nursing` and bred again: her new breeding date.
  final String? bredOn;
}

/// Select Sow order — the sow that needs you soonest first:
///   1. care to do: most overdue first, then most due soon;
///   2. then by stage (In Gestation, After Farrowing, Not in Gestation);
///   3. then the nearest event: the highest day first (closest to farrowing /
///      weaning); sows with no day, by tag.
/// The page opens on the first one. Same as Web's `compareVaxSows`.
int compareVaxSows(VaxSowOption a, VaxSowOption b) {
  final byOverdue = b.overdue - a.overdue;
  if (byOverdue != 0) return byOverdue;
  final bySoon = b.dueSoon - a.dueSoon;
  if (bySoon != 0) return bySoon;
  final byStage = a.stage.index - b.stage.index;
  if (byStage != 0) return byStage;
  final byDay = (b.day ?? -1) - (a.day ?? -1);
  if (byDay != 0) return byDay;
  return a.tagId.compareTo(b.tagId);
}

({Color dot, Color text, String key}) _stage(VaxSowStage s) => switch (s) {
      VaxSowStage.gestation => (dot: AppColors.emerald500, text: AppColors.emerald700, key: 'inGestationSectionTitle'),
      VaxSowStage.lactating => (dot: AppColors.pink500, text: AppColors.pink700, key: 'lactatingSectionTitle'),
      VaxSowStage.nursing => (dot: AppColors.pink500, text: AppColors.pink700, key: 'vaxPigletsNursing'),
      VaxSowStage.none => (dot: AppColors.blue500, text: AppColors.blue700, key: 'notInGestationSectionTitle'),
    };

class _Dot extends StatelessWidget {
  const _Dot(this.color);
  final Color color;
  @override
  Widget build(BuildContext context) =>
      Container(width: 8, height: 8, decoration: BoxDecoration(color: color, shape: BoxShape.circle));
}

/// Her stage as a round icon: a sow (In Gestation / Open) or a sow with her
/// piglet (After Farrowing / piglets nursing), in the stage's colour.
class _StageAvatar extends StatelessWidget {
  const _StageAvatar(this.stage, {this.size = 36});
  final VaxSowStage stage;
  final double size;

  @override
  Widget build(BuildContext context) {
    final s = _stage(stage);
    final withPiglet = stage == VaxSowStage.lactating || stage == VaxSowStage.nursing;
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(color: s.dot.withValues(alpha: 0.12), shape: BoxShape.circle),
      child: PigIcon(withPiglet ? PigIconKind.sowWithPiglet : PigIconKind.sow, size: size * 0.58, color: s.text),
    );
  }
}

/// Her care that needs doing, as small pills stacked on the right.
class _CarePills extends StatelessWidget {
  const _CarePills(this.o, {this.row = false});
  final VaxSowOption o;

  /// Side by side (under the text) instead of stacked on the right.
  final bool row;

  @override
  Widget build(BuildContext context) {
    Widget pill(String text, Color fg, Color bg, Color border) => Container(
          margin: const EdgeInsets.only(top: 2),
          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 1),
          decoration: BoxDecoration(
            color: bg,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: border),
          ),
          child: Text(text, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: fg)),
        );
    final pills = [
        if (o.overdue > 0)
          pill(context.t('vaxOverdueCount', {'n': o.overdue}), AppColors.red700, AppColors.red50, AppColors.red200),
        if (o.dueSoon > 0)
          pill(context.t('vaxDueWeekCount', {'n': o.dueSoon}), AppColors.amber700, AppColors.amber50, AppColors.amber200),
    ];
    return row
        ? Wrap(spacing: 6, runSpacing: 4, children: pills)
        : Column(crossAxisAlignment: CrossAxisAlignment.end, mainAxisSize: MainAxisSize.min, children: pills);
  }
}

/// "Landrace · Day 39" — her breed, then her stage's day in its colour (or
/// "bred again Oct 14" for a nursing sow bred again).
class _SubLine extends StatelessWidget {
  const _SubLine(this.o, {this.withStage = false, this.lines = 1});
  final VaxSowOption o;

  /// Lines it may use (the field allows two, so nothing is cut off).
  final int lines;

  /// Also say the stage ("Piglets nursing · …") — on the field, where there's
  /// no stage heading above.
  final bool withStage;

  @override
  Widget build(BuildContext context) {
    final s = _stage(o.stage);
    final stageBits = [
      if (withStage) context.t(s.key),
      if (o.bredOn != null)
        context.t('vaxBredAgainOn', {'date': formatDate(o.bredOn)})
      else if (o.day != null)
        context.t('vaxDayN', {'n': o.day!}),
    ].join(' · ');
    return Text.rich(
      TextSpan(children: [
        TextSpan(text: o.breed.isEmpty ? '—' : o.breed, style: const TextStyle(color: AppColors.neutral500)),
        if (stageBits.isNotEmpty)
          TextSpan(
            text: ' · $stageBits',
            style: TextStyle(fontWeight: FontWeight.w600, color: s.text),
          ),
      ]),
      maxLines: lines,
      overflow: TextOverflow.ellipsis,
      style: const TextStyle(fontSize: 12),
    );
  }
}

/// Select Sow: a field showing the picked sow (icon, tag, breed, stage, care
/// that needs doing) that opens a searchable list grouped by stage. Same as
/// Web.
class VaxSowPicker extends StatelessWidget {
  const VaxSowPicker({super.key, required this.options, required this.value, required this.onChanged});

  final List<VaxSowOption> options;
  final String value;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    final picked = options.where((o) => o.id == value).firstOrNull;
    return Material(
      color: AppColors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: const BorderSide(color: AppColors.neutral200),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: const Key('vaxSowPicker'),
        onTap: () async {
          final id = await showAppBottomSheet<String>(
            context,
            title: context.tRead('vaxSelectSowLabel'),
            child: _SowList(options: options, value: value),
          );
          if (id != null && id != value) onChanged(id);
        },
        child: Padding(
          padding: const EdgeInsets.fromLTRB(10, 10, 10, 10),
          child: picked == null
              ? Row(children: [
                  const PigIcon(PigIconKind.sow, size: 20, color: AppColors.neutral400),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(context.t('selectSow'), style: const TextStyle(fontSize: 14, color: AppColors.neutral400)),
                  ),
                  const LucideIcon(Lucide.chevronDown, size: 18, color: AppColors.neutral400),
                ])
              : Row(
                  children: [
                    _StageAvatar(picked.stage, size: 38),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            picked.tagId,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: AppColors.neutral900),
                          ),
                          const SizedBox(height: 1),
                          _SubLine(picked, withStage: true, lines: 2),
                          if (picked.overdue + picked.dueSoon > 0) ...[
                            const SizedBox(height: 4),
                            _CarePills(picked, row: true),
                          ],
                        ],
                      ),
                    ),
                    const SizedBox(width: 4),
                    const LucideIcon(Lucide.chevronDown, size: 18, color: AppColors.neutral400),
                  ],
                ),
        ),
      ),
    );
  }
}

class _SowList extends StatefulWidget {
  const _SowList({required this.options, required this.value});
  final List<VaxSowOption> options;
  final String value;

  @override
  State<_SowList> createState() => _SowListState();
}

class _SowListState extends State<_SowList> {
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final q = _query.trim().toLowerCase();
    final shown = [
      for (final o in widget.options)
        if (q.isEmpty || o.tagId.toLowerCase().contains(q) || o.breed.toLowerCase().contains(q)) o,
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        TextField(
          key: const Key('vaxSowSearch'),
          onChanged: (v) => setState(() => _query = v),
          decoration: InputDecoration(
            hintText: context.t('vaxSearchSowPlaceholder'),
            prefixIcon: const Padding(
              padding: EdgeInsets.all(12),
              child: LucideIcon(Lucide.search, size: 18, color: AppColors.neutral400),
            ),
            isDense: true,
          ),
        ),
        const SizedBox(height: 4),
        if (shown.isEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 16),
            child: Text(context.t('vaxNoSowMatches'), style: const TextStyle(color: AppColors.neutral500)),
          ),
        for (final stage in VaxSowStage.values)
          if (shown.any((o) => o.stage == stage)) ...[
            // Stage heading with its count.
            Padding(
              padding: const EdgeInsets.fromLTRB(4, 16, 4, 6),
              child: Row(
                children: [
                  _Dot(_stage(stage).dot),
                  const SizedBox(width: 6),
                  Text(
                    context.t(_stage(stage).key).toUpperCase(),
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                      letterSpacing: 0.6,
                      color: _stage(stage).text,
                    ),
                  ),
                  const SizedBox(width: 6),
                  Text(
                    '${shown.where((o) => o.stage == stage).length}',
                    style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.neutral400),
                  ),
                ],
              ),
            ),
            // One card per stage; one row per sow, all the same shape.
            Container(
              clipBehavior: Clip.antiAlias,
              decoration: BoxDecoration(
                color: AppColors.white,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppColors.neutral200),
              ),
              child: Column(
                children: [
                  for (final (i, o) in [for (final o in shown) if (o.stage == stage) o].indexed) ...[
                    if (i > 0) const Divider(height: 1, indent: 58, color: AppColors.neutral100),
                    Material(
                      color: o.id == widget.value ? AppColors.emerald50 : AppColors.white,
                      child: InkWell(
                        key: Key('vaxSowOption-${o.id}'),
                        onTap: () => Navigator.of(context).pop(o.id),
                        child: Padding(
                          padding: const EdgeInsets.fromLTRB(10, 10, 12, 10),
                          child: Row(
                            children: [
                              _StageAvatar(o.stage),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      o.tagId,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 14,
                                        fontWeight: FontWeight.w700,
                                        color: AppColors.neutral900,
                                      ),
                                    ),
                                    const SizedBox(height: 1),
                                    _SubLine(o),
                                  ],
                                ),
                              ),
                              if (o.overdue + o.dueSoon > 0) ...[
                                const SizedBox(width: 8),
                                _CarePills(o),
                              ],
                              if (o.id == widget.value) ...[
                                const SizedBox(width: 8),
                                const LucideIcon(Lucide.check, size: 18, color: AppColors.emerald600),
                              ],
                            ],
                          ),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
      ],
    );
  }
}
