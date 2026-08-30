import 'package:flutter/material.dart';

import '../../core/app_colors.dart';

/// `text-lg font-semibold text-neutral-900` — the prototype's section titles.
class SectionHeader extends StatelessWidget {
  const SectionHeader(this.title, {super.key});

  final String title;

  @override
  Widget build(BuildContext context) {
    return Text(
      title,
      style: const TextStyle(
        fontSize: 18,
        fontWeight: FontWeight.w600,
        color: AppColors.neutral900,
      ),
    );
  }
}
