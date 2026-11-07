import 'package:flutter/material.dart';
import '../../shared/widgets/menu_select.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/pregnancy_check.dart';
import '../../i18n/t.dart';
import '../../services/user_api.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/health_icon.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/pig_icons.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../state/auth_controller.dart';
import '../../state/pregnancy_check_controller.dart';

/// Notification Settings — one sheet, one Save (it used to send timing to a
/// second "Notification Timing" sheet). Grouped Sows / Work / Team, each
/// switch with its own timing right under it (greyed while off). "Right
/// away" and "when overdue" are plain words, not fake controls. Team
/// (Caretaker updates) is the Owner's. Same as Web's NotificationSettingsModal.
Future<void> openNotificationSettingsSheet(BuildContext context) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('notificationSettingsRowLabel'),
    child: const _NotificationSettingsForm(),
  );
}

class _NotificationSettingsForm extends StatefulWidget {
  const _NotificationSettingsForm();

  @override
  State<_NotificationSettingsForm> createState() => _NotificationSettingsFormState();
}

class _NotificationSettingsFormState extends State<_NotificationSettingsForm> {
  NotificationPreferences _settings = NotificationPreferences.defaults;
  bool _loading = true;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    context
        .read<UserApi>()
        .fetchPreferences()
        .then((prefs) {
          if (!mounted) return;
          setState(() {
            _settings = prefs.notificationSettings;
            _loading = false;
          });
        })
        .catchError((_) {
          if (!mounted) return;
          setState(() => _loading = false);
        });
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      await context.read<UserApi>().updateMe(notificationSettings: _settings);
      if (!mounted) return;
      // The heat check cards show whether reminders are on, and when.
      for (final c in [_maybe<PregnancyCheckController>(context), _maybe<MyPregnancyCheckController>(context)]) {
        c?.setRemindersOn(_settings.heatCheckReminders, _settings.heatCheckReminderHour);
      }
      Navigator.of(context).pop();
      showSnack(context, context.tRead('notificationSettingsSaved'));
    } catch (_) {
      if (!mounted) return;
      showSnack(context, context.tRead('couldNotSaveNotificationSettings'), isError: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  void _set(NotificationPreferences next) => setState(() => _settings = next);

  @override
  Widget build(BuildContext context) {
    final isOwner = context.watch<AuthController>().isOwner;
    final s = _settings;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _GroupTitle(context.t('nsGroupSows')),
        _SettingTile(
          key: const Key('nsFarrowing'),
          icon: pigGlyph(PigIconKind.sowWithPiglet),
          label: context.t('nsFarrowLabel'),
          description: context.t(isOwner ? 'nsFarrowOwnerDesc' : 'nsFarrowCaretakerDesc'),
          value: s.farrowingReminders,
          enabled: !_loading,
          onChanged: (v) => _set(s.copyWith(farrowingReminders: v)),
          timing: _TimingPicker<int>(
            key: const Key('nsFarrowingDays'),
            label: context.t('nsRemindAt'),
            value: s.farrowingPrepDays,
            items: {
              for (final n in const [3, 5, 7, 10, 14]) n: context.t('daysBeforeOption', {'n': n}),
            },
            onChanged: (v) => _set(s.copyWith(farrowingPrepDays: v)),
          ),
        ),
        // A caretaker's heat checks come as Heat Check tasks (Task & care
        // reminders) — the backend makes no heat check reminders for them.
        if (isOwner)
          _SettingTile(
            key: const Key('nsHeat'),
            icon: Lucide.clipboardCheck,
            label: context.t('nsHeatLabel'),
            description: context.t('nsHeatDesc'),
            value: s.heatCheckReminders,
            enabled: !_loading,
            onChanged: (v) => _set(s.copyWith(heatCheckReminders: v)),
            timing: _TimingPicker<int>(
              key: const Key('heatReminderTimeRow'),
              label: context.t('nsAt'),
              value: s.heatCheckReminderHour,
              // Morning hours — the feeding round.
              items: {
                for (final h in const [5, 6, 7, 8, 9]) h: reminderHourLabel(h),
              },
              onChanged: (v) => _set(s.copyWith(heatCheckReminderHour: v)),
              note: context.t('nsHeatTimeNote'),
            ),
          ),
        _SettingTile(
          key: const Key('nsAttention'),
          icon: healthGlyph,
          label: context.t('nsAttentionLabel'),
          description: context.t('nsAttentionDesc'),
          value: s.sowAttentionAlerts,
          enabled: !_loading,
          onChanged: (v) => _set(s.copyWith(sowAttentionAlerts: v)),
          last: true,
        ),
        const SizedBox(height: 14),
        _GroupTitle(context.t('nsGroupWork')),
        _SettingTile(
          key: const Key('nsTasks'),
          icon: Lucide.squareCheckBig,
          label: context.t('nsTaskLabel'),
          description: context.t(isOwner ? 'nsTaskOwnerDesc' : 'nsTaskCaretakerDesc'),
          value: s.taskReminders,
          enabled: !_loading,
          onChanged: (v) => _set(s.copyWith(taskReminders: v)),
          timing: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _TimingPicker<int>(
                key: const Key('nsTaskMinutes'),
                label: context.t('nsRemindAt'),
                value: s.taskReminderMinutes,
                items: {
                  0: context.t('atTaskTimeOption'),
                  15: context.t('minutesBeforeOption', {'n': 15}),
                  30: context.t('minutesBeforeOption', {'n': 30}),
                  60: context.t('oneHourBeforeOption'),
                  120: context.t('hoursBeforeOption', {'n': 2}),
                },
                onChanged: (v) => _set(s.copyWith(taskReminderMinutes: v)),
              ),
              // A caretaker's morning time: when today's care reminders come
              // (the Owner sets theirs under Heat check reminders).
              if (!isOwner) ...[
                const SizedBox(height: 8),
                _TimingPicker<int>(
                  key: const Key('nsMorningTime'),
                  label: context.t('nsMorningAt'),
                  value: s.heatCheckReminderHour,
                  items: {
                    for (final h in const [5, 6, 7, 8, 9]) h: reminderHourLabel(h),
                  },
                  onChanged: (v) => _set(s.copyWith(heatCheckReminderHour: v)),
                ),
              ],
            ],
          ),
          last: true,
        ),
        if (!isOwner) ...[
          const SizedBox(height: 10),
          Container(
            key: const Key('nsOwnerMessages'),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(color: AppColors.neutral50, borderRadius: BorderRadius.circular(10)),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Padding(
                  padding: EdgeInsets.only(top: 1),
                  child: LucideIcon(Lucide.bell, size: 15, color: AppColors.emerald600),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    context.t('nsOwnerMessages'),
                    style: const TextStyle(fontSize: 12.5, height: 1.4, color: AppColors.neutral600),
                  ),
                ),
              ],
            ),
          ),
        ],
        if (isOwner) ...[
          const SizedBox(height: 14),
          _GroupTitle(context.t('nsGroupTeam')),
          _SettingTile(
            key: const Key('nsCaretaker'),
            icon: Lucide.users,
            label: context.t('nsCaretakerLabel'),
            description: context.t('nsCaretakerDesc'),
            value: s.caretakerActivity,
            enabled: !_loading,
            onChanged: (v) => _set(s.copyWith(caretakerActivity: v)),
            last: true,
          ),
        ],
        const SizedBox(height: 12),
        // When reminders really come — no surprises.
        _Footnote(key: const Key('nsQuietNote'), icon: Lucide.clock, text: context.t('nsQuietNote')),
        if (isOwner) _Footnote(key: const Key('nsOwnerTaskNote'), icon: Lucide.users, text: context.t('nsOwnerTaskNote')),
        const SizedBox(height: 16),
        PrimaryButton(label: context.t('saveSettingsButton'), loading: _saving, onPressed: _loading ? null : _save),
      ],
    );
  }
}

