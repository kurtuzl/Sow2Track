import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import 'pig_icons.dart';

/// "🐖 View all sows" — leaves a one-sow view (Vaccination & Care, Health, a
/// heat check from Tasks). One look everywhere: a green outlined button —
/// easy to see, without competing with the page's main green button. Same
/// as Web's `ViewAllSowsButton`.
class ViewAllSowsButton extends StatelessWidget {
  const ViewAllSowsButton({super.key, required this.onPressed});

  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    return OutlinedButton.icon(
      onPressed: onPressed,
      icon: const PigIcon(PigIconKind.sow, size: 16),
      label: Text(context.t('careViewAllSows')),
      style: OutlinedButton.styleFrom(
        foregroundColor: AppColors.emerald700,
        backgroundColor: AppColors.white,
        side: const BorderSide(color: AppColors.emerald300),
        minimumSize: const Size(0, 36),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
      ),
    );
  }
}
