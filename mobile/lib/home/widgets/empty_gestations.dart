import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Figma `Home.tsx` empty state for the confirmed-gestation list.
class EmptyGestations extends StatelessWidget {
  const EmptyGestations({super.key, required this.onCreate});

  final VoidCallback onCreate;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(vertical: 48, horizontal: 24),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Column(
        children: [
          const LucideIcon(Lucide.piggyBank,
              size: 64, color: AppColors.neutral300),
          const SizedBox(height: 16),
          Text(
            context.t('noActiveGestations'),
            style: const TextStyle(
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            context.t('recordBreedingToStart'),
            style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
          ),
          const SizedBox(height: 16),
          ElevatedButton.icon(
            style: ElevatedButton.styleFrom(
              minimumSize: Size.zero,
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              textStyle:
                  const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
            ),
            onPressed: onCreate,
            icon: const LucideIcon(Lucide.plus, size: 16),
            label: Text(context.t('createBreeding')),
          ),
        ],
      ),
    );
  }
}
