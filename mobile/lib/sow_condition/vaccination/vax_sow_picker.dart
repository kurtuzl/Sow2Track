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

class _CareBadges extends StatelessWidget {
  const _CareBadges(this.o);
  final VaxSowOption o;

  @override
  Widget build(BuildContext context) {
    Widget badge(String text, Color fg, Color bg, Color border) => Container(
          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
          decoration: BoxDecoration(
            color: bg,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: border),
          ),
          child: Text(text, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: fg)),
        );
    return Wrap(spacing: 6, runSpacing: 4, children: [
      if (o.overdue > 0)
        badge(context.t('vaxOverdueCount', {'n': o.overdue}), AppColors.red700, AppColors.red50, AppColors.red200),
      if (o.dueSoon > 0)
        badge(context.t('vaxDueWeekCount', {'n': o.dueSoon}), AppColors.amber700, AppColors.amber50, AppColors.amber200),
    ]);
  }
}

/// Select Sow: a field showing the picked sow (tag, breed, stage, care that
/// needs doing) that opens a searchable list grouped by stage. Same as Web.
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
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          child: Row(
            children: [
              const PigIcon(PigIconKind.sow, size: 20, color: AppColors.neutral500),
              const SizedBox(width: 10),
              Expanded(
                child: picked == null
                    ? Text(context.t('selectSow'), style: const TextStyle(fontSize: 14, color: AppColors.neutral400))
                    : Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text.rich(
                            TextSpan(children: [
                              TextSpan(
                                text: picked.tagId,
                                style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.neutral900),
                              ),
                              TextSpan(
                                text: '  ${picked.breed.isEmpty ? '—' : picked.breed}',
                                style: const TextStyle(color: AppColors.neutral500),
                              ),
                            ]),
                            style: const TextStyle(fontSize: 14),
                            overflow: TextOverflow.ellipsis,
                          ),
                          const SizedBox(height: 4),
                          Wrap(
                            spacing: 8,
                            runSpacing: 4,
                            crossAxisAlignment: WrapCrossAlignment.center,
                            children: [_StageText(picked), _CareBadges(picked)],
                          ),
                        ],
                      ),
              ),
              const LucideIcon(Lucide.chevronDown, size: 18, color: AppColors.neutral400),
            ],
          ),
        ),
      ),
    );
  }
}

class _StageText extends StatelessWidget {
  const _StageText(this.o);
  final VaxSowOption o;

  @override
  Widget build(BuildContext context) {
    final s = _stage(o.stage);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        _Dot(s.dot),
        const SizedBox(width: 6),
        Text(
          o.bredOn != null
              ? '${context.t(s.key)} · ${context.t('vaxBredAgainOn', {'date': formatDate(o.bredOn)})}'
              : o.day == null
              ? context.t(s.key)
              : '${context.t(s.key)} · ${context.t('vaxDayN', {'n': o.day!})}',
          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: s.text),
        ),
      ],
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
        const SizedBox(height: 8),
        if (shown.isEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 16),
            child: Text(context.t('vaxNoSowMatches'), style: const TextStyle(color: AppColors.neutral500)),
          ),
        for (final stage in VaxSowStage.values)
          if (shown.any((o) => o.stage == stage)) ...[
            Padding(
              padding: const EdgeInsets.only(top: 12, bottom: 4),
              child: Text(
                context.t(_stage(stage).key).toUpperCase(),
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 0.6,
                  color: _stage(stage).text,
                ),
              ),
            ),
            for (final o in shown)
              if (o.stage == stage)
                Material(
                  color: o.id == widget.value ? AppColors.emerald50 : Colors.transparent,
                  borderRadius: BorderRadius.circular(10),
                  child: InkWell(
                    key: Key('vaxSowOption-${o.id}'),
                    borderRadius: BorderRadius.circular(10),
                    onTap: () => Navigator.of(context).pop(o.id),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 10),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text.rich(
                                  TextSpan(children: [
                                    TextSpan(
                                      text: o.tagId,
                                      style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.neutral900),
                                    ),
                                    TextSpan(
                                      text: '  ${o.breed.isEmpty ? '—' : o.breed}',
                                      style: const TextStyle(color: AppColors.neutral500),
                                    ),
                                    if (o.day != null)
                                      TextSpan(
                                        text: '  ${context.t('vaxDayN', {'n': o.day!})}',
                                        style: TextStyle(fontWeight: FontWeight.w600, color: _stage(o.stage).text),
                                      ),
                                  ]),
                                  style: const TextStyle(fontSize: 14),
                                ),
                                if (o.overdue > 0 || o.dueSoon > 0) ...[
                                  const SizedBox(height: 4),
                                  _CareBadges(o),
                                ],
                              ],
                            ),
                          ),
                          if (o.id == widget.value)
                            const LucideIcon(Lucide.check, size: 18, color: AppColors.emerald600),
                        ],
                      ),
                    ),
                  ),
                ),
          ],
      ],
    );
  }
}
