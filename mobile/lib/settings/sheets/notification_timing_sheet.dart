import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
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
    title: 'Notification Timing',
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
      showSnack(context, 'Notification timing saved');
    } catch (error) {
      if (!mounted) return;
      showSnack(context, 'Could not save notification timing.', isError: true);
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
          label: 'Farrowing Reminder',
          description: 'Notify before expected farrowing date',
          child: DropdownButtonFormField<int>(
            initialValue: _settings.farrowingPrepDays,
            isDense: true,
            items: const [
              DropdownMenuItem(value: 3, child: Text('3 days before')),
              DropdownMenuItem(value: 5, child: Text('5 days before')),
              DropdownMenuItem(value: 7, child: Text('7 days before')),
              DropdownMenuItem(value: 10, child: Text('10 days before')),
              DropdownMenuItem(value: 14, child: Text('14 days before')),
            ],
            onChanged: _loading
                ? null
                : (v) => setState(
                      () => _settings = _settings.copyWith(farrowingPrepDays: v),
                    ),
          ),
        ),
        const SizedBox(height: 20),
        _TimingRow(
          label: 'Task Reminder',
          description: 'Notify before a task is due',
          child: DropdownButtonFormField<int>(
            initialValue: _settings.taskReminderDays,
            isDense: true,
            items: const [
              DropdownMenuItem(value: 1, child: Text('1 day before')),
              DropdownMenuItem(value: 2, child: Text('2 days before')),
              DropdownMenuItem(value: 3, child: Text('3 days before')),
            ],
            onChanged: _loading
                ? null
                : (v) => setState(
                      () => _settings = _settings.copyWith(taskReminderDays: v),
                    ),
          ),
        ),
        const SizedBox(height: 20),
        const _TimingRow(
          label: 'Task Overdue',
          description: 'Notify as soon as a task becomes overdue',
          child: _ImmediatelyBadge(),
        ),
        const SizedBox(height: 20),
        const _TimingRow(
          label: 'Sow Attention',
          description: 'Notify when a sow is marked as needs attention',
          child: _ImmediatelyBadge(),
        ),
        const SizedBox(height: 24),
        PrimaryButton(label: 'Save Settings', loading: _saving, onPressed: _save),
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
            SizedBox(width: 160, child: child),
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
        child: const Text(
          'Immediately',
          style: TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w500,
            color: AppColors.neutral500,
          ),
        ),
      ),
    );
  }
}
