import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../models/sow.dart';

/// Active-herd card on Sow Management — Figma `SowProfile.tsx`
/// (`bg-white rounded-2xl p-4 shadow-sm border-neutral-100`).
class SowListCard extends StatelessWidget {
  const SowListCard({super.key, required this.sow, required this.onTap});

  final Sow sow;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final registered =
        sow.createdAt == null ? '—' : formatDate(sow.createdAt!.toIso8601String());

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
                        sow.tagId,
                        style: const TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w600,
                          color: AppColors.neutral900,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        sow.breed.isEmpty ? '—' : sow.breed,
                        style: const TextStyle(
                          fontSize: 14,
                          color: AppColors.neutral600,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                SowStatusPill(status: sow.status),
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
                    value: sow.weight.isEmpty ? '—' : '${sow.weight} kg',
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

/// Dimmed card in the "Archived Sows" section — Figma `SowProfile.tsx`.
class ArchivedSowCard extends StatelessWidget {
  const ArchivedSowCard({super.key, required this.sow, required this.onTap});

  final Sow sow;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final archivedAt = sow.archivedAt;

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
                          sow.tagId,
                          style: const TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.w600,
                            color: AppColors.neutral700,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          sow.breed.isEmpty ? '—' : sow.breed,
                          style: const TextStyle(
                            fontSize: 14,
                            color: AppColors.neutral500,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  _Chip(
                    text: context.t('archived'),
                    foreground: AppColors.neutral500,
                    background: AppColors.neutral100,
                  ),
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

/// Status badge — Figma `getStatusColor`: In Gestation → emerald, Open → blue,
/// anything else → neutral.
class SowStatusPill extends StatelessWidget {
  const SowStatusPill({super.key, required this.status});

  final String status;

  @override
  Widget build(BuildContext context) {
    Color fg;
    Color bg;
    String label;
    switch (status) {
      case Sow.statusInGestation:
        fg = AppColors.emerald700;
        bg = AppColors.emerald50;
        label = context.t('inGestation');
      case Sow.statusOpen:
        fg = AppColors.blue700;
        bg = AppColors.blue50;
        label = context.t('openStatus');
      default:
        fg = AppColors.neutral700;
        bg = AppColors.neutral50;
        label = status;
    }
    return _Chip(text: label, foreground: fg, background: bg);
  }
}

class _Chip extends StatelessWidget {
  const _Chip({
    required this.text,
    required this.foreground,
    required this.background,
  });

  final String text;
  final Color foreground;
  final Color background;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        text,
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w500,
          color: foreground,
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
