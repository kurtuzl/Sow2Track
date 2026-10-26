import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/gestation.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Shared look of the Edit Breeding and Rebreed windows (same as Web).

/// Grey sub-line under a sheet's title: the sow's breed.
class BreedingSubtitle extends StatelessWidget {
  const BreedingSubtitle(this.text, {super.key});
  final String text;
  @override
  Widget build(BuildContext context) => Text(
    text,
    style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
  );
}

/// The one blue line at the top. `**bold**` parts are drawn bold.
class BreedingInfoLine extends StatelessWidget {
  const BreedingInfoLine(this.text, {super.key});
  final String text;
  @override
  Widget build(BuildContext context) {
    final parts = text.split('**');
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
      decoration: BoxDecoration(
        color: AppColors.blue50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.blue100),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Padding(
            padding: EdgeInsets.only(top: 1),
            child: LucideIcon(
              Lucide.calendar,
              size: 16,
              color: AppColors.blue700,
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text.rich(
              TextSpan(
                children: [
                  for (var i = 0; i < parts.length; i++)
                    TextSpan(
                      text: parts[i],
                      style: i.isOdd
                          ? const TextStyle(fontWeight: FontWeight.w600)
                          : null,
                    ),
                ],
              ),
              style: const TextStyle(
                fontSize: 13.5,
                height: 1.45,
                color: AppColors.blue700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

enum BreedingNoteTone { ok, warn, error, muted }

/// The small note under "Bred on": green ✓, amber, red or a quiet grey line.
class BreedingDateNote extends StatelessWidget {
  const BreedingDateNote(this.text, {super.key, required this.tone});
  final String text;
  final BreedingNoteTone tone;
  @override
  Widget build(BuildContext context) {
    if (tone == BreedingNoteTone.ok || tone == BreedingNoteTone.muted) {
      final parts = text.split('**');
      return Padding(
        padding: const EdgeInsets.only(top: 6),
        child: Text.rich(
          TextSpan(
            children: [
              for (var i = 0; i < parts.length; i++)
                TextSpan(
                  text: parts[i],
                  style: i.isOdd
                      ? const TextStyle(
                          fontWeight: FontWeight.w600,
                          color: AppColors.neutral900,
                        )
                      : null,
                ),
            ],
          ),
          style: TextStyle(
            fontSize: 12.5,
            color: tone == BreedingNoteTone.ok
                ? AppColors.emerald700
                : AppColors.neutral500,
          ),
        ),
      );
    }
    final warn = tone == BreedingNoteTone.warn;
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(top: 6),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      decoration: BoxDecoration(
        color: warn ? AppColors.amber50 : AppColors.red50,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: warn ? AppColors.amber200 : AppColors.red200),
      ),
      child: Text(
        text,
        style: TextStyle(
          fontSize: 12.5,
          height: 1.45,
          color: warn ? AppColors.amber800 : AppColors.red700,
        ),
      ),
    );
  }
}

/// Cancel (outline) and the green save button, side by side.
class BreedingButtons extends StatelessWidget {
  const BreedingButtons({
    super.key,
    required this.saveLabel,
    required this.onSave,
    required this.onCancel,
    this.saving = false,
  });
  final String saveLabel;
  final VoidCallback? onSave;
  final VoidCallback? onCancel;
  final bool saving;
  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: OutlinedButton(
            style: OutlinedButton.styleFrom(
              minimumSize: const Size.fromHeight(44),
            ),
            onPressed: saving ? null : onCancel,
            child: Text(context.t('cancel')),
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: ElevatedButton(
            style: ElevatedButton.styleFrom(
              minimumSize: const Size.fromHeight(44),
            ),
            onPressed: saving ? null : onSave,
            child: saving
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: AppColors.white,
                    ),
                  )
                : Text(saveLabel),
          ),
        ),
      ],
    );
  }
}

/// Her heat days on a Needs rebreeding card: green = now, blue = coming,
/// amber = passed (same as Web).
class RebreedHeatBox extends StatelessWidget {
  const RebreedHeatBox({
    super.key,
    required this.phase,
    required this.title,
    required this.body,
  });
  final ReturnToHeatPhase phase;
  final String title;
  final String body;
  @override
  Widget build(BuildContext context) {
    final (Color bg, Color border, Color fg, Color dot) = switch (phase) {
      ReturnToHeatPhase.window => (
        AppColors.emerald50,
        AppColors.emerald200,
        AppColors.emerald800,
        AppColors.emerald600,
      ),
      ReturnToHeatPhase.before => (
        AppColors.blue50,
        AppColors.blue200,
        AppColors.blue800,
        AppColors.blue700,
      ),
      ReturnToHeatPhase.beyond => (
        AppColors.amber50,
        AppColors.amber200,
        AppColors.amber800,
        AppColors.amber700,
      ),
    };
    final parts = body.split('**');
    return Container(
      key: const Key('cardHeatBox'),
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 8,
                height: 8,
                decoration: BoxDecoration(color: dot, shape: BoxShape.circle),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  title,
                  style: TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w600,
                    color: fg,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Text.rich(
            TextSpan(
              children: [
                for (var i = 0; i < parts.length; i++)
                  TextSpan(
                    text: parts[i],
                    style: i.isOdd
                        ? const TextStyle(fontWeight: FontWeight.w600)
                        : null,
                  ),
              ],
            ),
            style: TextStyle(fontSize: 12.5, height: 1.4, color: fg),
          ),
        ],
      ),
    );
  }
}
