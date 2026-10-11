import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/sow.dart';
import '../../models/vaccination_record.dart';
import '../../core/care_summary.dart';
import 'stage_care_card.dart';
import '../../state/sow_controller.dart';
import '../../core/date_utils.dart';
import '../../core/vaccination_timeline.dart';
import '../../shared/widgets/sow_stage_chip.dart';

/// Active-herd card on Sow Management — Figma `SowProfile.tsx`
/// (`bg-white rounded-2xl p-4 shadow-sm border-neutral-100`), filled out with
/// the reproductive summary that used to live only on Sow Details: total
/// farrowings, previous gestation length, last farrowing date, and (while
/// she's actively in gestation) a live day/progress readout — all derived
/// from real breeding records, never hardcoded.
class SowListCard extends StatelessWidget {
  const SowListCard({
    super.key,
    required this.sow,
    required this.breedings,
    required this.onTap,
    this.careRecords = const [],
  });

  final Sow sow;

  /// The farm's vaccination / medication / practice records — for her "Next"
  /// care line (In Gestation / After Farrowing).
  final List<VaccinationRecord> careRecords;

  /// Every breeding the owner has recorded — this card filters down to the
  /// ones for this sow itself (never another sow's).
  final List<Breeding> breedings;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final registered =
        sow.createdAt == null ? '—' : context.fmtDate(sow.createdAt!.toIso8601String());

    final sowBreedings = breedings.where((b) => b.sowId == sow.id).toList();
    Breeding? activeBreeding;
    for (final b in sowBreedings) {
      if (!b.completed) {
        activeBreeding = b;
        break;
      }
    }
    final completed = sowBreedings.where((b) => b.completed).toList();
    final totalFarrowings = completed.length;
    String? lastFarrowingDate;
    for (final b in completed) {
      final fd = b.farrowingDate;
      if (fd == null) continue;
      if (lastFarrowingDate == null || fd.compareTo(lastFarrowingDate) > 0) {
        lastFarrowingDate = fd;
      }
    }

    final showProgress = activeBreeding != null &&
        activeBreeding.pregnancyStatus == Breeding.statusConfirmed;
    // Nursing her litter: day of lactation and weaning date instead.
    final lactation = lactationOf(sowBreedings, todayString());
    // What's next in her current stage's care (none when Open).
    final stageCare = stageCareItems(
      [for (final r in careRecords) if (r.sowId == sow.id) r],
      sowBreedings,
      todayString(),
    );
    int day = 0;
    int progress = 0;
    if (showProgress) {
      final sowCtrl = context.read<SowController>();
      day = sowCtrl.gestationDay(activeBreeding);
      progress = sowCtrl.progressPercent(activeBreeding);
    }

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
                SowStageChip(
                  stage: sowStageOrSaved(
                    sowBreedings,
                    todayString(),
                    savedInGestation: sow.isInGestation,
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
                    value: sow.weight.isEmpty
                        ? context.t('notRecorded')
                        : '${sow.weight} kg',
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
                    icon: Icons.savings_rounded,
                    label: context.t('totalFarrowings'),
                    value: '$totalFarrowings',
                  ),
                ),
                Expanded(
                  child: _IconField(
                    icon: Icons.history_rounded,
                    label: context.t('previousGestation'),
                    value: sow.previousGestationDays != null
                        ? context.t(
                            'daysLeftShort',
                            {'n': sow.previousGestationDays!},
                          )
                        : context.t('noPreviousGestationRecord'),
                  ),
                ),
              ],
            ),
            if (nextCareItem(stageCare) != null) ...[
              const SizedBox(height: 12),
              const Divider(height: 1, color: AppColors.neutral100),
              const SizedBox(height: 12),
              SowCardNextCare(items: stageCare),
            ],
            if (lastFarrowingDate != null) ...[
              const SizedBox(height: 12),
              const Divider(height: 1, color: AppColors.neutral100),
              const SizedBox(height: 12),
              Row(
                children: [
                  const Icon(
                    Icons.event_available_rounded,
                    size: 16,
                    color: AppColors.neutral400,
                  ),
                  const SizedBox(width: 6),
                  Text(
                    context.t('lastFarrowingLabel'),
                    style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
                  ),
                  const Spacer(),
                  Text(
                    context.fmtDate(lastFarrowingDate),
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w500,
                      color: AppColors.neutral900,
                    ),
                  ),
                ],
              ),
            ],
            if (lactation != null) ...[
              const SizedBox(height: 12),
              const Divider(height: 1, color: AppColors.neutral100),
              const SizedBox(height: 12),
              Row(
                key: const Key('sowCardLactation'),
                children: [
                  Expanded(
                    child: Text(
                      context.t('dayXofY', {'day': lactation.day, 'total': lactation.total}),
                      style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
                    ),
                  ),
                  Text(
                    context.t('weaningOnLabel', {'date': context.fmtDate(lactation.weaningDate)}),
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: AppColors.pink700,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 6),
              ClipRRect(
                borderRadius: BorderRadius.circular(999),
                child: LinearProgressIndicator(
                  value: (lactation.day / lactation.total).clamp(0, 1).toDouble(),
                  minHeight: 6,
                  backgroundColor: AppColors.neutral200,
                  valueColor: const AlwaysStoppedAnimation<Color>(AppColors.pink700),
                ),
              ),
            ],
            if (showProgress) ...[
              const SizedBox(height: 12),
              const Divider(height: 1, color: AppColors.neutral100),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      context.t('dayXofY', {'day': day, 'total': activeBreeding.gestationDays}),
                      style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
                    ),
                  ),
                  Text(
                    '$progress%',
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: AppColors.emerald600,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 6),
              ClipRRect(
                borderRadius: BorderRadius.circular(999),
                child: LinearProgressIndicator(
                  value: (progress / 100).clamp(0, 1).toDouble(),
                  minHeight: 6,
                  backgroundColor: AppColors.neutral200,
                  valueColor: const AlwaysStoppedAnimation<Color>(AppColors.emerald600),
                ),
              ),
            ],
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

/// Small icon + label/value pair — the Sow card's own reproductive-summary
/// fields (registration date, weight, total farrowings, previous gestation).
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