class _GroupTitle extends StatelessWidget {
  const _GroupTitle(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 4),
    child: Text(
      text.toUpperCase(),
      style: const TextStyle(
        fontSize: 11,
        fontWeight: FontWeight.w700,
        letterSpacing: 0.6,
        color: AppColors.neutral600,
      ),
    ),
  );
}

/// Icon, name, one line and the switch; its timing (if any) right under it,
/// greyed and untouchable while the switch is off.
class _SettingTile extends StatelessWidget {
  const _SettingTile({
    super.key,
    required this.icon,
    required this.label,
    required this.description,
    required this.value,
    required this.enabled,
    required this.onChanged,
    this.timing,
    this.last = false,
  });

  final LucideGlyph icon;
  final String label;
  final String description;
  final bool value;
  final bool enabled;
  final ValueChanged<bool> onChanged;
  final Widget? timing;
  final bool last;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 10),
      decoration: BoxDecoration(
        border: last ? null : const Border(bottom: BorderSide(color: AppColors.neutral100)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 32,
                height: 32,
                alignment: Alignment.center,
                decoration: BoxDecoration(color: AppColors.emerald50, borderRadius: BorderRadius.circular(9)),
                child: LucideIcon(icon, size: 17, color: AppColors.emerald600),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      label,
                      style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.neutral900),
                    ),
                    const SizedBox(height: 2),
                    Text(description, style: const TextStyle(fontSize: 13, height: 1.35, color: AppColors.neutral600)),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Switch(value: value, onChanged: enabled ? onChanged : null, activeThumbColor: AppColors.emerald600),
            ],
          ),
          if (timing != null)
            Padding(
              padding: const EdgeInsets.only(left: 44, top: 8),
              child: IgnorePointer(
                ignoring: !value,
                child: AnimatedOpacity(
                  duration: const Duration(milliseconds: 150),
                  opacity: value ? 1 : 0.45,
                  child: timing,
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// "Remind me [7 days before ▾]" — a compact pill, never wider than the row.
class _TimingPicker<T> extends StatelessWidget {
  const _TimingPicker({
    super.key,
    required this.label,
    required this.value,
    required this.items,
    required this.onChanged,
    this.note,
  });

  final String label;
  final T value;
  final Map<T, String> items;
  final ValueChanged<T> onChanged;
  final String? note;

  @override
  Widget build(BuildContext context) {
    final current = items.containsKey(value) ? value : items.keys.first;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Flexible(child: Text(label, style: const TextStyle(fontSize: 13, color: AppColors.neutral600))),
            const SizedBox(width: 8),
            Flexible(
              child: Container(
                height: 36,
                padding: const EdgeInsets.only(left: 12, right: 6),
                decoration: BoxDecoration(
                  color: AppColors.emerald50,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: AppColors.emerald200),
                ),
                child: AppMenuButton<T>(
                  value: current,
                  items: [for (final e in items.entries) (value: e.key, label: e.value)],
                  onChanged: onChanged,
                  child: SizedBox(
                    height: 34,
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(
                            items[current] ?? '',
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.emerald800),
                          ),
                        ),
                        const SizedBox(width: 4),
                        const LucideIcon(Lucide.chevronDown, size: 16, color: AppColors.emerald700),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
        if (note != null) ...[
          const SizedBox(height: 4),
          Text(note!, style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
        ],
      ],
    );
  }
}

/// A small grey line with an icon, under the settings.
class _Footnote extends StatelessWidget {
  const _Footnote({super.key, required this.icon, required this.text});

  final LucideGlyph icon;
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 4),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.only(top: 2),
          child: LucideIcon(icon, size: 13, color: AppColors.neutral500),
        ),
        const SizedBox(width: 6),
        Expanded(
          child: Text(text, style: const TextStyle(fontSize: 12, height: 1.4, color: AppColors.neutral500)),
        ),
      ],
    ),
  );
}

T? _maybe<T>(BuildContext context) {
  try {
    return context.read<T>();
  } on ProviderNotFoundException {
    return null;
  }
}
