import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/app_colors.dart';
import '../../../home/widgets/pen_cleaning_line.dart' show penDoerName;
import '../../../i18n/t.dart';
import '../../../models/breeding.dart';
import '../../../state/my_caretaker_controller.dart';
import '../../../shared/widgets/lucide_icons.dart';

/// The caretaker's Farrowed button — only when the Owner gave THIS farrowing
/// to them (that's why it's given: they handle it). Otherwise a quiet note
/// saying whose it is. The server checks the same.
class CaretakerFarrowingAction extends StatelessWidget {
  const CaretakerFarrowingAction({super.key, required this.breeding, required this.onFarrowed});

  final Breeding breeding;
  final VoidCallback onFarrowed;

  /// Whether [breeding]'s farrowing was handed to the signed-in caretaker.
  static bool isMine(BuildContext context, Breeding breeding) {
    final me = context.watch<MyCaretakerController?>()?.record?.id;
    return me != null && breeding.farrowingCaretakerId == me;
  }

  /// Whether the signed-in caretaker may record [breeding]'s farrowing.
  static bool canRecord(BuildContext context, Breeding breeding) => isMine(context, breeding);

  @override
  Widget build(BuildContext context) {
    if (!canRecord(context, breeding)) {
      // Still shown, but locked: only the Owner can record it.
      return Column(
        key: const Key('farrowingOwnerRecords'),
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          TextButton.icon(
            key: const Key('caretakerFarrowedLocked'),
            onPressed: null,
            icon: const LucideIcon(Lucide.lock, size: 16),
            label: Text(context.t('farrowed')),
            style: TextButton.styleFrom(
              disabledBackgroundColor: AppColors.neutral100,
              disabledForegroundColor: AppColors.neutral400,
              padding: const EdgeInsets.symmetric(vertical: 10),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
              textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
            ),
          ),
          const SizedBox(height: 6),
          Text(
              context.t(
                breeding.farrowingCaretakerId != null ? 'farrowingOtherCaretaker' : 'farrowingOnlyOwner',
                {'name': penDoerName(context, breeding)},
              ),
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
        ],
      );
    }
    // "Farrows her: You" is on the card's row just above.
    return SizedBox(
      width: double.infinity,
      child: TextButton(
        key: const Key('caretakerFarrowed'),
        // Solid green: her main action, like the Owner's Farrowed.
        style: TextButton.styleFrom(
          backgroundColor: AppColors.emerald600,
          foregroundColor: AppColors.white,
          padding: const EdgeInsets.symmetric(vertical: 12),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
        ),
        onPressed: onFarrowed,
        child: Text(context.t('farrowed')),
      ),
    );
  }
}
