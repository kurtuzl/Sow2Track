import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import 'lucide_icons.dart';

/// Compact icon button used inside cards (the prototype's `p-2 rounded-full`
/// `text-neutral-400` edit / delete controls).
class CardIconButton extends StatelessWidget {
  const CardIconButton({
    super.key,
    required this.icon,
    required this.onPressed,
    this.color = AppColors.neutral400,
    this.tooltip,
  });

  final LucideGlyph icon;
  final VoidCallback? onPressed;
  final Color color;
  final String? tooltip;

  @override
  Widget build(BuildContext context) {
    return IconButton(
      onPressed: onPressed,
      icon: LucideIcon(icon, size: 18, color: color),
      tooltip: tooltip,
      visualDensity: VisualDensity.compact,
      padding: const EdgeInsets.all(4),
      constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
    );
  }
}
