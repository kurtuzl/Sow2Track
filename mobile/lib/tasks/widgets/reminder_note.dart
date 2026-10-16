import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../services/user_api.dart';
import '../../settings/sheets/notification_timing_sheet.dart';
import '../../shared/widgets/snack.dart';
import '../../state/pregnancy_check_controller.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Who gets reminded and when — a soft box like the form's info box, with a
/// link to change the reminder time in Settings. Same as Web's ReminderNote.
class ReminderNote extends StatelessWidget {
  const ReminderNote({super.key, required this.text, required this.onChange});

  /// "Kurtaker gets a reminder before 6:00 AM." / "You'll be reminded at …"
  final String text;

  /// Opens Notification Timing.
  final VoidCallback onChange;

  @override
  Widget build(BuildContext context) {
    return Container(
      key: const Key('heatTaskReminderHint'),
      margin: const EdgeInsets.only(top: 6),
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
      decoration: BoxDecoration(
        color: AppColors.blue50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.blue200),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Padding(
            padding: EdgeInsets.only(top: 1),
            child: LucideIcon(
              Lucide.bell,
              size: 18,
              color: AppColors.blue600,
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  text,
                  style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w500,
                    color: AppColors.blue900,
                  ),
                ),
                const SizedBox(height: 2),
                Wrap(
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text(
                      '${context.t('reminderSettingsLine')} ',
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.blue700,
                      ),
                    ),
                    InkWell(
                      key: const Key('reminderChangeLink'),
                      onTap: onChange,
                      child: Text(
                        context.t('changeLink'),
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: AppColors.emerald700,
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Opens Notification Timing on its own (from a task form): loads the
/// settings, and its Save Settings saves them. Completes when it closes.
Future<void> openReminderTimingSheet(BuildContext context) async {
  final api = context.read<UserApi>();
  NotificationPreferences draft;
  try {
    draft = (await api.fetchPreferences()).notificationSettings;
  } catch (_) {
    if (context.mounted) {
      showSnack(
        context,
        context.tRead('couldNotSaveNotificationSettings'),
        isError: true,
      );
    }
    return;
  }
  if (!context.mounted) return;
  final checks = context.read<PregnancyCheckController?>();
  await openNotificationTimingSheet(
    context,
    settings: draft,
    onChanged: (next) => draft = next,
    onSave: () async {
      try {
        await api.updateMe(notificationSettings: draft);
        checks?.setRemindersOn(
          draft.heatCheckReminders,
          draft.heatCheckReminderHour,
        );
        if (context.mounted) {
          showSnack(context, context.tRead('notificationSettingsSaved'));
        }
        return true;
      } catch (_) {
        if (context.mounted) {
          showSnack(
            context,
            context.tRead('couldNotSaveNotificationSettings'),
            isError: true,
          );
        }
        return false;
      }
    },
  );
}
