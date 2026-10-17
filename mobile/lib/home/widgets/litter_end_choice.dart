import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';

/// Why her litter ended: weaned (normal), all piglets died, or moved to
/// another sow — with its words on the choice and on the button. Same as
/// Web's `lib/litterEnd.ts`.
const litterEndChoices = [
  (
    value: 'weaned',
    labelKey: 'litterEndWeaned',
    buttonKey: 'recordWeaningButton',
  ),
  (value: 'died', labelKey: 'litterEndDied', buttonKey: 'litterEndRecordDied'),
  (
    value: 'fostered',
    labelKey: 'litterEndFostered',
    buttonKey: 'litterEndRecordFostered',
  ),
];

/// The button's words for the picked reason ("Record weaning", …).
String litterEndButtonKey(String reason) =>
    litterEndChoices.firstWhere((c) => c.value == reason).buttonKey;

/// "Her litter — what happened?": weaned, all piglets died, or moved to
/// another sow. Saved with the day, so her history says which. Same as Web.
class LitterEndChoice extends StatelessWidget {
  const LitterEndChoice({
    super.key,
    required this.value,
    required this.onChanged,
    this.keyPrefix = 'litterEnd',
  });

  final String value;
  final ValueChanged<String> onChanged;
  final String keyPrefix;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          context.t('litterEndQuestion'),
          style: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w500,
            color: AppColors.neutral700,
          ),
        ),
        const SizedBox(height: 6),
        for (final c in litterEndChoices) ...[
          Material(
            color: value == c.value ? AppColors.emerald50 : AppColors.white,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
              side: BorderSide(
                color: value == c.value
                    ? AppColors.emerald500
                    : AppColors.neutral200,
              ),
            ),
            child: InkWell(
              key: Key('$keyPrefix-${c.value}'),
              borderRadius: BorderRadius.circular(12),
              onTap: () => onChanged(c.value),
              child: Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 10,
                ),
                child: Row(
                  children: [
                    Icon(
                      value == c.value
                          ? Icons.radio_button_checked
                          : Icons.radio_button_unchecked,
                      size: 20,
                      color: value == c.value
                          ? AppColors.emerald600
                          : AppColors.neutral400,
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        context.t(c.labelKey),
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: value == c.value
                              ? FontWeight.w600
                              : FontWeight.w400,
                          color: value == c.value
                              ? AppColors.emerald900
                              : AppColors.neutral700,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(height: 6),
        ],
      ],
    );
  }
}
