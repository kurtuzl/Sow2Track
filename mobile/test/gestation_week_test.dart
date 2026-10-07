import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/gestation.dart';
import 'package:mobile/core/vaccination_timeline.dart';
import 'package:mobile/models/breeding.dart';

Breeding _breeding({required String breedingDate, int gestationDays = 114}) =>
    Breeding(
      id: 'b1',
      sowId: 's1',
      sowNumber: 'AYUN',
      breed: 'Landrace',
      breedingDate: breedingDate,
      gestationDays: gestationDays,
      expectedFarrowingDate: vaxAddDays(breedingDate, gestationDays),
      boarId: '',
      notes: '',
      pregnancyStatus: 'confirmed',
      breedingAttempts: const [],
      completed: false,
      ownerId: 'o1',
    );

void main() {
  group('gestationWeek', () {
    test('Day 0 reads as Week 1, never Week 0', () {
      expect(gestationWeek(0), 1);
    });

    test('Week 1 = Days 1-7, Week 2 = Days 8-14, and so on', () {
      expect(gestationWeek(1), 1);
      expect(gestationWeek(7), 1);
      expect(gestationWeek(8), 2);
      expect(gestationWeek(14), 2);
      expect(gestationWeek(15), 3);
      expect(gestationWeek(98), 14);
      expect(gestationWeek(114), 17);
    });
  });

  // Regression: the Vaccination gestation summary used its own
  // `(day / 7).ceil()` and showed "Week 0" on Day 0, while the Health Risk
  // Assessment card (shared `gestationWeek`) showed "Week 1".
  group('computeGestationInfo agrees with the shared gestationWeek', () {
    const today = '2026-10-07';

    test('Day 0 (bred today) is Week 1', () {
      final info =
          computeGestationInfo(_breeding(breedingDate: today), false, today);
      expect(info.gestationDay, 0);
      expect(info.gestationWeek, 1);
    });

    test('a future breeding date clamps to Day 0 / Week 1', () {
      final info = computeGestationInfo(
          _breeding(breedingDate: '2026-10-14'), false, today);
      expect(info.gestationDay, 0);
      expect(info.gestationWeek, 1);
    });

    test('every day of the cycle (and past it) matches gestationWeek', () {
      for (var day = 0; day <= 130; day++) {
        final info = computeGestationInfo(
          _breeding(breedingDate: vaxAddDays(today, -day)),
          false,
          today,
        );
        expect(info.gestationDay, day, reason: 'day $day');
        expect(info.gestationWeek, gestationWeek(day), reason: 'day $day');
      }
    });

    test('history cycles use the same week numbering', () {
      final info = computeGestationInfo(
          _breeding(breedingDate: today), true, today);
      expect(info.gestationWeek, 1);
    });
  });
}
