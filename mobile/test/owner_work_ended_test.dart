// Bred again while nursing: her own leftover care stays on Tasks until her
// litter's weaning, as "ended" (only to Record as done); her piglets' care
// stays open; after weaning, the leftovers leave Tasks. Same as Web.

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

VaccinationRecord _plan(String id, String type, String key) => VaccinationRecord.fromJson({
      'id': id,
      'sowId': 's1',
      'breedingId': 'bL',
      'type': type,
      'name': id,
      'category': VaccinationRecord.categoryVaccine,
      'timingKey': key,
      'scheduledDate': vaxAddDays(_today, -3),
      'completed': false,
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
  test("before weaning: her own leftover is ended; her piglets' care is open (overdue)", () {
    final work = ownerPlanWork(
      [_plan('own', VaccinationRecord.typeSow, '2w-af'), _plan('pig', VaccinationRecord.typePiglet, 'd21')],
      [_sow],
      [_litter(20), _rebred],
      _today,
    );
    expect(work.firstWhere((w) => w.id == 'plan-own').state, WorkState.ended);
    expect(work.firstWhere((w) => w.id == 'plan-pig').state, WorkState.overdue);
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
