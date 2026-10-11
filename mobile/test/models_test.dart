import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/user_profile.dart';

void main() {
  test('UserProfile.fromJson maps fields and role helpers', () {
    final profile = UserProfile.fromJson({
      'uid': 'abc',
      'email': 'owner@farm.com',
      'displayName': 'Farm Owner',
      'role': 'Owner',
    });

    expect(profile.uid, 'abc');
    expect(profile.isOwner, isTrue);
    expect(profile.isCaretaker, isFalse);
    expect(profile.toJson()['role'], 'Owner');
  });

  test('Sow.fromJson maps the backend serializer shape', () {
    final sow = Sow.fromJson({
      'id': 'sow-1',
      'tagId': 'SW-001',
      'breed': 'Landrace',
      'weight': '180',
      'status': 'In Gestation',
      'notes': '',
      'archived': false,
      'ownerId': 'owner-1',
      'archivedAt': null,
      'createdAt': '2026-08-01T00:00:00.000Z',
    });

    expect(sow.tagId, 'SW-001');
    expect(sow.isInGestation, isTrue);
    expect(sow.createdAt, isNotNull);
    expect(sow.archivedAt, isNull);
  });

  test('Breeding.fromJson parses attempts and litter fields', () {
    final breeding = Breeding.fromJson({
      'id': 'b-1',
      'sowId': 'sow-1',
      'sowNumber': 'SW-001',
      'breed': 'Landrace',
      'breedingDate': '2026-01-08',
      'gestationDays': 114,
      'expectedFarrowingDate': '2026-05-02',
      'boarId': 'BR-101',
      'notes': '',
      'pregnancyStatus': 'confirmed',
      'breedingAttempts': [
        {'date': '2026-01-08', 'boarId': 'BR-101', 'result': 'confirmed'},
      ],
      'completed': false,
      'ownerId': 'owner-1',
      'totalBorn': null,
      'createdAt': '2026-01-08T00:00:00.000Z',
    });

    expect(breeding.gestationDays, 114);
    expect(breeding.isConfirmed, isTrue);
    expect(breeding.breedingAttempts.single.result, 'confirmed');
    expect(breeding.totalBorn, isNull);
    expect(breeding.farrowedBy, isNull);
    expect(breeding.actualGestationDays, isNull);
  });

  test('Breeding.fromJson parses a structured farrowedBy and actualGestationDays',
      () {
    final breeding = Breeding.fromJson({
      'id': 'b-2',
      'sowId': 'sow-1',
      'sowNumber': 'SW-001',
      'breed': 'Landrace',
      'breedingDate': '2026-01-01',
      'gestationDays': 114,
      'expectedFarrowingDate': '2026-04-25',
      'boarId': 'BR-101',
      'notes': '',
      'pregnancyStatus': 'confirmed',
      'breedingAttempts': const [],
      'completed': true,
      'ownerId': 'owner-1',
      'farrowingDate': '2026-04-24',
      'actualGestationDays': 113,
      'farrowedBy': const {
        'role': 'Caretaker',
        'userId': 'caretaker-uid-1',
        'name': 'Maria Santos',
      },
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

    expect(breeding.actualGestationDays, 113);
    expect(breeding.farrowedBy, isNotNull);
    expect(breeding.farrowedBy!.role, 'Caretaker');
    expect(breeding.farrowedBy!.userId, 'caretaker-uid-1');
    expect(breeding.farrowedBy!.name, 'Maria Santos');
  });

  group('Breeding.compareChronology', () {
    Breeding make(
      String id, {
      String breedingDate = '',
      String? createdAt,
      bool completed = false,
    }) =>
        Breeding.fromJson({
          'id': id,
          'sowId': 'sow-1',
          'sowNumber': 'SW-001',
          'breed': '',
          'breedingDate': breedingDate,
          'gestationDays': 114,
          'expectedFarrowingDate': '',
          'boarId': '',
          'notes': '',
          'pregnancyStatus': 'confirmed',
          'breedingAttempts': const [],
          'completed': completed,
          'ownerId': 'owner-1',
          'createdAt': ?createdAt,
        });

    test('orders by breeding date, not by when it was entered', () {
      // An old cycle entered later still lands in the right place.
      final list = [
        make('entered-first', breedingDate: '2026-06-01', createdAt: '2026-06-02T00:00:00.000Z', completed: true),
        make('entered-later', breedingDate: '2026-01-01', createdAt: '2026-09-01T00:00:00.000Z', completed: true),
      ]..sort(Breeding.compareChronology);

      expect(list.map((b) => b.id), ['entered-later', 'entered-first']);
    });

    test('with no dates, falls back to when it was entered', () {
      final list = [
        make('new', createdAt: '2026-06-01T00:00:00.000Z'),
        make('old', createdAt: '2026-01-01T00:00:00.000Z'),
        make('mid', createdAt: '2026-03-01T00:00:00.000Z'),
      ]..sort(Breeding.compareChronology);

      expect(list.map((b) => b.id), ['old', 'mid', 'new']);
    });

    test('the current (unfinished) cycle is always the newest, whatever its breeding date', () {
      // Reported real-data shape: the active cycle carries the OLDEST
      // breeding date but is still the most recent reproductive cycle.
      final list = [
        make(
          'active-newest-cycle',
          breedingDate: '2026-07-15',
          createdAt: '2026-08-30T13:41:00.000Z',
        ),
        make(
          'completed-first-cycle',
          breedingDate: '2026-08-28',
          createdAt: '2026-08-28T12:55:00.000Z',
          completed: true,
        ),
      ]..sort(Breeding.compareChronology);

      expect(list.map((b) => b.id), ['completed-first-cycle', 'active-newest-cycle']);
    });

    test('falls back to breedingDate when createdAt is missing/equal', () {
      final list = [
        make('new', breedingDate: '2026-06-01'),
        make('old', breedingDate: '2026-01-01'),
        make('mid', breedingDate: '2026-03-01'),
      ]..sort(Breeding.compareChronology);

      expect(list.map((b) => b.id), ['old', 'mid', 'new']);
    });

    test('a record with no createdAt sorts earliest', () {
      final list = [
        make('has-created', createdAt: '2026-01-01T00:00:00.000Z'),
        make('no-created'),
      ]..sort(Breeding.compareChronology);

      expect(list.map((b) => b.id), ['no-created', 'has-created']);
    });
  });

}
