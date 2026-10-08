// "Assessed By" from the viewer's point of view — Owner: You / Caretaker ·
// name; Caretaker: You / Owner · name.

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/sow_condition/assessed_by.dart';

HealthAssessment _by(String uid, String name) => HealthAssessment.fromJson({
      'id': 'a1',
      'breedingId': 'b1',
      'sowId': 's1',
      'sowNumber': 'AYUNS',
      'assessmentDate': '2026-10-08',
      'riskLevel': 'low',
      'submittedBy': uid,
      'submittedByName': name,
      'ownerId': 'owner-uid',
    });

void main() {
  final byOwner = _by('owner-uid', 'Kurt');
  final byCaretaker = _by('ct-uid', 'Maria');

  test('Owner viewing: own → You; a caretaker\'s → Caretaker · name', () {
    expect(assessedByParts(byOwner, 'owner-uid'), (key: 'assessedByYou', name: ''));
    expect(assessedByParts(byCaretaker, 'owner-uid'), (key: 'assessedByCaretaker', name: 'Maria'));
  });

  test('Caretaker viewing: own → You; the owner\'s → Owner · name', () {
    expect(assessedByParts(byCaretaker, 'ct-uid'), (key: 'assessedByYou', name: ''));
    expect(assessedByParts(byOwner, 'ct-uid'), (key: 'assessedByOwner', name: 'Kurt'));
  });

  test('another caretaker\'s → Caretaker · name; missing name → —', () {
    expect(assessedByParts(byCaretaker, 'other-ct'), (key: 'assessedByCaretaker', name: 'Maria'));
    expect(assessedByParts(_by('ct-uid', ''), 'owner-uid'), (key: 'assessedByCaretaker', name: '—'));
  });
}
