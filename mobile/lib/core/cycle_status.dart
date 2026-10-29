import 'dart:ui';

import '../models/breeding.dart';
import 'app_colors.dart';
import 'vaccination_timeline.dart';

/// One status name per cycle, everywhere (Awaiting Check / In Gestation /
/// Pregnancy lost / Unsuccessful / Nursing / Weaned / Farrowed). Same as Web
/// (lib/cycleStatus.ts).
typedef CycleStatus = ({
  String key,
  Color background,
  Color foreground,
  Color dot,
});

CycleStatus cycleStatusOf(Breeding b, String today) {
  if (!b.completed) {
    if (b.pregnancyStatus == Breeding.statusPending) {
      return (
        key: 'cycleStatusAwaiting',
        background: AppColors.amber100,
        foreground: AppColors.amber800,
        dot: AppColors.amber600,
      );
    }
    if (b.pregnancyStatus == Breeding.statusUnsuccessful) {
      // Pregnant, then lost — not the same as a breeding that never took.
      final last = b.breedingAttempts.isEmpty ? null : b.breedingAttempts.last;
      return (
        key: last?.lostDate != null ? 'cyclePregnancyLost' : 'unsuccessful',
        background: AppColors.red100,
        foreground: AppColors.red800,
        dot: AppColors.red600,
      );
    }
    return (
      key: 'inGestation',
      background: AppColors.emerald100,
      foreground: AppColors.emerald800,
      dot: AppColors.emerald600,
    );
  }
  if ((b.weanedOn ?? '').isNotEmpty) {
    return (
      key: 'cycleStatusWeaned',
      background: AppColors.neutral100,
      foreground: AppColors.neutral700,
      dot: AppColors.neutral500,
    );
  }
  final fd = b.farrowingDate ?? '';
  if (fd.isNotEmpty &&
      !isWeanedBy(b, today) &&
      vaxDaysBetween(fd, today) <= 37) {
    return (
      key: 'cycleStatusNursing',
      background: AppColors.pink100,
      foreground: AppColors.pink800,
      dot: AppColors.pink600,
    );
  }
  return (
    key: 'cycleStatusFarrowed',
    background: AppColors.neutral100,
    foreground: AppColors.neutral700,
    dot: AppColors.neutral500,
  );
}
