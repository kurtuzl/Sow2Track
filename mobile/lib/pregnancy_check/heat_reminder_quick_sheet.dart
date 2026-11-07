import 'package:flutter/material.dart';
import '../shared/widgets/menu_select.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/pregnancy_check.dart';
import '../i18n/t.dart';
import '../services/user_api.dart';
import '../shared/widgets/app_bottom_sheet.dart';
import '../shared/widgets/primary_button.dart';
import '../shared/widgets/snack.dart';
import '../state/pregnancy_check_controller.dart';

/// Morning hours offered for heat check reminders — same as Settings.
const _hours = [5, 6, 7, 8, 9];

/// Tapping the reminder line on a card: the heat check reminder time and
/// on / off — the same setting as Settings → Notifications (all sows).
/// Same as Web's `HeatReminderQuick`.
Future<void> openHeatReminderQuickSheet(BuildContext context) {
  final c = context.read<PregnancyCheckController?>();
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('nsHeatLabel'),
    child: _HeatReminderQuick(
      on: c?.remindersOn ?? true,
      hour: c?.reminderHour ?? 6,
    ),
  );
}

class _HeatReminderQuick extends StatefulWidget {
  const _HeatReminderQuick({required this.on, required this.hour});
  final bool on;
  final int hour;
  @override
  State<_HeatReminderQuick> createState() => _HeatReminderQuickState();
}

class _HeatReminderQuickState extends State<_HeatReminderQuick> {
  late bool _on = widget.on;
  late int _hour = _hours.contains(widget.hour) ? widget.hour : 6;
  bool _saving = false;

  Future<void> _save() async {
    setState(() => _saving = true);
    final api = context.read<UserApi>();
    final c = context.read<PregnancyCheckController?>();
    try {
      // Keep every other notification setting as it is.
      final current = (await api.fetchPreferences()).notificationSettings;
      await api.updateMe(
        notificationSettings: current.copyWith(
          heatCheckReminders: _on,
          heatCheckReminderHour: _hour,
        ),
      );
      c?.setRemindersOn(_on, _hour);
      if (!mounted) return;
      Navigator.of(context).pop();
      showSnack(context, context.tRead('notificationSettingsSaved'));
    } catch (_) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, context.tRead('couldNotSaveSettings'), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      key: const Key('heatReminderQuick'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          context.t('heatReminderTimeLabel'),
          style: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w500,
            color: AppColors.neutral700,
          ),
        ),
        const SizedBox(height: 6),
        AppDropdownField<int>(
          key: const Key('heatReminderQuickTime'),
          initialValue: _hour,
          isExpanded: true,
          items: [
            for (final h in _hours)
              DropdownMenuItem(value: h, child: Text(reminderHourLabel(h))),
          ],
          onChanged: _on && !_saving
              ? (v) => setState(() => _hour = v ?? _hour)
              : null,
        ),
        const SizedBox(height: 8),
        SwitchListTile(
          key: const Key('heatReminderQuickOn'),
          contentPadding: EdgeInsets.zero,
          value: _on,
          activeThumbColor: AppColors.emerald600,
          title: Text(
            context.t('heatReminderRemindMe'),
            style: const TextStyle(fontSize: 14),
          ),
          onChanged: _saving ? null : (v) => setState(() => _on = v),
        ),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          decoration: BoxDecoration(
            color: AppColors.neutral50,
            borderRadius: BorderRadius.circular(10),
          ),
          child: Text(
            context.t('heatReminderAllSows'),
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
        ),
        const SizedBox(height: 16),
        PrimaryButton(
          key: const Key('heatReminderQuickSave'),
          label: context.t('save'),
          loading: _saving,
          onPressed: _saving ? null : _save,
        ),
      ],
    );
  }
}
