import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/errors.dart';
import '../i18n/t.dart';
import '../models/farm.dart';
import '../shared/widgets/snack.dart';
import '../state/farm_controller.dart';
import 'farm_management_sheet.dart';
import '../shared/widgets/lucide_icons.dart';
import '../shared/widgets/farm_icon.dart';

/// Figma Make (mobile) `pages/FarmSelectionScreen.tsx`. Shown when an Owner has
/// 2+ active farms but no valid current selection. With server-side bootstrap
/// (`users/{uid}.farmId`) this is rare, but the flow is kept for parity.
class FarmSelectionScreen extends StatelessWidget {
  const FarmSelectionScreen({super.key});

  Future<void> _select(BuildContext context, Farm farm) async {
    try {
      await context.read<FarmController>().switchFarm(farm.id);
    } catch (error) {
      if (context.mounted) {
        showSnack(context, describeError(error), isError: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final farms = context.watch<FarmController>().activeFarms;

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [AppColors.emerald600, AppColors.emerald700],
              ),
            ),
            child: SafeArea(
              bottom: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(24, 24, 24, 32),
                child: Row(
                  children: [
                    Container(
                      width: 48,
                      height: 48,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: AppColors.white.withValues(alpha: 0.2),
                        borderRadius: BorderRadius.circular(16),
                      ),
                      child: const LucideIcon(farmGlyph,
                          size: 24, color: AppColors.white),
                    ),
                    const SizedBox(width: 12),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          context.t('selectFarmTitle'),
                          style: const TextStyle(
                            fontSize: 24,
                            fontWeight: FontWeight.w700,
                            color: AppColors.white,
                          ),
                        ),
                        Text(
                          context.t('chooseAFarmToManage'),
                          style: TextStyle(
                            fontSize: 14,
                            color: AppColors.white.withValues(alpha: 0.85),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.all(24),
              children: [
                Text(
                  context.t('yourFarmsLabel').toUpperCase(),
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: AppColors.neutral500,
                    letterSpacing: 0.5,
                  ),
                ),
                const SizedBox(height: 16),
                for (final farm in farms) ...[
                  _FarmRow(farm: farm, onTap: () => _select(context, farm)),
                  const SizedBox(height: 12),
                ],
                OutlinedButton.icon(
                  onPressed: () => openFarmManagementSheet(context),
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size.fromHeight(56),
                    foregroundColor: AppColors.emerald700,
                    side: const BorderSide(
                      color: AppColors.neutral300,
                      style: BorderStyle.solid,
                    ),
                  ),
                  icon: const LucideIcon(Lucide.plus, size: 16),
                  label: Text(context.t('addNewFarm')),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _FarmRow extends StatelessWidget {
  const _FarmRow({required this.farm, required this.onTap});

  final Farm farm;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AppColors.neutral200),
        ),
        child: Row(
          children: [
            Container(
              width: 48,
              height: 48,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: AppColors.emerald50,
                borderRadius: BorderRadius.circular(12),
              ),
              child: const LucideIcon(farmGlyph,
                  size: 24, color: AppColors.emerald600),
            ),
            const SizedBox(width: 16),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    farm.name,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontWeight: FontWeight.w600,
                      color: AppColors.neutral900,
                    ),
                  ),
                  Text(
                    farm.location.isEmpty
                        ? context.t('tapToOpen')
                        : farm.location,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppColors.neutral500,
                    ),
                  ),
                ],
              ),
            ),
            const LucideIcon(Lucide.chevronRight, color: AppColors.neutral400),
          ],
        ),
      ),
    );
  }
}
