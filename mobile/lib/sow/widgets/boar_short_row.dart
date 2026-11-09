import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../models/boar.dart';
import '../../shared/widgets/pig_icons.dart';
import '../../shared/widgets/short_list.dart';
import '../../state/boar_controller.dart';

/// His short row on Sow & Boar (Short list on): BoarListCard's own colours,
/// name, breed · pen, and his card's status line. Tap: his card. Same as
/// Web's `BoarShortRow`.
class BoarShortRow extends StatelessWidget {
  const BoarShortRow({super.key, required this.boar, required this.onOpen});

  final Boar boar;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    // Same as BoarListCard: has he been used for breeding?
    final used = context
        .read<BoarController>()
        .breedingsForBoar(boar.id)
        .isNotEmpty;
    final pen = boar.pen.trim();
    return InkWell(
      key: Key('boarRow-${boar.id}'),
      onTap: onOpen,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AppColors.neutral200),
        ),
        child: Row(
          children: [
            Container(
              width: 36,
              height: 36,
              decoration: BoxDecoration(
                color: AppColors.neutral100,
                borderRadius: BorderRadius.circular(10),
              ),
              child: const Center(
                child: PigIcon(
                  PigIconKind.boar,
                  size: 22,
                  color: AppColors.neutral600,
                ),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    boar.boarNumber,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                      color: AppColors.neutral900,
                    ),
                  ),
                  Text(
                    '${boar.breed.isEmpty ? '—' : boar.breed}${pen.isEmpty ? '' : ' · ${context.t('penShort', {'pen': pen})}'}',
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.neutral500,
                    ),
                  ),
                  const SizedBox(height: 2),
                  // His card's status line (on a phone, under his name).
                  Row(
                    children: [
                      Container(
                        width: 7,
                        height: 7,
                        decoration: const BoxDecoration(
                          color: AppColors.emerald500,
                          shape: BoxShape.circle,
                        ),
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text.rich(
                          TextSpan(
                            children: [
                              TextSpan(
                                text: context.t('activeBoarBadge'),
                                style: const TextStyle(
                                  fontWeight: FontWeight.w600,
                                  color: AppColors.neutral800,
                                ),
                              ),
                              if (!used)
                                TextSpan(
                                  text: ' · ${context.t('boarCardNotUsed')}',
                                ),
                            ],
                          ),
                          key: const Key('boarRowStatus'),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.neutral600,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            const RowChevron(),
          ],
        ),
      ),
    );
  }
}
