import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import 'lucide_icons.dart';

/// `HH:mm` (24-hour) — the format the backend expects for a task `dueTime`
/// (`TIME_RE` in `backend/src/controllers/taskController.js`).
String formatTimeOfDay(TimeOfDay time) =>
    '${time.hour.toString().padLeft(2, '0')}:'
    '${time.minute.toString().padLeft(2, '0')}';

/// Parses an `HH:mm` string, returning [fallback] for anything malformed.
TimeOfDay parseTimeOfDay(
  String value, {
  TimeOfDay fallback = const TimeOfDay(hour: 9, minute: 0),
}) {
  final match = RegExp(r'^(\d{1,2}):(\d{2})$').firstMatch(value.trim());
  if (match == null) return fallback;
  final hour = int.parse(match.group(1)!);
  final minute = int.parse(match.group(2)!);
  if (hour > 23 || minute > 59) return fallback;
  return TimeOfDay(hour: hour, minute: minute);
}

/// Labelled, tappable time field. Shows the value as `HH:mm` and opens the
/// platform time picker on tap. The companion of [DateField].
class TimeField extends StatelessWidget {
  const TimeField({
    super.key,
    required this.label,
    required this.value,
    required this.onChanged,
    this.enabled = true,
  });

  final String label;

  /// `HH:mm`.
  final String value;
  final ValueChanged<String> onChanged;
  final bool enabled;

  Future<void> _pick(BuildContext context) async {
    final picked = await showTimePicker(
      context: context,
      initialTime: parseTimeOfDay(value),
    );
    if (picked != null) onChanged(formatTimeOfDay(picked));
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: Theme.of(context).textTheme.bodyMedium
              ?.copyWith(fontSize: 14, fontWeight: FontWeight.w500),
        ),
        const SizedBox(height: 6),
        InkWell(
          borderRadius: BorderRadius.circular(12),
          onTap: enabled ? () => _pick(context) : null,
          child: InputDecorator(
            decoration: const InputDecoration(),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    value.isEmpty ? 'Select a time' : value,
                    style: TextStyle(
                      color: value.isEmpty
                          ? AppColors.neutral400
                          : AppColors.neutral900,
                    ),
                  ),
                ),
                const LucideIcon(
                  Lucide.clock,
                  size: 18,
                  color: AppColors.neutral500,
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
