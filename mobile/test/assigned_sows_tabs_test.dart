// A caretaker's Assigned Sows (Caretaker card, Caretaker Details): the same
// four groups as Sows & Boars, from each sow's breeding records.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/widgets/assigned_sows_tabs.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/vaccination_timeline.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

Sow _sow(String id, String tagId) => Sow.fromJson({
      'id': id,
      'tagId': tagId,
      'breed': 'Landrace',
      'weight': '',
      'status': 'Open',
      'notes': '',
      'archived': false,
      'ownerId': 'owner-1',
    });

Breeding _bred(String sowId, {String status = 'pending', bool completed = false, String? farrowed}) {
  final bred = farrowed != null ? vaxAddDays(farrowed, -114) : vaxAddDays(todayString(), -10);
  return Breeding.fromJson({
    'id': 'b-$sowId',
    'sowId': sowId,
    'sowNumber': sowId,
    'breed': 'Landrace',
    'breedingDate': bred,
    'gestationDays': 114,
    'expectedFarrowingDate': vaxAddDays(bred, 114),
    'boarId': '',
    'notes': '',
    'pregnancyStatus': status,
    'breedingAttempts': const [],
    'completed': completed,
    'farrowingDate': ?farrowed,
    'ownerId': 'owner-1',
  });
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  final sows = [_sow('s1', 'PREGNANT'), _sow('s2', 'WAITING'), _sow('s3', 'NURSING'), _sow('s4', 'FREE')];
  final breedings = [
    _bred('s1', status: 'confirmed'),
    _bred('s2'),
    _bred('s3', status: 'confirmed', completed: true, farrowed: vaxAddDays(todayString(), -5)),
  ];

  test('each sow lands in her group', () {
    final today = todayString();
    expect(assignedSowGroupOf(sows[0], breedings, today), AssignedSowGroup.gestation);
    expect(assignedSowGroupOf(sows[1], breedings, today), AssignedSowGroup.awaiting);
    expect(assignedSowGroupOf(sows[2], breedings, today), AssignedSowGroup.lactating);
    expect(assignedSowGroupOf(sows[3], breedings, today), AssignedSowGroup.open);
  });

  testWidgets('four tabs with counts; each shows only its sows', (tester) async {
    // No SowController here: every sow falls back to her saved status, so
    // this checks the tabs themselves.
    await tester.pumpWidget(ChangeNotifierProvider<AuthController>.value(
      value: fakeAuthController(),
      child: MaterialApp(
        home: Scaffold(body: SingleChildScrollView(child: AssignedSowsTabs(sows: sows))),
      ),
    ));
    await tester.pumpAndSettle();
    expect(find.text('In Gestation (0)'), findsOneWidget);
    expect(find.text('Awaiting Check (0)'), findsOneWidget);
    expect(find.text('After Farrowing (0)'), findsOneWidget);
    expect(find.text('Open (4)'), findsOneWidget);

    await tester.tap(find.byKey(const Key('assignedSowsTab-awaiting')));
    await tester.pumpAndSettle();
    expect(find.text('No assigned sows waiting for a pregnancy check'), findsOneWidget);

    await tester.tap(find.byKey(const Key('assignedSowsTab-open')));
    await tester.pumpAndSettle();
    expect(find.text('FREE'), findsOneWidget);
    expect(find.text('WAITING'), findsOneWidget);
  });

  test('sowStageOrSaved keeps working for a sow with no breedings', () {
    expect(sowStageOrSaved(const [], todayString(), savedInGestation: true), SowStage.gestation);
  });
}
