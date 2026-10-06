import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../models/boar.dart';
import '../../state/boar_controller.dart';

/// Active-herd card on the Sow & Boar Management "Boars" tab — Figma
/// `SowProfile.tsx` (Boars tab), redesigned to match [SowListCard]: an
/// Active badge, an icon-labeled info grid, and a breeding summary (Total
/// Breeding Attempts, Total Sows Bred) derived from real breeding records —
/// never hardcoded. Only used for non-archived boars (archived ones get
/// [ArchivedBoarCard] instead), so "Active" is always true here.
class BoarListCard extends StatelessWidget {
  const BoarListCard({
    super.key,
    required this.boar,
    required this.onTap,
  });

  final Boar boar;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final registered = boar.registrationDate == null
        ? '—'
        : formatDate(boar.registrationDate!);

    final boarCtrl = context.read<BoarController>();
    final totalAttempts = boarCtrl.attemptCountFor(boar.id);
    final totalSowsBred = boarCtrl
        .breedingsForBoar(boar.id)
        .map((b) => b.sowId)
        .toSet()
        .length;

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AppColors.neutral100),
          boxShadow: const [
            BoxShadow(
              color: Color(0x0A000000),
              blurRadius: 3,
              offset: Offset(0, 1),
            ),
          ],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        boar.boarNumber,
                        style: const TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w600,
                          color: AppColors.neutral900,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        boar.breed.isEmpty ? '—' : boar.breed,
                        style: const TextStyle(
                          fontSize: 14,
                          color: AppColors.neutral600,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                  decoration: BoxDecoration(
                    color: AppColors.emerald50,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    context.t('activeBoarBadge'),
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w500,
                      color: AppColors.emerald700,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            const Divider(height: 1, color: AppColors.neutral100),
            const SizedBox(height: 12),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: _IconField(
                    icon: Icons.calendar_today_rounded,
                    label: context.t('registrationDate'),
                    value: registered,
                  ),
                ),
                Expanded(
                  child: _IconField(
                    icon: Icons.scale_rounded,
                    label: context.t('weight'),
                    value: boar.weight.isEmpty
                        ? context.t('notRecorded')
                        : '${boar.weight} kg',
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: _IconField(
                    icon: Icons.repeat_rounded,
                    label: context.t('totalBreedingAttempts'),
                    value: '$totalAttempts',
                  ),
                ),
                Expanded(
                  child: _IconField(
                    icon: Icons.savings_rounded,
                    label: context.t('totalSowsBred'),
                    value: '$totalSowsBred',
                  ),
                ),
              ],
            ),
            if (boar.notes.isNotEmpty) ...[
              const SizedBox(height: 12),
              const Divider(height: 1, color: AppColors.neutral100),
              const SizedBox(height: 12),
              Text(
                boar.notes,
                style: const TextStyle(fontSize: 13, color: AppColors.neutral700),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// Dimmed card in the "Archived Boars" section — Figma `SowProfile.tsx`.
class ArchivedBoarCard extends StatelessWidget {
  const ArchivedBoarCard({
    super.key,
    required this.boar,
    required this.onTap,
  });

  final Boar boar;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final archivedAt = boar.archivedAt;

    return Opacity(
      opacity: 0.6,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: AppColors.white,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: AppColors.neutral100),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                boar.boarNumber,
                style: const TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w600,
                  color: AppColors.neutral700,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                boar.breed.isEmpty ? '—' : boar.breed,
                style: const TextStyle(
                  fontSize: 14,
                  color: AppColors.neutral500,
                ),
              ),
              if (archivedAt != null) ...[
                const SizedBox(height: 8),
                Text(
                  context.t('archivedOn', {'date': formatDate(archivedAt.toIso8601String())}),
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.neutral400,
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// Small icon + label/value pair — the Boar card's own info-grid fields
/// (registration date, weight, total breeding attempts, total sows bred).
class _IconField extends StatelessWidget {
  const _IconField({required this.icon, required this.label, required this.value});

  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 16, color: AppColors.neutral400),
        const SizedBox(width: 6),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
              ),
              const SizedBox(height: 2),
              Text(
                value,
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w500,
                  color: AppColors.neutral900,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
