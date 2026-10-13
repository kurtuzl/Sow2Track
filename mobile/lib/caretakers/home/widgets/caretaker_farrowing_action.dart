import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/app_colors.dart';
import '../../../i18n/t.dart';
import '../../../models/breeding.dart';
import '../../../state/my_caretaker_controller.dart';

/// The caretaker's Farrowed button — only when the Owner handed THIS
/// farrowing to them on the gestation card ("You record this farrowing").
/// Otherwise a quiet note: the Owner records it. The server checks the same.
class CaretakerFarrowingAction extends StatelessWidget {
  const CaretakerFarrowingAction({super.key, required this.breeding, required this.onFarrowed});

  final Breeding breeding;
  final VoidCallback onFarrowed;

  /// Whether [breeding]'s farrowing was handed to the signed-in caretaker.
  static bool isMine(BuildContext context, Breeding breeding) {
    final me = context.watch<MyCaretakerController?>()?.record?.id;
    return me != null && breeding.farrowingCaretakerId == me;
  }

  @override
  Widget build(BuildContext context) {
    if (!isMine(context, breeding)) {
      // Still shown, but locked: only the Owner can record it.
      return Column(
        key: const Key('farrowingOwnerRecords'),
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          TextButton.icon(
            key: const Key('caretakerFarrowedLocked'),
            onPressed: null,
            icon: const Icon(Icons.lock_outline_rounded, size: 16),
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
          Text(context.t('farrowingOnlyOwner'),
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
        ],
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          key: const Key('farrowingYouRecord'),
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
          decoration: BoxDecoration(color: AppColors.emerald50, borderRadius: BorderRadius.circular(999)),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.child_friendly_outlined, size: 14, color: AppColors.emerald800),
              const SizedBox(width: 5),
              // Wraps on a narrow phone instead of running off the edge.
              Flexible(
                child: Text(context.t('farrowingYouRecord'),
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.emerald800)),
              ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        SizedBox(
          width: double.infinity,
          child: TextButton(
            key: const Key('caretakerFarrowed'),
            style: TextButton.styleFrom(
              backgroundColor: AppColors.blue50,
              foregroundColor: AppColors.blue700,
              padding: const EdgeInsets.symmetric(vertical: 10),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
              textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
            ),
            onPressed: onFarrowed,
            child: Text(context.t('farrowed')),
          ),
        ),
      ],
    );
  }
}
