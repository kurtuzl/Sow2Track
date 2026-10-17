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

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        clipBehavior: Clip.antiAlias,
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
            Container(height: 4, color: AppColors.neutral500),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 16),
              child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: const BoxDecoration(color: AppColors.neutral100, shape: BoxShape.circle),
                  child: const Center(child: PigIcon(PigIconKind.boar, size: 24, color: AppColors.neutral700)),
                ),
                const SizedBox(width: 12),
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
                      IdTypeBadge(
                        type: boar.idType,
                        pen: boar.pen,
                        boar: true,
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
            const SizedBox(height: 14),
            // His work — one big number: how many sows he bred.
            Container(
              key: const Key('boarCardWork'),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.neutral50,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppColors.neutral200),
              ),
              child: totalSowsBred == 0
                  ? Text(
                      context.t('boarCardNotUsed'),
                      style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppColors.neutral600),
                    )
                  : Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            Expanded(
                              child: Text.rich(
                                TextSpan(
                                  children: [
                                    TextSpan(
                                      text: '$totalSowsBred ',
                                      style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w700),
                                    ),
                                    TextSpan(
                                      text: context.t(totalSowsBred == 1 ? 'boarCardSowBred' : 'boarCardSowsBred'),
                                      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
                                    ),
                                  ],
                                ),
                                style: const TextStyle(color: AppColors.neutral800),
                              ),
                            ),
                            Text(
                              context.t(totalAttempts == 1 ? 'boarCardTimesOne' : 'boarCardTimesMany',
                                  {'n': totalAttempts}),
                              style: const TextStyle(
                                  fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.neutral600),
                            ),
                          ],
                        ),
                        if (lastBred != null) ...[
                          const SizedBox(height: 2),
                          Text(
                            context.t('boarCardLastBred', {'date': context.fmtDate(lastBred)}),
                            style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
                          ),
                        ],
                      ],
                    ),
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
            // His facts at the foot — small icons; empty ones left out.
            if (history.isNotEmpty) ...[
              const SizedBox(height: 12),
              const Divider(height: 1, color: AppColors.neutral100),
              const SizedBox(height: 12),
              CardFacts(key: const Key('boarCardHistory'), facts: history),
            ],
          ],
              ),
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

