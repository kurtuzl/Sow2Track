import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../breeding/sheets/farrowing_record_sheet.dart';
import '../../core/app_colors.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../shared/widgets/card_icon_button.dart';
import '../../shared/widgets/confirm_dialog.dart';
import '../../shared/widgets/pill.dart';
import '../../shared/widgets/snack.dart';
import '../../state/breeding_controller.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Figma `Home.tsx` "Farrowed" section card.
class FarrowedCard extends StatelessWidget {
  const FarrowedCard({super.key, required this.breeding});

  final Breeding breeding;

  Future<void> _delete(BuildContext context) async {
    final ok = await showConfirmDialog(
      context,
      icon: Lucide.trash2,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: 'Delete this breeding record?',
      message: 'This breeding record and all its associated data will be '
          'permanently removed.',
      confirmLabel: 'Delete',
      confirmColor: AppColors.red600,
    );
    if (!ok || !context.mounted) return;
    try {
      await context.read<BreedingController>().deleteBreeding(breeding.id);
      if (context.mounted) showSnack(context, 'Breeding record deleted');
    } catch (error) {
      if (context.mounted) {
        showSnack(context, describeError(error), isError: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.pink100),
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
                      breeding.sowNumber,
                      style: const TextStyle(
                        fontWeight: FontWeight.w600,
                        color: AppColors.neutral900,
                      ),
                    ),
                    Text(
                      breeding.breed,
                      style: const TextStyle(
                        fontSize: 14,
                        color: AppColors.neutral600,
                      ),
                    ),
                  ],
                ),
              ),
              const Pill(
                text: 'Farrowed',
                foreground: AppColors.pink700,
                background: AppColors.pink50,
              ),
              CardIconButton(
                icon: Lucide.trash2,
                onPressed: () => _delete(context),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: _Cell(
                  'Farrowing Date',
                  breeding.farrowingDate == null
                      ? '—'
                      : context.fmtDate(breeding.farrowingDate),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: _Cell(
                  'Born Alive',
                  '${breeding.bornAlive ?? '—'}',
                  highlight: true,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: _Cell('Total Born', '${breeding.totalBorn ?? '—'}'),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: _Cell(
                  'Stillborn / Mumm.',
                  '${breeding.stillborn ?? 0} / ${breeding.mummified ?? 0}',
                ),
              ),
            ],
          ),
          if ((breeding.farrowingNotes ?? '').isNotEmpty) ...[
            const SizedBox(height: 12),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.amber50,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppColors.amber100),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Notes',
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w500,
                      color: AppColors.amber700,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    breeding.farrowingNotes!,
                    style: const TextStyle(
                      fontSize: 14,
                      color: AppColors.amber900,
                    ),
                  ),
                ],
              ),
            ),
          ],
          const SizedBox(height: 12),
          SizedBox(
            width: double.infinity,
            child: TextButton.icon(
              style: TextButton.styleFrom(
                backgroundColor: AppColors.pink50,
                foregroundColor: AppColors.pink700,
                padding: const EdgeInsets.symmetric(vertical: 10),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
                textStyle: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w500,
                ),
              ),
              onPressed: () => openFarrowingRecordSheet(context, breeding),
              icon: const LucideIcon(Lucide.eye, size: 16),
              label: Text(context.t('viewFarrowingRecord')),
            ),
          ),
        ],
      ),
    );
  }
}

class _Cell extends StatelessWidget {
  const _Cell(this.label, this.value, {this.highlight = false});

  final String label;
  final String value;
  final bool highlight;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: highlight ? AppColors.emerald50 : AppColors.neutral50,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: TextStyle(
              fontSize: 12,
              color: highlight ? AppColors.emerald600 : AppColors.neutral500,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            value,
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w700,
              color: highlight ? AppColors.emerald700 : AppColors.neutral900,
            ),
          ),
        ],
      ),
    );
  }
}
