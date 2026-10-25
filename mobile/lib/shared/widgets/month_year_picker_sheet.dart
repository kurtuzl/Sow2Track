import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import 'app_bottom_sheet.dart';
import 'lucide_icons.dart';

/// Month/year picker used by both the Owner and Caretaker Calendar screens'
/// "September 2026" header label — a bottom sheet (reusing [showAppBottomSheet])
/// with a compact 3x4 month grid, a navigable 5-year window, and a Confirm
/// action. Lets the user jump the calendar directly to a chosen month/year
/// instead of stepping via prev/next.
///
/// The year window has no fixed bound (Previous/Next pages it by 5 years in
/// either direction indefinitely) — it just starts centered on whichever
/// month/year the calendar is currently showing.
Future<void> showMonthYearPickerSheet(
  BuildContext context, {
  required DateTime initial,
  required void Function(int year, int month) onSelected,
}) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('selectMonthYearTitle'),
    child: _MonthYearPickerBody(initial: initial, onSelected: onSelected),
  );
}

const _shortMonthLabels = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const _yearWindowSize = 5;

class _MonthYearPickerBody extends StatefulWidget {
  const _MonthYearPickerBody({required this.initial, required this.onSelected});

  final DateTime initial;
  final void Function(int year, int month) onSelected;

  @override
  State<_MonthYearPickerBody> createState() => _MonthYearPickerBodyState();
}

class _MonthYearPickerBodyState extends State<_MonthYearPickerBody> {
  late int _month = widget.initial.month;
  late int _year = widget.initial.year;
  late int _yearWindowStart = _year - 2;

  void _shiftYearWindow(int direction) {
    setState(() => _yearWindowStart += direction * _yearWindowSize);
  }

  @override
  Widget build(BuildContext context) {
    final windowYears = [
      for (var i = 0; i < _yearWindowSize; i++) _yearWindowStart + i,
    ];

    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          context.t('monthLabel'),
          style: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w500,
            color: AppColors.neutral700,
          ),
        ),
        const SizedBox(height: 8),
        GridView.count(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          crossAxisCount: 3,
          mainAxisSpacing: 8,
          crossAxisSpacing: 8,
          childAspectRatio: 2.4,
          children: [
            for (var m = 1; m <= 12; m++)
              _PickerChip(
                label: _shortMonthLabels[m - 1],
                selected: m == _month,
                onTap: () => setState(() => _month = m),
              ),
          ],
        ),
        const SizedBox(height: 20),
        Text(
          context.t('yearLabel'),
          style: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w500,
            color: AppColors.neutral700,
          ),
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            _YearNavButton(
              icon: Lucide.chevronLeft,
              onTap: () => _shiftYearWindow(-1),
            ),
            const SizedBox(width: 4),
            Expanded(
              child: Row(
                children: [
                  for (final y in windowYears) ...[
                    Expanded(
                      child: _PickerChip(
                        label: '$y',
                        selected: y == _year,
                        onTap: () => setState(() => _year = y),
                      ),
                    ),
                    if (y != windowYears.last) const SizedBox(width: 6),
                  ],
                ],
              ),
            ),
            const SizedBox(width: 4),
            _YearNavButton(
              icon: Lucide.chevronRight,
              onTap: () => _shiftYearWindow(1),
            ),
          ],
        ),
        const SizedBox(height: 24),
        SizedBox(
          width: double.infinity,
          child: FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: AppColors.emerald600,
              padding: const EdgeInsets.symmetric(vertical: 14),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
              ),
            ),
            onPressed: () {
              Navigator.of(context).pop();
              widget.onSelected(_year, _month);
            },
            child: Text(context.t('confirm')),
          ),
        ),
      ],
    );
  }
}

/// A single selectable month/year cell — Sow2Track green when selected,
/// neutral otherwise (same tokens as the sheet's Confirm button and the
/// app's other filter chips).
class _PickerChip extends StatelessWidget {
  const _PickerChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? AppColors.emerald600 : AppColors.neutral100,
      borderRadius: BorderRadius.circular(10),
      child: InkWell(
        borderRadius: BorderRadius.circular(10),
        onTap: onTap,
        child: Container(
          height: 40,
          alignment: Alignment.center,
          padding: const EdgeInsets.symmetric(horizontal: 4),
          child: Text(
            label,
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: selected ? AppColors.white : AppColors.neutral700,
            ),
          ),
        ),
      ),
    );
  }
}

/// Previous/Next control for paging the year window by [_yearWindowSize].
class _YearNavButton extends StatelessWidget {
  const _YearNavButton({required this.icon, required this.onTap});

  final LucideGlyph icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      customBorder: const CircleBorder(),
      child: Padding(
        padding: const EdgeInsets.all(6),
        child: LucideIcon(icon, size: 20, color: AppColors.neutral700),
      ),
    );
  }
}
