import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/motion.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Right after "Mark as lost": 'rebreed' (her Rebreed sheet), 'cull' (sell or
/// cull her — Archive), or null for "Not yet" / closed (she waits in Needs
/// Rebreeding). [inHeat]: lost because she came back into heat — she can be
/// bred today. Same as Web's RebreedAskDialog.
Future<String?> showRebreedAskDialog(
  BuildContext context, {
  required String sowTag,
  required bool inHeat,
}) {
  return showDialog<String>(
    context: context,
    animationStyle: dialogAnimation,
    builder: (context) => Dialog(
      key: const Key('rebreedAsk'),
      backgroundColor: AppColors.white,
      insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(24, 24, 24, 20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: Container(
                width: 44,
                height: 44,
                alignment: Alignment.center,
                decoration: const BoxDecoration(
                  color: AppColors.emerald100,
                  shape: BoxShape.circle,
                ),
                child: const LucideIcon(
                  Lucide.refreshCw,
                  size: 20,
                  color: AppColors.emerald600,
                ),
              ),
            ),
            const SizedBox(height: 12),
            Text(
              context.t('askRebreedTitle', {'sow': sowTag}),
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w600,
                color: AppColors.neutral900,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              context.t(inHeat ? 'askRebreedBodyHeat' : 'askRebreedBody'),
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 14,
                height: 1.4,
                color: AppColors.neutral500,
              ),
            ),
            const SizedBox(height: 20),
            ElevatedButton(
              key: const Key('rebreedAskRebreed'),
              onPressed: () => Navigator.pop(context, 'rebreed'),
              child: Text(context.t('askRebreedYes')),
            ),
            const SizedBox(height: 8),
            OutlinedButton(
              key: const Key('rebreedAskNotYet'),
              onPressed: () => Navigator.pop(context),
              child: Text(context.t('askRebreedNotYet')),
            ),
            const SizedBox(height: 8),
            OutlinedButton(
              key: const Key('rebreedAskCull'),
              style: OutlinedButton.styleFrom(
                foregroundColor: AppColors.red700,
                side: const BorderSide(color: AppColors.red200),
              ),
              onPressed: () => Navigator.pop(context, 'cull'),
              child: Text(context.t('askRebreedCull')),
            ),
          ],
        ),
      ),
    ),
  );
}
