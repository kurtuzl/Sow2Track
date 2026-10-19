import 'package:flutter/material.dart';

import '../core/app_colors.dart';
import '../core/pregnancy_check.dart';
import '../shared/widgets/lucide_icons.dart';

/// "What this means" — her heat checks in plain words (the sheet's preview,
/// and the card's result so far). The app only suggests; the Owner decides.
/// Same as Web's `HeatMeaningBox`.
class HeatMeaningBox extends StatelessWidget {
  const HeatMeaningBox({
    super.key,
    required this.meaning,
    required this.title,
    required this.text,
  });

  final CheckMeaning meaning;
  final String title;
  final String text;

  @override
  Widget build(BuildContext context) {
    final (bg, border, fg) = switch (meaning.tone) {
      'bad' => (AppColors.red50, AppColors.red200, AppColors.red700),
      'warn' => (AppColors.amber50, AppColors.amber200, AppColors.amber800),
      _ => (AppColors.emerald50, AppColors.emerald200, AppColors.emerald800),
    };
    final icon = switch (meaning.tone) {
      'bad' => Lucide.circleX,
      'warn' => Lucide.triangleAlert,
      _ => Lucide.circleCheck,
    };
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title.toUpperCase(),
            style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 0.4, color: fg),
          ),
          const SizedBox(height: 4),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.only(top: 1),
                child: LucideIcon(icon, size: 16, color: fg),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(text, style: TextStyle(fontSize: 13, height: 1.4, color: fg)),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
