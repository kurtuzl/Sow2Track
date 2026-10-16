import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../i18n/t.dart';
import '../models/health_assessment.dart';
import '../state/auth_controller.dart';
import '../shared/widgets/lucide_icons.dart';

/// Common follow-ups — tapping one adds it to the Action Taken text (same as
/// Web).
const List<String> actionQuickPickKeys = [
  'actionPickInformedOwner',
  'actionPickCalledVet',
  'actionPickGaveMedication',
  'actionPickIsolatedSow',
  'actionPickIncreasedMonitoring',
  'actionPickChangedFeedWater',
];

/// Adds a quick pick to the draft (once), separated by "; ".
String addQuickPick(String draft, String pick) {
  final current = draft.trim();
  if (current.isEmpty) return pick;
  if (current.toLowerCase().contains(pick.toLowerCase())) return current;
  return '${current.replaceAll(RegExp(r'[.;,\s]+$'), '')}; $pick';
}

/// Who recorded Action Taken, from the viewer's point of view: "Recorded by
/// You" for their own entry, else "Recorded by Kurtaker (Caretaker)". Older
/// entries (no account saved) show their stored "Name • Role" label.
String actionRecordedByText(BuildContext context, HealthAssessment a) {
  final viewerUid = context.read<AuthController>().uid;
  if (viewerUid != null &&
      a.actionTakenByUid != null &&
      a.actionTakenByUid == viewerUid) {
    return context.t('recordedByYou');
  }
  final parts = a.actionTakenBy.split(' • ').map((p) => p.trim()).toList();
  final name = parts.isEmpty ? '' : parts.first;
  if (name.isEmpty) return '';
  final role = parts.length > 1 ? parts[1].toLowerCase() : '';
  if (role == 'owner') {
    return context.t('recordedByNameRole', {
      'name': name,
      'role': context.t('roleOwnerWord'),
    });
  }
  if (role == 'caretaker') {
    return context.t('recordedByNameRole', {
      'name': name,
      'role': context.t('roleCaretakerWord'),
    });
  }
  return context.t('recordedByName', {'name': name});
}

/// Her stage when assessed: "Gestation Day 29", "After Farrowing · Day 5",
/// "Bred · Day 12" (waiting for her pregnancy check) or "Open".
String assessmentDayText(BuildContext context, HealthAssessment a) {
  if (a.stage == 'open') return context.t('stageOpen');
  if (a.stage == 'bred') {
    return context.t('stageBredDay', {'day': a.gestationDay});
  }
  final after = a.daysAfterFarrowing;
  return after != null
      ? context.t('afterFarrowingDayInline', {'day': after})
      : context.t('gestationDayInline', {'day': a.gestationDay});
}

/// Quick-pick chips under the Action Taken box.
class ActionQuickPicks extends StatelessWidget {
  const ActionQuickPicks({
    super.key,
    required this.controller,
    this.enabled = true,
  });

  final TextEditingController controller;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<TextEditingValue>(
      valueListenable: controller,
      builder: (context, value, _) => Wrap(
        key: const Key('actionQuickPicks'),
        spacing: 6,
        runSpacing: 6,
        children: [
          for (final key in actionQuickPickKeys)
            Builder(
              builder: (context) {
                final label = context.t(key);
                final used = value.text.toLowerCase().contains(
                  label.toLowerCase(),
                );
                return InkWell(
                  key: Key('actionPick-$key'),
                  borderRadius: BorderRadius.circular(999),
                  onTap: enabled
                      ? () {
                          final next = addQuickPick(controller.text, label);
                          controller.value = TextEditingValue(
                            text: next,
                            selection: TextSelection.collapsed(
                              offset: next.length,
                            ),
                          );
                        }
                      : null,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 6,
                    ),
                    decoration: BoxDecoration(
                      color: used ? AppColors.emerald50 : AppColors.white,
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(
                        color: used
                            ? AppColors.emerald600
                            : AppColors.neutral300,
                      ),
                    ),
                    child: Text(
                      label,
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w500,
                        color: used
                            ? AppColors.emerald700
                            : AppColors.neutral600,
                      ),
                    ),
                  ),
                );
              },
            ),
        ],
      ),
    );
  }
}

/// While typing: no name yet — it's saved under the viewer's account.
class SavedAsYouHint extends StatelessWidget {
  const SavedAsYouHint({super.key});

  @override
  Widget build(BuildContext context) {
    return Row(
      key: const Key('actionSavedAsYou'),
      mainAxisSize: MainAxisSize.min,
      children: [
        const LucideIcon(Lucide.user, size: 12, color: AppColors.neutral500),
        const SizedBox(width: 4),
        Flexible(
          child: Text(
            context.t('actionSavedAsYou'),
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
        ),
      ],
    );
  }
}
