import 'package:flutter/material.dart';
import '../../core/motion.dart';

import '../../core/app_colors.dart';
import 'lucide_icons.dart';

/// The prototype's centred confirmation dialog: `rounded-2xl`, an icon circle,
/// title + message, then Cancel / destructive-action buttons. Returns `true`
/// when the action button is tapped.
Future<bool> showConfirmDialog(
  BuildContext context, {
  required LucideGlyph icon,
  required Color iconColor,
  required Color iconBackground,
  required String title,
  required String message,
  required String confirmLabel,
  required Color confirmColor,
  Widget? extra,
}) async {
  final result = await showDialog<bool>(
    context: context,
    animationStyle: dialogAnimation,
    barrierColor: Colors.black.withValues(alpha: 0.6),
    builder: (dialogContext) => Dialog(
      backgroundColor: AppColors.white,
      insetPadding: const EdgeInsets.symmetric(horizontal: 24),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 40,
                  height: 40,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: iconBackground,
                    shape: BoxShape.circle,
                  ),
                  child: LucideIcon(icon, size: 20, color: iconColor),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w600,
                          color: AppColors.neutral900,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        message,
                        style: const TextStyle(
                          fontSize: 14,
                          height: 1.4,
                          color: AppColors.neutral500,
                        ),
                      ),
                      if (extra != null) ...[
                        const SizedBox(height: 12),
                        extra,
                      ],
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 20),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => Navigator.pop(dialogContext, false),
                    child: const Text('Cancel'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: ElevatedButton(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: confirmColor,
                    ),
                    onPressed: () => Navigator.pop(dialogContext, true),
                    child: Text(confirmLabel),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    ),
  );
  return result ?? false;
}
