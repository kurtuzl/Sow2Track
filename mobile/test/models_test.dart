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
  });
}
