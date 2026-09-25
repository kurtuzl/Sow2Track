import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../services/user_api.dart';

/// Figma Make `NotificationTimingModal` — Phase 2: persists via
/// `UserApi.updateMe` instead of the prototype's localStorage. Fetches its
/// own copy of the saved settings on open (not the parent sheet's
/// in-progress toggle draft), exactly like the prototype — each sheet
/// reads/saves independently. Task Overdue / Sow Attention stay fixed
/// "Immediately", matching the prototype (no control exists there to change
/// them).
Future<void> openNotificationTimingSheet(BuildContext context) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('notificationTimingLabel'),
    child: const _NotificationTimingForm(),
  );
}

class _NotificationTimingForm extends StatefulWidget {
  const _NotificationTimingForm();

  @override
  State<_NotificationTimingForm> createState() => _NotificationTimingFormState();
}

class _NotificationTimingFormState extends State<_NotificationTimingForm> {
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
      showSnack(context, context.tRead('notificationTimingSaved'));
    } catch (error) {
      if (!mounted) return;
      showSnack(context, context.tRead('couldNotSaveNotificationTiming'),
          isError: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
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
            onChanged: _loading
                ? null
                : (v) => setState(
                      () => _settings = _settings.copyWith(farrowingPrepDays: v),
                    ),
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
              DropdownMenuItem(value: 1440, child: Text(context.t('oneDayBeforeOption'))),
            ],
            onChanged: _loading
                ? null
                : (v) => setState(
                      () => _settings = _settings.copyWith(taskReminderMinutes: v),
                    ),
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
          loading: _saving,
          onPressed: _save,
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
