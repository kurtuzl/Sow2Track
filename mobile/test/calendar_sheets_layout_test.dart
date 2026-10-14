// Calendar sheets share one layout (same as Web): the sheet title says who
// (her, else the item), then "Category · name", then the when + status strip,
// then the details list, then the buttons — task, care plan and heat check.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/calendar/widgets/event_detail_sheet.dart';
import 'package:mobile/calendar/widgets/heat_window_sheet.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/heat_calendar.dart';
import 'package:mobile/core/pregnancy_check.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/models/vaccination_record.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<void> _open(WidgetTester tester, void Function(BuildContext) open) async {
  await tester.pumpWidget(ChangeNotifierProvider<AuthController>.value(
    value: fakeAuthController(),
    child: MaterialApp(
      home: Builder(
        builder: (context) => Scaffold(
          body: TextButton(onPressed: () => open(context), child: const Text('open')),
        ),
      ),
    ),
  ));
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
}

void _expectSameLayout(WidgetTester tester, {required String who, required String whatContains}) {
  expect(find.text(who), findsWidgets); // the sheet's title
  expect(find.byKey(const Key('calDetailWhat')), findsOneWidget);
  expect(tester.widget<Text>(find.byKey(const Key('calDetailWhat'))).data, contains(whatContains));
  expect(find.byKey(const Key('calDetailWhen')), findsOneWidget);
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  final sow = Sow.fromJson({'id': 's1', 'tagId': 'AUG 31', 'breed': 'Landrace', 'status': 'In Gestation'});

  testWidgets('task: her name on top, "Category · task", then when + status', (tester) async {
    final task = Task.fromJson({
      'id': 't1',
      'title': 'Deworm',
      'description': '',
      'category': 'general',
      'sowId': 's1',
      'dueDate': todayString(),
      'dueTime': '09:00',
      'completed': false,
      'ownerId': 'owner-1',
    });
    await _open(tester, (c) => openTaskDetailSheet(c, task: task, relatedSow: sow, onEdit: () {}, onMarkDone: () {}));
    _expectSameLayout(tester, who: 'AUG 31', whatContains: 'Deworm');
  });

  testWidgets('care plan: the same layout', (tester) async {
    final plan = VaccinationRecord.fromJson({
      'id': 'v1',
      'sowId': 's1',
      'breedingId': null,
      'type': 'sow',
      'name': 'E. coli Vaccine',
      'category': 'vaccine',
      'scheduledDate': todayString(),
      'completed': false,
    });
    await _open(tester, (c) => openPlanDetailSheet(c, plan: plan, sowLabel: 'AUG 31'));
    _expectSameLayout(tester, who: 'AUG 31', whatContains: 'E. coli Vaccine');
  });

  testWidgets('heat check: the same layout', (tester) async {
    final bred = addCheckDays(todayString(), -20);
    final breeding = Breeding.fromJson({
      'id': 'b1',
      'sowId': 's1',
      'sowNumber': 'AUG 31',
      'breed': 'Landrace',
      'breedingDate': bred,
      'gestationDays': 114,
      'expectedFarrowingDate': addCheckDays(bred, 114),
      'boarId': '',
      'notes': '',
      'pregnancyStatus': 'pending',
      'breedingAttempts': const [],
      'completed': false,
      'ownerId': 'owner-1',
    });
    final heat = heatWindowEntries([breeding], const <PregnancyCheck>[], {}, todayString()).first;
    await _open(
      tester,
      (c) => openHeatWindowSheet(
        c,
        heat: heat,
        breeding: breeding,
        caretakerId: null,
        caretakerName: null,
        checks: const [],
        canRecord: false,
        canAssign: true,
      ),
    );
    _expectSameLayout(tester, who: 'AUG 31', whatContains: '1st heat check');
    // You check her unless you give it to her caretaker.
    expect(find.text('You'), findsOneWidget);
  });
}
