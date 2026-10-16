import 'package:flutter/material.dart';

import '../../shared/widgets/lucide_icons.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../services/user_api.dart';
import '../../state/auth_controller.dart';
import '../../state/pregnancy_check_controller.dart';
import 'notification_timing_sheet.dart';

/// Figma Make `NotificationSettingsModal` — Phase 2: persists via
/// `UserApi.updateMe` instead of the prototype's localStorage. The four
/// toggles and their exact labels/descriptions are unchanged from the
/// prototype; neither this sheet nor Notification Timing triggers any
/// actual notification delivery yet.
///
/// This sheet owns the single `_settings` draft for the whole notification
/// settings form, including the fields the Timing sheet edits
/// (farrowingPrepDays/taskReminderMinutes) — passed down to it, never
/// fetched or saved independently by that sheet. See
/// notification_timing_sheet.dart's own top-of-file comment for why (a prior
/// lost-update bug).
Future<void> openNotificationSettingsSheet(BuildContext context) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('notificationSettingsRowLabel'),
    child: const _NotificationSettingsForm(),
  );
}

class _ToggleSpec {
  const _ToggleSpec({
    required this.labelKey,
    required this.ownerDescriptionKey,
    required this.caretakerDescriptionKey,
    required this.ownerOnly,
    required this.value,
    required this.onChanged,
  });

  final String labelKey;
  final String ownerDescriptionKey;
  final String caretakerDescriptionKey;
  final bool ownerOnly;
  final bool value;
  final ValueChanged<bool> onChanged;
}

class _NotificationSettingsForm extends StatefulWidget {
  const _NotificationSettingsForm();

  @override
  State<_NotificationSettingsForm> createState() =>
      _NotificationSettingsFormState();
}

class _NotificationSettingsFormState extends State<_NotificationSettingsForm> {
  NotificationPreferences _settings = NotificationPreferences.defaults;
  bool _loading = true;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    context.read<UserApi>().fetchPreferences().then((prefs) {
      if (!mounted) return;
      setState(() {
        _settings = prefs.notificationSettings;
        _loading = false;
      });
    }).catchError((_) {
      if (!mounted) return;
      setState(() => _loading = false);
    });
  }

  /// Saves the whole form; closes this sheet unless [close] is false (the
  /// Timing sheet closes itself).
  Future<bool> _save({bool close = true}) async {
    setState(() => _saving = true);
    try {
      await context.read<UserApi>().updateMe(notificationSettings: _settings);
      if (!mounted) return false;
      // The heat check cards show whether reminders are on.
      for (final c in [
        _maybe<PregnancyCheckController>(context),
        _maybe<MyPregnancyCheckController>(context),
      ]) {
        c?.setRemindersOn(_settings.heatCheckReminders, _settings.heatCheckReminderHour);
      }
      if (close) Navigator.of(context).pop();
      showSnack(context, context.tRead('notificationSettingsSaved'));
      return true;
    } catch (error) {
      if (!mounted) return false;
      showSnack(context, context.tRead('couldNotSaveNotificationSettings'),
          isError: true);
      return false;
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isOwner = context.watch<AuthController>().isOwner;

    final options = <_ToggleSpec>[
      _ToggleSpec(
        labelKey: 'farrowingRemindersLabel',
        ownerDescriptionKey: 'farrowingRemindersDesc',
        caretakerDescriptionKey: 'farrowingRemindersCaretakerDesc',
        ownerOnly: false,
        value: _settings.farrowingReminders,
        onChanged: (v) =>
            setState(() => _settings = _settings.copyWith(farrowingReminders: v)),
      ),
      _ToggleSpec(
        labelKey: 'taskRemindersLabel',
        ownerDescriptionKey: 'taskRemindersDesc',
        caretakerDescriptionKey: 'taskRemindersCaretakerDesc',
        ownerOnly: false,
        value: _settings.taskReminders,
        onChanged: (v) =>
            setState(() => _settings = _settings.copyWith(taskReminders: v)),
      ),
      _ToggleSpec(
        labelKey: 'sowAttentionAlertsLabel',
        ownerDescriptionKey: 'sowAttentionAlertsDesc',
        caretakerDescriptionKey: 'sowAttentionAlertsCaretakerDesc',
        ownerOnly: false,
        value: _settings.sowAttentionAlerts,
        onChanged: (v) =>
            setState(() => _settings = _settings.copyWith(sowAttentionAlerts: v)),
      ),
      _ToggleSpec(
        labelKey: 'heatCheckRemindersLabel',
        ownerDescriptionKey: 'heatCheckRemindersDesc',
        caretakerDescriptionKey: 'heatCheckRemindersDesc',
        ownerOnly: false,
        value: _settings.heatCheckReminders,
        onChanged: (v) =>
            setState(() => _settings = _settings.copyWith(heatCheckReminders: v)),
      ),
      _ToggleSpec(
        labelKey: 'caretakerActivityLabel',
        ownerDescriptionKey: 'caretakerActivityDesc',
        caretakerDescriptionKey: 'caretakerActivityDesc',
        ownerOnly: true,
        value: _settings.caretakerActivity,
        onChanged: (v) =>
            setState(() => _settings = _settings.copyWith(caretakerActivity: v)),
      ),
    ];

    final visible = options.where((o) => !o.ownerOnly || isOwner).toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final option in visible) ...[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.only(right: 12),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        context.t(option.labelKey),
                        style: const TextStyle(
                          fontWeight: FontWeight.w500,
                          color: AppColors.neutral900,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        context.t(isOwner
                            ? option.ownerDescriptionKey
                            : option.caretakerDescriptionKey),
                        style: const TextStyle(
                          fontSize: 13,
                          color: AppColors.neutral600,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              Switch(
                value: option.value,
                onChanged: _loading ? null : option.onChanged,
                activeThumbColor: AppColors.emerald600,
              ),
            ],
          ),
          if (option != visible.last)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 4),
              child: Divider(height: 1, color: AppColors.neutral100),
            ),
        ],
        const SizedBox(height: 12),
        InkWell(
          borderRadius: BorderRadius.circular(12),
          onTap: () => openNotificationTimingSheet(
            context,
            settings: _settings,
            onChanged: (next) => setState(() => _settings = next),
            onSave: () => _save(close: false),
          ),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.neutral200, width: 2),
            ),
            child: Row(
              children: [
                const LucideIcon(Lucide.settings,
                    size: 20, color: AppColors.neutral600),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    context.t('notificationTimingLabel'),
                    style: const TextStyle(
                      fontWeight: FontWeight.w500,
                      color: AppColors.neutral900,
                    ),
                  ),
                ),
                Text(
                  context.t('configureArrow'),
                  style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 24),
        PrimaryButton(
          label: context.t('saveSettingsButton'),
          loading: _saving,
          onPressed: () => _save(),
        ),
      ],
    );
  }
}

T? _maybe<T>(BuildContext context) {
  try {
    return context.read<T>();
  } on ProviderNotFoundException {
    return null;
  }
}
