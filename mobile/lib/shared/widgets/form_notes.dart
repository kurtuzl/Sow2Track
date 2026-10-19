import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import 'lucide_icons.dart';

// Early warnings: shown on the form as soon as something is picked or typed,
// so a button never fails with a surprise. Red = not allowed (the button
// waits), amber = unusual (it still asks once), grey = good to know, soft
// blue with an ⓘ = helpful guidance. Same as Web's FormNotes.

enum NoteTone { error, warn, info, tip }

class FieldNote extends StatelessWidget {
  const FieldNote({super.key, required this.tone, required this.text, this.child});

  final NoteTone tone;
  final String text;

  /// Shown under the text (e.g. a small table).
  final Widget? child;

  @override
  Widget build(BuildContext context) {
    final (bg, border, fg) = switch (tone) {
      NoteTone.error => (AppColors.red50, AppColors.red200, AppColors.red700),
      NoteTone.warn => (AppColors.amber50, AppColors.amber200, AppColors.amber700),
      NoteTone.info => (AppColors.neutral50, AppColors.neutral200, AppColors.neutral600),
      NoteTone.tip => (AppColors.blue50, AppColors.blue200, AppColors.blue700),
    };
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: border),
      ),
      child: tone == NoteTone.tip
          ? Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Padding(
                  padding: EdgeInsets.only(top: 1),
                  child: LucideIcon(Lucide.info, size: 16, color: AppColors.blue600),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: child == null
                      ? Text(text, style: TextStyle(fontSize: 13, color: fg, height: 1.35))
                      : Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            if (text.isNotEmpty) Text(text, style: TextStyle(fontSize: 13, color: fg, height: 1.35)),
                            child!,
                          ],
                        ),
                ),
              ],
            )
          : Text(text, style: TextStyle(fontSize: 13, color: fg, height: 1.35)),
    );
  }
}

/// "Still needed: Sow ID, Breed" above a Save button, until they're filled.
class StillNeeded extends StatelessWidget {
  const StillNeeded({super.key, required this.items});

  final List<String> items;

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Text(
        context.t('stillNeeded', {'items': items.join(', ')}),
        key: const Key('stillNeeded'),
        textAlign: TextAlign.center,
        style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
      ),
    );
  }
}
