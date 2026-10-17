// What a corrected breeding / farrowing date changes — shown on the edit form
// before saving. Same rules as the server and Web.

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/edit_consequences.dart';
import 'package:mobile/core/pregnancy_check.dart';
import 'package:mobile/core/vaccination_timeline.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/vaccination_record.dart';

final today = todayString();
String plus(int n) => vaxAddDays(today, n);

Breeding breeding([Map<String, dynamic> over = const {}]) => Breeding.fromJson({
  'id': 'b1',
  'sowId': 's1',
  'sowNumber': 'S',
  'breedingDate': plus(-30),
  'gestationDays': 114,
  'expectedFarrowingDate': plus(84),
  'pregnancyStatus': 'confirmed',
  'completed': false,
  ...over,
});

VaccinationRecord rec([Map<String, dynamic> over = const {}]) =>
    VaccinationRecord.fromJson({
      'id': 'r',
      'breedingId': 'b1',
      'sowId': 's1',
      'type': 'sow',
      'name': 'PRRS',
      'timingKey': '2w-bf',
      'scheduledDate': plus(70),
      'completed': false,
      ...over,
    });

void main() {
  group('breedingEditPreview', () {
    test('3 days earlier: farrowing, plans, tasks and heat check tasks move; nothing to warn', () {
      final p = breedingEditPreview(
        breeding: breeding(),
        newBreedingDate: plus(-33),
        records: [
          rec(),
          rec({
            'id': 'r2',
            'task': {
              'id': 't',
              'completed': false,
              'assignedTo': 'u',
              'assigneeName': 'Ana',
            },
          }),
        ],
        checks: const [],
        openHeatTasks: [
          OpenHeatTask(taskId: 'h', sowId: 's1', dueDate: plus(1)),
        ],
        today: today,
      )!;
      expect(p.days, -3);
      expect(p.efdTo, plus(81));
      expect(p.plansMoving, 2);
      expect(p.tasksMoving, 1);
      expect(p.heatTasksMoving, 1);
      expect(p.warns, isFalse);
    });

    test('warns: a plan pushed into the past, a recorded heat check changing its day', () {
      final p = breedingEditPreview(
        breeding: breeding(),
        newBreedingDate: plus(-40),
        records: [
          rec({'scheduledDate': plus(5)}),
        ],
        checks: [
          PregnancyCheck(
            id: 'c',
            breedingId: 'b1',
            sowId: 's1',
            attemptDate: plus(-30),
            checkDate: plus(-10),
            day: 20,
            method: 'boar',
            result: 'no-heat',
          ),
        ],
        openHeatTasks: const [],
        today: today,
      )!;
      expect(p.pastPlans.single.date, plus(-5));
      expect(p.checkDays, [
        30,
      ]); // bred 10 days earlier: that check was on Day 30
      expect(p.warns, isTrue);
    });

    test('same date: nothing to show', () {
      expect(
        breedingEditPreview(
          breeding: breeding(),
          newBreedingDate: plus(-30),
          records: const [],
          checks: const [],
          openHeatTasks: const [],
          today: today,
        ),
        isNull,
      );
    });
  });

  group('farrowingEditPreview', () {
    final farrowed = breeding({
      'completed': true,
      'farrowingDate': plus(-10),
      'expectedFarrowingDate': plus(-10),
    });

    test(
      'weaning and litter care move; done care before the new date is flagged',
      () {
        final p = farrowingEditPreview(
          breeding: farrowed,
          newFarrowingDate: plus(-8),
          records: [
            rec({
              'type': 'piglet',
              'timingKey': 'd14',
              'scheduledDate': plus(4),
            }),
            rec({
              'id': 'd',
              'type': 'piglet',
              'timingKey': 'd3',
              'completed': true,
              'completedDate': plus(-9),
            }),
          ],
          today: today,
        )!;
        // Her planned weaning (30 days after) moves with it.
        expect(p.weaningTo, plus(22));
        expect(p.plansMoving, 1);
        expect(p.doneBefore, 1);
        expect(p.warns, isTrue);
      },
    );

    test('her next breeding: the farrowing date must be before it', () {
      expect(
        nextBreedingAfter([
          farrowed,
          breeding({'id': 'b2', 'breedingDate': plus(-2)}),
        ], farrowed),
        plus(-2),
      );
      expect(nextBreedingAfter([farrowed], farrowed), isNull);
    });
  });
}
