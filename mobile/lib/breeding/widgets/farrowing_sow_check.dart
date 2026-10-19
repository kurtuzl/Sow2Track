import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/vaccination_timeline.dart' show vaxDaysBetween;
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/sow.dart';
import '../../shared/widgets/confirm_dialog.dart';
import '../../shared/widgets/form_notes.dart';
import '../../shared/widgets/lucide_icons.dart';

// "Farrowed": is this really her? Two sows due the same day can get their
// litters switched — so the form shows who you're recording, warns when
// another sow is due within 3 days, and asks once before saving. Same as
// Web's FarrowingResultModal. (Owner and caretaker.)

/// Other confirmed pregnancies due within 3 days of [date].
List<Breeding> sowsDueAround(List<Breeding> all, Breeding breeding, String date) => [
  for (final b in all)
    if (b.id != breeding.id &&
        !b.completed &&
        b.pregnancyStatus == Breeding.statusConfirmed &&
        b.expectedFarrowingDate.isNotEmpty &&
        vaxDaysBetween(b.expectedFarrowingDate, date).abs() <= 3)
      b,
];

/// "Check her ear tag: 105" / "…ear notches: 23-4" / "Check that it's Bella
/// — black spot on left ear" (+ her pen) — what to look at on the pig, the
/// farm's own way. Same as Web's idCheckOf.
String idCheckLine(String Function(String, [Map<String, Object>?]) t, Sow? sow) {
  final looks = sow?.looks.trim() ?? '';
  final line = switch (sow?.idType) {
    'ear_tag' => t('idCheckEarTag', {'id': sow!.tagId}),
    'ear_notch' => t('idCheckEarNotch', {'id': sow!.tagId}),
    'name' when looks.isNotEmpty => t('idCheckNameLooks', {'id': sow!.tagId, 'looks': looks}),
    'name' => t('idCheckName', {'id': sow!.tagId}),
    _ => t('idCheckUnknown'),
  };
  final pen = sow?.pen.trim() ?? '';
  return pen.isEmpty ? line : '$line · ${t('idCheckPen', {'pen': pen})}';
}

/// Who you're recording, big and clear.
class FarrowingSowCard extends StatelessWidget {
  const FarrowingSowCard({
    super.key,
    required this.breeding,
    required this.date,
    this.dueAround = const [],
    this.sow,
  });

  final Breeding breeding;
  final String date;
  final List<Breeding> dueAround;

  /// Her registration: ID way, looks, pen.
  final Sow? sow;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          key: const Key('farrowingSowCard'),
          padding: const EdgeInsets.fromLTRB(14, 10, 14, 10),
          decoration: BoxDecoration(
            color: AppColors.pink50,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppColors.pink100),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text.rich(
                TextSpan(
                  text: breeding.sowNumber,
                  style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AppColors.neutral900),
                  children: [
                    if ((sow?.pen.trim() ?? '').isNotEmpty)
                      TextSpan(
                        text: '  ${context.t('idCheckPen', {'pen': sow!.pen.trim()})}',
                        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500, color: AppColors.neutral500),
                      ),
                  ],
                ),
              ),
              if ((sow?.looks.trim() ?? '').isNotEmpty)
                Text(sow!.looks.trim(), style: const TextStyle(fontSize: 13, color: AppColors.neutral700)),
              const SizedBox(height: 2),
              Text(
                '${breeding.breed.isEmpty ? '' : '${breeding.breed} · '}'
                '${context.t('farrowSowLine', {
                  'bred': formatDate(breeding.breedingDate),
                  'day': vaxDaysBetween(breeding.breedingDate, date),
                  'due': formatDate(breeding.expectedFarrowingDate),
                })}',
                style: const TextStyle(fontSize: 13, color: AppColors.neutral600),
              ),
            ],
          ),
        ),
        if (dueAround.isNotEmpty) ...[
          const SizedBox(height: 8),
          FieldNote(
            key: const Key('farrowingAlsoDue'),
            tone: NoteTone.warn,
            text: context.t('farrowAlsoDue', {'list': dueAround.map((b) => b.sowNumber).join(', ')}),
          ),
        ],
      ],
    );
  }
}

/// One last look before saving a new farrowing.
Future<bool> confirmFarrowingSow(
  BuildContext context, {
  required Breeding breeding,
  required String date,
  required int total,
  required int alive,
  List<Breeding> dueAround = const [],
  Sow? sow,
}) => showConfirmDialog(
  context,
  icon: Lucide.piggyBank,
  iconColor: AppColors.emerald600,
  iconBackground: AppColors.emerald100,
  title: context.tRead('farrowConfirmTitle', {'sow': breeding.sowNumber}),
  message: context.tRead('farrowConfirmBody', {'date': formatDate(date), 'total': total, 'alive': alive}),
  confirmLabel: context.tRead('saveFarrowingResult'),
  confirmColor: AppColors.emerald600,
  extra: Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      // What to look at on the pig, the farm's own way.
      Container(
        key: const Key('farrowingIdCheck'),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
        decoration: BoxDecoration(color: AppColors.emerald50, borderRadius: BorderRadius.circular(8)),
        child: Text(
          idCheckLine(context.tRead, sow),
          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.emerald800),
        ),
      ),
      if (dueAround.isNotEmpty) ...[
        const SizedBox(height: 8),
        Container(
          key: const Key('farrowingConfirmAlsoDue'),
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
          decoration: BoxDecoration(color: AppColors.amber50, borderRadius: BorderRadius.circular(8)),
          child: Text(
            context.tRead('farrowAlsoDue', {'list': dueAround.map((b) => b.sowNumber).join(', ')}),
            style: const TextStyle(fontSize: 12, color: AppColors.amber800),
          ),
        ),
      ],
    ],
  ),
);
