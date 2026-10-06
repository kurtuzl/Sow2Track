/// 1-based gestation week for [day] — Week 1 covers Days 1-7, Week 2 covers
/// Days 8-14, and so on. Day 0 (just bred) still reads as Week 1 rather than
/// "Week 0". Mirrors the Web client's own `gestationWeek` (lib/gestation.ts).
int gestationWeek(int day) {
  final week = (day / 7).ceil();
  return week < 1 ? 1 : week;
}

/// Total weeks spanned by a [gestationDays]-day cycle (e.g. 114 days -> 17
/// weeks). Mirrors the Web client's own `totalGestationWeeks`.
int totalGestationWeeks(int gestationDays) {
  final weeks = (gestationDays / 7).ceil();
  return weeks < 1 ? 1 : weeks;
}
