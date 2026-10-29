import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import 'lucide_icons.dart';

/// The box's one button: 'give' = green, something to do (Give to caretaker
/// / Plan check); 'change' = calm grey, it's already set and this edits it.
class WhoBoxButton {
  const WhoBoxButton({
    required this.label,
    required this.onPressed,
    required this.buttonKey,
    this.give = false,
    this.outline = false,
  });

  final String label;
  final VoidCallback? onPressed;
  final Key buttonKey;
  final bool give;

  /// With [give]: a green outline instead of solid green — something to do,
  /// but not the card's main action (the Health card's "Plan check").
  final bool outline;
}

/// Who does it — the same box everywhere (heat check, next health check,
/// farrowing): white when it's yours, soft green with a person icon when
/// it's given to a caretaker. Same as Web's `WhoBox`.
class WhoBox extends StatelessWidget {
  const WhoBox({
    super.key,
    required this.title,
    required this.value,
    required this.valueKey,
    required this.given,
    this.titleIcon,
    this.late = false,
    this.muted = false,
    this.note,
    this.noteKey,
    this.button,
    this.compact = false,
  });

  /// One line, no box: "Farrows her: You" and the button as a small link.
  final bool compact;

  /// "Who will check her for heat?", "Next check", "Farrows her".
  final String title;
  final LucideGlyph? titleIcon;

  /// "You · by Nov 1", "Oct 19 · Kurtaker", "Not planned yet".
  final String value;
  final Key valueKey;

  /// Given to a caretaker: soft green, a person icon, the name in green.
  final bool given;

  /// Late: the value in red.
  final bool late;

  /// Nothing set yet ("Not planned yet"): the value in grey.
  final bool muted;

  /// One small line under it ("It's on Kurtaker's task list").
  final String? note;
  final Key? noteKey;
  final WhoBoxButton? button;

  @override
  Widget build(BuildContext context) {
    final titleColor = given ? AppColors.emerald800 : AppColors.neutral600;
    final b = button;
    if (compact) {
      return Row(
        children: [
          Expanded(
            child: Text.rich(
              TextSpan(children: [
                TextSpan(text: '$title: '),
                TextSpan(
                  text: value,
                  style: TextStyle(
                    fontWeight: muted ? FontWeight.w400 : FontWeight.w600,
                    color: muted
                        ? AppColors.neutral500
                        : late
                        ? AppColors.red700
                        : given
                        ? AppColors.emerald700
                        : AppColors.neutral900,
                  ),
                ),
              ]),
              key: valueKey,
              style: const TextStyle(fontSize: 12.5, color: AppColors.neutral600),
            ),
          ),
          if (b != null)
            TextButton(
              key: b.buttonKey,
              onPressed: b.onPressed,
              style: TextButton.styleFrom(
                foregroundColor: b.give ? AppColors.emerald700 : AppColors.neutral500,
                textStyle: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
                padding: const EdgeInsets.symmetric(horizontal: 4),
                minimumSize: const Size(0, 32),
                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              ),
              child: Text(b.label),
            ),
        ],
      );
    }
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: given ? AppColors.emerald50 : AppColors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: given ? AppColors.emerald300 : AppColors.neutral200,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              if (titleIcon != null) ...[
                LucideIcon(titleIcon!, size: 14, color: titleColor),
                const SizedBox(width: 6),
              ],
              Expanded(
                child: Text(
                  title,
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: titleColor,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Row(
            children: [
              if (given) ...[
                const LucideIcon(
                  Lucide.user,
                  size: 18,
                  color: AppColors.emerald700,
                ),
                const SizedBox(width: 6),
              ],
              Expanded(
                child: Text(
                  value,
                  key: valueKey,
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: muted ? FontWeight.w400 : FontWeight.w600,
                    color: muted
                        ? AppColors.neutral500
                        : late
                        ? AppColors.red700
                        : given
                        ? AppColors.emerald800
                        : AppColors.neutral900,
                  ),
                ),
              ),
              if (b != null) ...[
                const SizedBox(width: 8),
                if (b.give && b.outline)
                  OutlinedButton.icon(
                    key: b.buttonKey,
                    onPressed: b.onPressed,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.emerald700,
                      side: const BorderSide(color: AppColors.emerald600, width: 1.5),
                      minimumSize: const Size(0, 36),
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                      textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                    ),
                    icon: const LucideIcon(Lucide.userPlus, size: 16),
                    label: Text(b.label),
                  )
                else if (b.give)
                  FilledButton.icon(
                    key: b.buttonKey,
                    onPressed: b.onPressed,
                    style: FilledButton.styleFrom(
                      backgroundColor: AppColors.emerald600,
                      foregroundColor: AppColors.white,
                      minimumSize: const Size(0, 36),
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                      textStyle: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    icon: const LucideIcon(Lucide.userPlus, size: 16),
                    label: Text(b.label),
                  )
                else
                  // Calm grey: not something you need to do.
                  OutlinedButton.icon(
                    key: b.buttonKey,
                    onPressed: b.onPressed,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.neutral700,
                      backgroundColor: AppColors.white,
                      side: const BorderSide(color: AppColors.neutral300),
                      minimumSize: const Size(0, 36),
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                      textStyle: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    icon: const LucideIcon(Lucide.pencil, size: 16),
                    label: Text(b.label),
                  ),
              ],
            ],
          ),
          if (note != null)
            Padding(
              padding: const EdgeInsets.only(top: 2),
              child: Text(
                note!,
                key: noteKey,
                style: TextStyle(
                  fontSize: 11,
                  color: given ? AppColors.emerald700 : AppColors.neutral500,
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// Who has a job, for a screen that draws it its own way (her Sow page's
/// Now card): the name, whether it was given to a caretaker, and the button
/// (null: nothing to give). Same as Web's WhoView.
typedef WhoBuilder = Widget Function(BuildContext context, String name, bool given, WhoBoxButton? button);
