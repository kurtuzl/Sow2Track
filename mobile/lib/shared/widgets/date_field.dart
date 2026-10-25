import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import 'form_notes.dart';
import 'lucide_icons.dart';

/// Labelled, tappable date field. Shows the value as `MM/DD/YYYY` (the
/// prototype's format) and opens the platform date picker on tap.
class DateField extends StatelessWidget {
  const DateField({
    super.key,
    required this.label,
    required this.value,
    required this.onChanged,
    this.enabled = true,
    this.minDate,
    this.maxDate,
    this.errorText,
  });

  final String label;

  /// Needs fixing (after Save was pressed): red, with this under it.
  final String? errorText;

  /// `yyyy-MM-dd`.
  final String value;
  final ValueChanged<String> onChanged;
  final bool enabled;

  /// Optional inclusive bounds (`yyyy-MM-dd`) for the picker. Omitted →
  /// the default ±3-year window.
  final String? minDate;
  final String? maxDate;

  Future<void> _pick(BuildContext context) async {
    final now = nowInManila();
    final last = parseDate(maxDate) ?? DateTime(now.year + 3);
    var first = parseDate(minDate) ?? DateTime(now.year - 3);
    // A lower bound past the upper one (e.g. an existing record dated after
    // today) would make showDatePicker assert — clamp it; the server still
    // gives the clear error.
    if (first.isAfter(last)) first = last;
    var current = parseDate(value) ?? DateTime(now.year, now.month, now.day);
    if (current.isBefore(first)) current = first;
    if (current.isAfter(last)) current = last;
    final picked = await showDatePicker(
      context: context,
      initialDate: current,
      firstDate: first,
      lastDate: last,
    );
    if (picked != null) onChanged(dateString(picked));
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
        ProblemSpot(
          on: errorText != null,
          child: InkWell(
            borderRadius: BorderRadius.circular(12),
            onTap: enabled ? () => _pick(context) : null,
            child: InputDecorator(
              decoration: InputDecoration(errorText: errorText),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      value.isEmpty ? 'Select a date' : formatDate(value),
                      style: TextStyle(
                        color: value.isEmpty
                            ? AppColors.neutral400
                            : AppColors.neutral900,
                      ),
                    ),
                  ),
                  const LucideIcon(
                    Lucide.calendar,
                    size: 18,
                    color: AppColors.neutral500,
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }
}
