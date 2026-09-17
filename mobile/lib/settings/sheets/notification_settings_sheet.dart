import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../services/user_api.dart';
import '../../state/auth_controller.dart';
import 'notification_timing_sheet.dart';

/// Figma Make `NotificationSettingsModal` — Phase 2: persists via
/// `UserApi.updateMe` instead of the prototype's localStorage. The four
/// toggles and their exact labels/descriptions are unchanged from the
/// prototype; neither this sheet nor Notification Timing triggers any
/// actual notification delivery yet.
Future<void> openNotificationSettingsSheet(BuildContext context) {
  return showAppBottomSheet<void>(
    context,
    title: 'Notification Settings',
    child: const _NotificationSettingsForm(),
  );
}

class _ToggleSpec {
  const _ToggleSpec({
    required this.label,
    required this.ownerDescription,
    required this.caretakerDescription,
    required this.ownerOnly,
    required this.value,
    required this.onChanged,
  });

  final String label;
  final String ownerDescription;
  final String caretakerDescription;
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

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      await context.read<UserApi>().updateMe(notificationSettings: _settings);
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, 'Notification settings saved');
    } catch (error) {
      if (!mounted) return;
      showSnack(context, 'Could not save notification settings.', isError: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isOwner = context.watch<AuthController>().isOwner;

    final options = <_ToggleSpec>[
      _ToggleSpec(
        label: 'Farrowing Reminders',
        ownerDescription: 'Get notified before an expected farrowing.',
        caretakerDescription:
            'Get notified before an expected farrowing for your assigned sows.',
        ownerOnly: false,
        value: _settings.farrowingReminders,
        onChanged: (v) =>
            setState(() => _settings = _settings.copyWith(farrowingReminders: v)),
      ),
      _ToggleSpec(
        label: 'Task Reminders',
        ownerDescription: 'Get notified about upcoming and overdue tasks.',
        caretakerDescription:
            'Get notified about upcoming and overdue assigned tasks.',
        ownerOnly: false,
        value: _settings.taskReminders,
        onChanged: (v) =>
            setState(() => _settings = _settings.copyWith(taskReminders: v)),
      ),
      _ToggleSpec(
        label: 'Sow Attention Alerts',
        ownerDescription: 'Get notified when a sow needs attention.',
        caretakerDescription: 'Get notified when an assigned sow needs attention.',
        ownerOnly: false,
        value: _settings.sowAttentionAlerts,
        onChanged: (v) =>
            setState(() => _settings = _settings.copyWith(sowAttentionAlerts: v)),
      ),
      _ToggleSpec(
        label: 'Caretaker Activity',
        ownerDescription: 'Get notified about important caretaker activities.',
        caretakerDescription: '',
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
                        option.label,
                        style: const TextStyle(
                          fontWeight: FontWeight.w500,
                          color: AppColors.neutral900,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        isOwner ? option.ownerDescription : option.caretakerDescription,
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
          onTap: () => openNotificationTimingSheet(context),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.neutral200, width: 2),
            ),
            child: Row(
              children: [
                const Icon(Icons.settings_outlined,
                    size: 20, color: AppColors.neutral600),
                const SizedBox(width: 12),
                const Expanded(
                  child: Text(
                    'Notification Timing',
                    style: TextStyle(
                      fontWeight: FontWeight.w500,
                      color: AppColors.neutral900,
                    ),
                  ),
                ),
                const Text(
                  'Configure →',
                  style: TextStyle(fontSize: 13, color: AppColors.neutral500),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 24),
        PrimaryButton(label: 'Save Settings', loading: _saving, onPressed: _save),
      ],
    );
  }
}
