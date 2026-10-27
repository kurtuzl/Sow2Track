// Bred again while nursing: a litter's care belongs to the litter, not the
// cycle — hers and the piglets' stay on Tasks, open, until weaning. Flushing
// isn't needed (she's bred). Once its Weaning is marked done, what's left is
// "ended" (only to Record as done); after weaning, the leftovers leave Tasks.
// Same as Web.

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/owner_work.dart';
import 'package:mobile/core/vaccination_timeline.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/vaccination_record.dart';

final _today = todayString();

Breeding _litter(int daysAgo) => Breeding.fromJson({
      'id': 'bL',
      'sowId': 's1',
      'sowNumber': 'YEANR',
      'breed': 'Landrace',
      'breedingDate': vaxAddDays(_today, -114 - daysAgo),
      'gestationDays': 114,
      'expectedFarrowingDate': vaxAddDays(_today, -daysAgo),
      'farrowingDate': vaxAddDays(_today, -daysAgo),
      'boarId': 'BR-1',
      'notes': '',
      'pregnancyStatus': 'confirmed',
      'breedingAttempts': const [],
      'completed': true,
      'ownerId': 'o1',
    });

final _rebred = Breeding.fromJson({
  'id': 'bN',
  'sowId': 's1',
  'sowNumber': 'YEANR',
  'breed': 'Landrace',
  'breedingDate': vaxAddDays(_today, -2),
  'gestationDays': 114,
  'expectedFarrowingDate': vaxAddDays(_today, 112),
  'boarId': 'BR-1',
  'notes': '',
  'pregnancyStatus': 'pending',
  'breedingAttempts': const [],
  'completed': false,
  'ownerId': 'o1',
});

VaccinationRecord _plan(
  String id,
  String type,
  String key, {
  String category = VaccinationRecord.categoryVaccine,
  bool completed = false,
  String? notNeededReason,
}) => VaccinationRecord.fromJson({
      'id': id,
      'sowId': 's1',
      'breedingId': 'bL',
      'type': type,
      'name': id,
      'category': category,
      'timingKey': key,
      'scheduledDate': vaxAddDays(_today, -3),
      'completed': completed,
      if (completed) 'completedDate': _today,
      'notNeededReason': ?notNeededReason,
    });

final _sow = Sow.fromJson({
  'id': 's1',
  'tagId': 'YEANR',
  'breed': 'Landrace',
  'weight': '',
  'status': 'Open',
  'notes': '',
  'archived': false,
  'ownerId': 'o1',
});

void main() {
  test("before weaning: her own after-farrowing care and her piglets' care are both open (overdue)", () {
    final work = ownerPlanWork(
      [_plan('own', VaccinationRecord.typeSow, '2w-af'), _plan('pig', VaccinationRecord.typePiglet, 'd21')],
      [_sow],
      [_litter(20), _rebred],
      _today,
    );
    expect(work.firstWhere((w) => w.id == 'plan-own').state, WorkState.overdue);
    expect(work.firstWhere((w) => w.id == 'plan-own').writable, isTrue);
    expect(work.firstWhere((w) => w.id == 'plan-pig').state, WorkState.overdue);
  });

  test('Flushing: not needed once she is bred — not on Tasks', () {
    final work = ownerPlanWork(
      [_plan('flush', VaccinationRecord.typeSow, '35d-af', category: VaccinationRecord.categoryPractice)],
      [_sow],
      [_litter(20), _rebred],
      _today,
    );
    expect(work, isEmpty);
  });

  test("Weaning marked done: her litter's care still goes on until Day 37 (weaned piglets still get their shots)", () {
    final work = ownerPlanWork(
      [
        _plan('Weaning', VaccinationRecord.typeSow, '30d-af', category: VaccinationRecord.categoryPractice, completed: true),
        _plan('own', VaccinationRecord.typeSow, '2w-af'),
        _plan('pig', VaccinationRecord.typePiglet, 'd21'),
      ],
      [_sow],
      [_litter(20), _rebred],
      _today,
    );
    expect(work.firstWhere((w) => w.id == 'plan-own').writable, isTrue);
    expect(work.firstWhere((w) => w.id == 'plan-pig').writable, isTrue);
  });

  test('a plan that is not needed any more (piglets sold…) is never on Tasks', () {
    final work = ownerPlanWork(
      [_plan('pig', VaccinationRecord.typePiglet, 'd21', notNeededReason: 'piglets-sold')],
      [_sow],
      [_litter(20), _rebred],
      _today,
    );
    expect(work, isEmpty);
  });

  test('after weaning: both leave Tasks', () {
    final work = ownerPlanWork(
      [_plan('own', VaccinationRecord.typeSow, '2w-af'), _plan('pig', VaccinationRecord.typePiglet, 'd21')],
      [_sow],
      [_litter(40), _rebred],
      _today,
    );
    expect(work, isEmpty);
  });
}
