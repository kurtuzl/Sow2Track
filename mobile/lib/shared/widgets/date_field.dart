import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';

/// Labelled, tappable date field. Shows the value as `MM/DD/YYYY` (the
/// prototype's format) and opens the platform date picker on tap.
class DateField extends StatelessWidget {
  const DateField({
    super.key,
    required this.label,
    required this.value,
    required this.onChanged,
    this.enabled = true,
  });

  final String label;

  /// `yyyy-MM-dd`.
  final String value;
  final ValueChanged<String> onChanged;
  final bool enabled;

  Future<void> _pick(BuildContext context) async {
    final current = parseDate(value) ?? nowInManila();
    final picked = await showDatePicker(
      context: context,
      initialDate: current,
      firstDate: DateTime(nowInManila().year - 3),
      lastDate: DateTime(nowInManila().year + 3),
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
          style: Theme.of(context)
              .textTheme
              .bodyMedium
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
                    value.isEmpty ? 'Select a date' : formatDate(value),
                    style: TextStyle(
                      color: value.isEmpty
                          ? AppColors.neutral400
                          : AppColors.neutral900,
                    ),
                  ),
                ),
                const Icon(Icons.calendar_today_outlined,
                    size: 18, color: AppColors.neutral500),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
