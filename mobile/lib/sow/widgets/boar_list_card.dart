import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../models/boar.dart';

/// Active-herd card on the Sow & Boar Management "Boars" tab — Figma
/// `SowProfile.tsx` (Boars tab). Mirrors [SowListCard].
class BoarListCard extends StatelessWidget {
  const BoarListCard({
    super.key,
    required this.boar,
    required this.attemptCount,
    required this.onTap,
  });

  final Boar boar;
  final int attemptCount;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final registered = boar.registrationDate == null
        ? '—'
        : formatDate(boar.registrationDate!);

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
                _AttemptChip(count: attemptCount),
              ],
            ),
            const SizedBox(height: 12),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: _Field(label: context.t('registrationDate'), value: registered),
                ),
                Expanded(
                  child: _Field(
                    label: context.t('weight'),
                    value: boar.weight.isEmpty ? '—' : '${boar.weight} kg',
                  ),
                ),
              ],
            ),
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
    required this.attemptCount,
    required this.onTap,
  });

  final Boar boar;
  final int attemptCount;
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
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  _AttemptChip(count: attemptCount, muted: true),
                ],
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

class _AttemptChip extends StatelessWidget {
  const _AttemptChip({required this.count, this.muted = false});

  final int count;
  final bool muted;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: muted ? AppColors.neutral100 : AppColors.blue50,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        context.t(count == 1 ? 'attemptCountOne' : 'attemptCountMany', {'n': count}),
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w500,
          color: muted ? AppColors.neutral500 : AppColors.blue700,
        ),
      ),
    );
  }
}

class _Field extends StatelessWidget {
  const _Field({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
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
    );
  }
}
