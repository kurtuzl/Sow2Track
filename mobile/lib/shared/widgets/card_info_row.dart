import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import 'lucide_icons.dart';

/// Inside it, the card's rows are one line each ("Pen cleaning · Cleaned
/// Oct 23") — the In Gestation card. Elsewhere they keep the label on top.
class CompactCardRows extends InheritedWidget {
  const CompactCardRows({super.key, required super.child});

  static bool of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<CompactCardRows>() != null;

  @override
  bool updateShouldNotify(CompactCardRows oldWidget) => false;
}

/// One short row on a card's list — an icon, a small grey label over the
/// value, and at most one small button. A thin line above it separates it
/// from the row (or the big box) before. Same as Web's gestation card rows.
class CardInfoRow extends StatelessWidget {
  const CardInfoRow({
    super.key,
    required this.icon,
    required this.iconColor,
    required this.label,
    required this.value,
    this.valueKey,
    this.valueColor = AppColors.neutral900,
    this.valueWeight = FontWeight.w600,
    this.trailing,
    this.compactLabel = true,
  });

  /// One line ([CompactCardRows]): show "Label · " before the value. Off
  /// where the value already says it ("Clean her pen Nov 30 · in 34 days").
  final bool compactLabel;

  final LucideGlyph icon;
  final Color iconColor;
  final String label;
  final String value;
  final Key? valueKey;
  final Color valueColor;
  final FontWeight valueWeight;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    if (CompactCardRows.of(context)) {
      return Container(
        width: double.infinity,
        padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 5),
        decoration: const BoxDecoration(
          border: Border(top: BorderSide(color: AppColors.neutral100)),
        ),
        child: Row(
          children: [
            LucideIcon(icon, size: 16, color: iconColor),
            const SizedBox(width: 8),
            Expanded(
              child: Text.rich(
                TextSpan(
                  children: [
                    if (compactLabel && label.isNotEmpty)
                      TextSpan(
                        text: '$label · ',
                        style: const TextStyle(color: AppColors.neutral500, fontWeight: FontWeight.w400),
                      ),
                    TextSpan(
                      text: value,
                      style: TextStyle(fontWeight: valueWeight, color: valueColor),
                    ),
                  ],
                ),
                key: valueKey,
                style: const TextStyle(fontSize: 12.5),
              ),
            ),
            if (trailing != null) ...[const SizedBox(width: 8), trailing!],
          ],
        ),
      );
    }
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 8),
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: AppColors.neutral100)),
      ),
      child: Row(
        children: [
          LucideIcon(icon, size: 18, color: iconColor),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (label.isNotEmpty)
                  Text(
                    label,
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.neutral500,
                    ),
                  ),
                Text(
                  value,
                  key: valueKey,
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: valueWeight,
                    color: valueColor,
                  ),
                ),
              ],
            ),
          ),
          if (trailing != null) ...[const SizedBox(width: 8), trailing!],
        ],
      ),
    );
  }
}

enum CardRowButtonTone { green, grey, filled, muted }

/// The one small button on a [CardInfoRow]: green outline (give), grey
/// outline (take back / undo), solid green (do it now), or light grey
/// (not yet — a tap only says from when).
class CardRowButton extends StatelessWidget {
  const CardRowButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.tone = CardRowButtonTone.green,
  });

  final String label;
  final VoidCallback? onPressed;
  final CardRowButtonTone tone;

  @override
  Widget build(BuildContext context) {
    const text = TextStyle(fontSize: 12, fontWeight: FontWeight.w600);
    // Content width — the app's buttons are full-width by default, which
    // is infinite inside a row.
    const size = Size(0, 32);
    const padding = EdgeInsets.symmetric(horizontal: 10);
    if (tone == CardRowButtonTone.filled) {
      return FilledButton(
        onPressed: onPressed,
        style: FilledButton.styleFrom(
          backgroundColor: AppColors.emerald600,
          foregroundColor: AppColors.white,
          minimumSize: size,
          padding: padding,
          textStyle: text,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
        ),
        child: Text(label),
      );
    }
    final green = tone == CardRowButtonTone.green;
    final muted = tone == CardRowButtonTone.muted;
    return OutlinedButton(
      onPressed: onPressed,
      style: OutlinedButton.styleFrom(
        foregroundColor: green
            ? AppColors.emerald700
            : muted
            ? AppColors.neutral400
            : AppColors.neutral600,
        backgroundColor: AppColors.white,
        side: BorderSide(
          color: green ? AppColors.emerald200 : AppColors.neutral200,
        ),
        minimumSize: size,
        padding: padding,
        textStyle: text,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      ),
      child: Text(label),
    );
  }
}
