import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/assessment_rules.dart';
import '../../i18n/t.dart';

/// The Health Assessment v2 checklist (Owner and Caretaker, new and edit):
/// short sections, one tap per answer. Level questions take one answer; sign
/// lists can have several ("None" clears the rest). The stage decides the
/// stage-only section (pregnancy signs / udder & nursing / none when Open).
/// Same as Web's `AssessmentChecklist`.
class AssessmentChecklist extends StatefulWidget {
  const AssessmentChecklist({
    super.key,
    required this.form,
    required this.stage,
    this.gestationDay = 0,
    this.daysAfterFarrowing,
    this.enabled = true,
    this.onChanged,
  });

  /// Edited in place; [onChanged] is called after every change.
  final ChecklistForm form;
  final String stage;
  final int gestationDay;
  final int? daysAfterFarrowing;
  final bool enabled;
  final VoidCallback? onChanged;

  @override
  State<AssessmentChecklist> createState() => _AssessmentChecklistState();
}

class _AssessmentChecklistState extends State<AssessmentChecklist> {
  void _changed() {
    setState(() {});
    widget.onChanged?.call();
  }

  void _setSingle(String key, String value) {
    widget.form.singles[key] = value;
    _changed();
  }

  void _toggle(String key, String? value) {
    final current = [...?widget.form.list(key)];
    // null = "None" — clears every sign.
    if (value == null) {
      widget.form.lists[key] = [];
    } else if (current.contains(value)) {
      widget.form.lists[key] = current..remove(value);
    } else {
      widget.form.lists[key] = current..add(value);
    }
    _changed();
  }

  Widget _chip(String testKey, String label, bool selected, VoidCallback onTap, {required bool multi}) {
    return InkWell(
      key: Key(testKey),
      borderRadius: BorderRadius.circular(12),
      onTap: widget.enabled ? onTap : null,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
        decoration: BoxDecoration(
          color: selected ? AppColors.emerald50 : AppColors.white,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: selected ? AppColors.emerald600 : AppColors.neutral200, width: 1.5),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              multi
                  ? (selected ? Icons.check_box_rounded : Icons.check_box_outline_blank_rounded)
                  : (selected ? Icons.radio_button_checked_rounded : Icons.radio_button_unchecked_rounded),
              size: 18,
              color: selected ? AppColors.emerald600 : AppColors.neutral300,
            ),
            const SizedBox(width: 6),
            Flexible(
              child: Text(
                label,
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w500,
                  color: selected ? AppColors.emerald800 : AppColors.neutral700,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _question(ChecklistQuestion q, int number) {
    final list = q.multi ? widget.form.list(q.key) : null;
    return Padding(
      key: Key('q-${q.key}'),
      padding: const EdgeInsets.only(bottom: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 22,
                height: 22,
                alignment: Alignment.center,
                decoration: const BoxDecoration(color: AppColors.emerald600, shape: BoxShape.circle),
                child: Text('$number', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: AppColors.white)),
              ),
              const SizedBox(width: 8),
              Flexible(
                child: Text(
                  context.t(q.labelKey),
                  style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.neutral800),
                ),
              ),
              const SizedBox(width: 6),
              Text(
                context.t(q.multi ? 'tickAllYouSee' : 'pickOne'),
                style: const TextStyle(fontSize: 11, color: AppColors.neutral400),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: q.multi
                ? [
                    _chip('opt-${q.key}-none', context.t('optNoneSeen'), list != null && list.isEmpty,
                        () => _toggle(q.key, null), multi: true),
                    for (final o in q.options)
                      _chip('opt-${q.key}-${o.value}', context.t(o.labelKey), list?.contains(o.value) ?? false,
                          () => _toggle(q.key, o.value), multi: true),
                  ]
                : [
                    for (final o in q.options)
                      _chip('opt-${q.key}-${o.value}', context.t(o.labelKey), widget.form.single(q.key) == o.value,
                          () => _setSingle(q.key, o.value), multi: false),
                  ],
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final sections = checklistSectionsFor(widget.stage);
    final ctx = stageContext(widget.stage, widget.gestationDay, widget.daysAfterFarrowing);
    var number = 0;
    final numbered = <ChecklistQuestion, int>{
      for (final q in sections.expand((s) => s.questions)) q: ++number,
    };

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (ctx.nearFarrowing || ctx.earlyPostpartum)
          Container(
            key: const Key('stageNote'),
            margin: const EdgeInsets.only(bottom: 16),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(
              color: AppColors.blue50,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.blue200),
            ),
            child: Text(
              context.t(ctx.nearFarrowing ? 'nearFarrowingFormNote' : 'earlyPostpartumFormNote'),
              style: const TextStyle(fontSize: 12, color: AppColors.blue800),
            ),
          ),
        if (widget.stage == 'open')
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: Text(context.t('assessOpenNote'), style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
          ),
        for (final section in sections) ...[
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Text(
              context.t(section.titleKey).toUpperCase(),
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, letterSpacing: 0.4, color: AppColors.neutral500),
            ),
          ),
          for (final q in section.questions) _question(q, numbered[q]!),
        ],
      ],
    );
  }
}
