import 'package:flutter/material.dart';

import '../core/app_colors.dart';
import '../core/pregnancy_check.dart';
import '../core/date_utils.dart';
import '../i18n/t.dart';
import '../models/breeding.dart';
import '../shared/widgets/confirm_dialog.dart';
import '../shared/widgets/lucide_icons.dart';

// The Owner's pregnancy decision, asked first — the same on the Home card
// and on her Sow page, so the rules live in one place. Same as Web
// (PregnancyDecisionDialogs.tsx).

/// Confirm: always one short question — what happens next, and how sure
/// the checks are (none yet / only the 1st / they disagree / heat was seen).
Future<bool> askConfirmPregnant(
  BuildContext context,
  Breeding b,
  List<PregnancyCheck> thisAttempt,
  bool showingChecks,
) {
  final today = todayString();
  final status = statusOfChecks(b.breedingDate, thisAttempt, today);
  String short(String iso) =>
      context.fmtDateRead(iso).replaceFirst(RegExp(r',? \d{4}$'), '');
  // Heat was seen (the app says not pregnant): warn, in red.
  PregnancyCheck? heatSeen;
  if (status.phase == 'heat-seen') {
    for (final c in thisAttempt.reversed) {
      if (c.notPregnantSign) {
        heatSeen = c;
        break;
      }
    }
  }
  final note = !showingChecks
      ? null
      : thisAttempt.isEmpty
      ? context.tRead('confirmWithoutCheckBody', {'sow': b.sowNumber})
      : checksDisagree([
          for (final c in thisAttempt)
            (checkDate: c.checkDate, result: c.result, createdAt: c.createdAt),
        ])
      ? context.tRead('heatMeaningDisagree')
      : const {
          'waiting-second',
          'second-due',
          'second-missed',
        }.contains(status.phase)
      ? context.tRead('confirmAfterFirstNote', {
          'date': short(status.windows.second.from),
        })
      : null;
  return showConfirmDialog(
    context,
    icon: Lucide.circleCheck,
    iconColor: AppColors.emerald600,
    iconBackground: AppColors.emerald100,
    title: context.tRead('confirmDialogTitle', {'sow': b.sowNumber}),
    message: context.tRead('confirmDialogBody', {
      'date': context.fmtDateRead(b.expectedFarrowingDate),
    }),
    confirmLabel: context.tRead('confirmPregnant'),
    confirmColor: AppColors.emerald600,
    extra: note == null && heatSeen == null
        ? null
        : Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (heatSeen != null)
                Container(
                  key: const Key('confirmHeatSeen'),
                  margin: EdgeInsets.only(bottom: note == null ? 0 : 8),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 8,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.red50,
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: AppColors.red200),
                  ),
                  child: Text(
                    context.tRead('confirmHeatSeenWarning', {
                      'date': short(heatSeen.checkDate),
                      'name': heatSeen.checkedByName,
                    }),
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.red700,
                    ),
                  ),
                ),
              if (note != null)
                Container(
                  key: const Key('confirmNote'),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 8,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.amber50,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    note,
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.amber800,
                    ),
                  ),
                ),
            ],
          ),
  );
}

/// Not pregnant: asked first, with why (heat seen is picked when it was).
/// Null on cancel.
Future<String?> askNotPregnant(
  BuildContext context,
  Breeding b,
  bool heatSeen,
) async {
  final reason = ValueNotifier<String>(heatSeen ? 'heat-seen' : 'other');
  final ok = await showConfirmDialog(
    context,
    icon: Lucide.circleX,
    iconColor: AppColors.red600,
    iconBackground: AppColors.red100,
    title: context.tRead('notPregnantTitle', {'sow': b.sowNumber}),
    message: context.tRead('notPregnantBody'),
    confirmLabel: context.tRead('notPregnantButton'),
    confirmColor: AppColors.red600,
    extra: _NotPregnantReason(reason: reason),
  );
  final picked = reason.value;
  reason.dispose();
  return ok ? picked : null;
}

/// "Why?" in the Not pregnant question: heat seen / another reason.
class _NotPregnantReason extends StatelessWidget {
  const _NotPregnantReason({required this.reason});

  final ValueNotifier<String> reason;

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<String>(
      valueListenable: reason,
      builder: (context, value, _) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.t('notPregnantWhy'),
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: AppColors.neutral700,
            ),
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final (v, key) in const [
                ('heat-seen', 'notPregnantReasonHeat'),
                ('other', 'notPregnantReasonOther'),
              ])
                ChoiceChip(
                  key: Key('notPregnantReason-$v'),
                  label: Text(context.t(key)),
                  selected: value == v,
                  onSelected: (_) => reason.value = v,
                  selectedColor: AppColors.red50,
                  side: BorderSide(
                    color: value == v ? AppColors.red200 : AppColors.neutral200,
                  ),
                  labelStyle: TextStyle(
                    fontSize: 13,
                    color: value == v ? AppColors.red700 : AppColors.neutral700,
                  ),
                  showCheckmark: false,
                ),
            ],
          ),
        ],
      ),
    );
  }
}
