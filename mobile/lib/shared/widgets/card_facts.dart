import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import 'lucide_icons.dart';

/// The small grey facts at the foot of a sow / boar card — each with its
/// own little icon, side by side (they wrap on narrow phones). Empty facts
/// are left out by the caller. Same as Web's CardFacts.
class CardFacts extends StatelessWidget {
  const CardFacts({super.key, required this.facts});

  final List<(LucideGlyph, String)> facts;

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 16,
      runSpacing: 4,
      children: [
        for (final (icon, text) in facts)
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              LucideIcon(icon, size: 14, color: AppColors.neutral400),
              const SizedBox(width: 6),
              Flexible(
                child: Text(
                  text,
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.neutral500,
                  ),
                ),
              ),
            ],
          ),
      ],
    );
  }
}
