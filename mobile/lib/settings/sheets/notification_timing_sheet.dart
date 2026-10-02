import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/primary_button.dart';
import '../../services/user_api.dart';

/// Figma Make `NotificationTimingModal` — Phase 2.
///
/// A controlled sub-form of the parent `_NotificationSettingsForm` (see
/// notification_settings_sheet.dart): [settings] is the parent's own
/// in-progress draft, and every change here is applied immediately to that
/// same draft via [onChanged] — this sheet never fetches or saves its own
/// independent copy. It previously did both independently of the parent
/// sheet, which raced with the parent's own save: whichever sheet saved last
/// silently clobbered the other's change (farrowingPrepDays/
/// taskReminderMinutes lost to a stale outer save, or an outer toggle lost to
/// a stale timing save). This sheet's own "Save Settings" button therefore
/// only closes it — the change it made is already live in the shared draft,
/// and the actual `UserApi.updateMe` PATCH happens once, from the parent's
/// own Save Settings button. Task Overdue / Sow Attention stay fixed
/// "Immediately", matching the prototype (no control exists there to change
/// them).
Future<void> openNotificationTimingSheet(
  BuildContext context, {
  required NotificationPreferences settings,
  required ValueChanged<NotificationPreferences> onChanged,
}) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('notificationTimingLabel'),
    child: _NotificationTimingForm(settings: settings, onChanged: onChanged),
  );
}

class _NotificationTimingForm extends StatefulWidget {
  const _NotificationTimingForm({required this.settings, required this.onChanged});

  final NotificationPreferences settings;
  final ValueChanged<NotificationPreferences> onChanged;

  @override
  State<_NotificationTimingForm> createState() => _NotificationTimingFormState();
}

class _NotificationTimingFormState extends State<_NotificationTimingForm> {
  // Mirrors widget.settings locally so the dropdowns re-render immediately
  // within this sheet's own route; every change is also pushed straight into
  // the parent's draft via widget.onChanged in the same handler, so the two
  // copies never diverge or get saved independently of one another.
  late NotificationPreferences _settings = widget.settings;

  void _update(NotificationPreferences next) {
    setState(() => _settings = next);
    widget.onChanged(next);
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _TimingRow(
          label: context.t('farrowingReminderLabel'),
          description: context.t('notifyBeforeFarrowingDate'),
          child: DropdownButtonFormField<int>(
            initialValue: _settings.farrowingPrepDays,
            isDense: true,
            items: [3, 5, 7, 10, 14]
                .map((n) => DropdownMenuItem(
                      value: n,
                      child: Text(context.t('daysBeforeOption', {'n': n})),
                    ))
                .toList(),
            onChanged: (v) => _update(_settings.copyWith(farrowingPrepDays: v)),
          ),
        ),
        const SizedBox(height: 20),
        _TimingRow(
          label: context.t('taskReminderLabel'),
          description: context.t('notifyBeforeTaskDue'),
          child: DropdownButtonFormField<int>(
            initialValue: _settings.taskReminderMinutes,
            isDense: true,
            items: [
              DropdownMenuItem(value: 0, child: Text(context.t('atTaskTimeOption'))),
              DropdownMenuItem(value: 15, child: Text(context.t('minutesBeforeOption', {'n': 15}))),
              DropdownMenuItem(value: 30, child: Text(context.t('minutesBeforeOption', {'n': 30}))),
              DropdownMenuItem(value: 60, child: Text(context.t('oneHourBeforeOption'))),
              DropdownMenuItem(value: 120, child: Text(context.t('hoursBeforeOption', {'n': 2}))),
            ],
            onChanged: (v) => _update(_settings.copyWith(taskReminderMinutes: v)),
          ),
        ),
        const SizedBox(height: 20),
        _TimingRow(
          label: context.t('taskOverdueLabel'),
          description: context.t('notifyAsSoonOverdue'),
          child: const _ImmediatelyBadge(),
        ),
        const SizedBox(height: 20),
        _TimingRow(
          label: context.t('sowAttentionLabel'),
          description: context.t('notifyWhenSowNeedsAttention'),
          child: const _ImmediatelyBadge(),
        ),
        const SizedBox(height: 24),
        PrimaryButton(
          label: context.t('saveSettingsButton'),
          onPressed: () => Navigator.of(context).pop(),
        ),
      ],
    );
  }
}

class _TimingRow extends StatelessWidget {
  const _TimingRow({required this.label, required this.description, required this.child});

  final String label;
  final String description;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              label,
              style: const TextStyle(
                fontWeight: FontWeight.w500,
                color: AppColors.neutral900,
              ),
            ),
            SizedBox(width: 190, child: child),
          ],
        ),
        const SizedBox(height: 4),
        Text(
          description,
          style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
        ),
      ],
    );
  }
}

class _ImmediatelyBadge extends StatelessWidget {
  const _ImmediatelyBadge();

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: Alignment.centerRight,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          color: AppColors.neutral100,
          borderRadius: BorderRadius.circular(8),
        ),
        child: Text(
          context.t('immediatelyLabel'),
          style: const TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w500,
            color: AppColors.neutral500,
          ),
        ),
      ),
    );
  }
}
