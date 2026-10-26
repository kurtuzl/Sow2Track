import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/primary_button.dart';
import 'archive_sow_dialog.dart' show archiveReasonKey;

/// Archiving a sow who is nursing: "What happened to her piglets?" — her
/// litter ends with it. Sold / culled: "Went with her" is picked first.
/// Returns 'with-her' / 'bottle' / 'sow' / 'farm' / 'died', or null when
/// cancelled. Same as Web's archive dialog.
Future<String?> showArchivePigletsSheet(
  BuildContext context, {
  required String reason,
  required int piglets,
  required int day,
}) {
  return showAppBottomSheet<String>(
    context,
    title: context.tRead('archivePigletsQuestion'),
    child: _ArchivePiglets(reason: reason, piglets: piglets, day: day),
  );
}

class _ArchivePiglets extends StatefulWidget {
  const _ArchivePiglets({
    required this.reason,
    required this.piglets,
    required this.day,
  });
  final String reason;
  final int piglets;
  final int day;
  @override
  State<_ArchivePiglets> createState() => _ArchivePigletsState();
}

class _ArchivePigletsState extends State<_ArchivePiglets> {
  late final bool _leaving =
      widget.reason == 'sold' || widget.reason == 'culled';
  late String? _choice = _leaving ? 'with-her' : null;

  @override
  Widget build(BuildContext context) {
    final options = [
      if (_leaving) ('with-her', 'litterTakenWithHer'),
      ('bottle', 'litterTakenBottle'),
      ('sow', 'litterTakenSow'),
      ('farm', 'litterTakenFarm'),
      ('died', 'litterEndDied'),
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          context.t('archiveNursingSub', {
            'n': widget.piglets,
            'day': widget.day,
          }),
          style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
        ),
        const SizedBox(height: 12),
        GridView.count(
          crossAxisCount: 2,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          mainAxisSpacing: 8,
          crossAxisSpacing: 8,
          childAspectRatio: 3.2,
          children: [
            for (final (value, key) in options)
              InkWell(
                key: Key('archivePiglets-$value'),
                onTap: () => setState(() => _choice = value),
                borderRadius: BorderRadius.circular(12),
                child: Container(
                  alignment: Alignment.center,
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  decoration: BoxDecoration(
                    color: _choice == value
                        ? AppColors.emerald50
                        : AppColors.white,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(
                      color: _choice == value
                          ? AppColors.emerald500
                          : AppColors.neutral200,
                    ),
                  ),
                  child: Text(
                    context.t(key),
                    textAlign: TextAlign.center,
                    maxLines: 2,
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w500,
                      color: _choice == value
                          ? AppColors.emerald800
                          : AppColors.neutral700,
                    ),
                  ),
                ),
              ),
          ],
        ),
        const SizedBox(height: 10),
        Text(
          context.t('archiveLitterEnds'),
          style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
        ),
        const SizedBox(height: 16),
        PrimaryButton(
          key: const Key('archivePigletsConfirm'),
          label: context.t('archiveAsReason', {
            'reason': context.t(archiveReasonKey(widget.reason)).toLowerCase(),
          }),
          onPressed: _choice == null
              ? null
              : () => Navigator.of(context).pop(_choice),
        ),
      ],
    );
  }
}
