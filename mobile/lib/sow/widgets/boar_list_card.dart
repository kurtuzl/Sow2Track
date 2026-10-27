import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../models/boar.dart';
import '../../shared/widgets/card_facts.dart';
import '../../shared/widgets/pig_icons.dart';
import '../../state/boar_controller.dart';
import '../../shared/widgets/lucide_icons.dart';
import 'identification_fields.dart';
import 'sow_list_card.dart' show RecordStats;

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
    final boarCtrl = context.read<BoarController>();
    final totalAttempts = boarCtrl.attemptCountFor(boar.id);
    final boarBreedings = boarCtrl.breedingsForBoar(boar.id);
    final totalSowsBred = boarBreedings.map((b) => b.sowId).toSet().length;
    // His most recent breeding (an attempt with him, else the breeding itself).
    String? lastBred;
    for (final b in boarBreedings) {
      final dates = [for (final a in b.breedingAttempts) if (a.boarId == boar.id) a.date];
      if (dates.isEmpty && b.boarId == boar.id) dates.add(b.breedingDate);
      for (final d in dates) {
        if (lastBred == null || d.compareTo(lastBred) > 0) lastBred = d;
      }
    }
    final history = [
      if (boar.weight.isNotEmpty) (Lucide.scale, '${boar.weight} kg'),
      if (boar.registrationDate != null)
        (Lucide.calendarCheck, context.t('sowCardRegistered', {'date': context.fmtDate(boar.registrationDate!)})),
    ];

    String short(String d) => context.fmtDate(d).replaceFirst(RegExp(r',? \d{4}$'), '');
    // A plain record card — same look as the sows'. Same as Web.
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: AppColors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AppColors.neutral200),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(color: AppColors.neutral100, borderRadius: BorderRadius.circular(10)),
                  child: const Center(child: PigIcon(PigIconKind.boar, size: 24, color: AppColors.neutral600)),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        boar.boarNumber,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.neutral900),
                      ),
                      Text(
                        boar.breed.isEmpty ? '—' : boar.breed,
                        style: const TextStyle(fontSize: 12.5, color: AppColors.neutral500),
                      ),
                      IdTypeBadge(type: boar.idType, pen: boar.pen, boar: true),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            // His record.
            RecordStats(
              key: const Key('boarCardWork'),
              stats: [
                ('$totalSowsBred', context.t('sbSowsBred')),
                ('$totalAttempts', context.t('sbTimesUsed')),
                (lastBred == null ? '—' : short(lastBred), context.t('sbLastBred')),
              ],
            ),
            if (boar.notes.isNotEmpty) ...[
              const SizedBox(height: 8),
              Text(
                boar.notes,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
              ),
            ],
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 10),
              child: Divider(height: 1, color: AppColors.neutral100),
            ),
            Row(
              children: [
                Container(
                  width: 8,
                  height: 8,
                  decoration: const BoxDecoration(color: AppColors.emerald500, shape: BoxShape.circle),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    totalSowsBred == 0
                        ? '${context.t('activeBoarBadge')} · ${context.t('boarCardNotUsed')}'
                        : context.t('activeBoarBadge'),
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.neutral800),
                  ),
                ),
              ],
            ),
            // His facts at the foot — small icons; empty ones left out.
            if (history.isNotEmpty) CardFacts(key: const Key('boarCardHistory'), facts: history),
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
                  context.t('archivedOn', {'date': context.fmtDate(archivedAt.toIso8601String())}),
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

