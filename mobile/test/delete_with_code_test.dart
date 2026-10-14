// Deleting something with records (a sow, a boar, a cycle): the warning says
// what will be erased, Archive instead is offered, and "Delete forever" only
// works after typing the code shown. Cycle cards show a visible "Delete
// cycle" for the Owner. Same as Web.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/models/breeding.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/shared/widgets/delete_with_code_dialog.dart';
import 'package:mobile/sow/widgets/reproductive_history.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

Widget _withAuth(Widget app) =>
    ChangeNotifierProvider<AuthController>.value(value: fakeAuthController(), child: app);

Future<DeleteChoice?> Function() _openDialog(WidgetTester tester, {bool canArchiveInstead = true}) {
  DeleteChoice? result;
  var done = false;
  return () async {
    await tester.pumpWidget(_withAuth(MaterialApp(
      home: Scaffold(
        body: Builder(
          builder: (context) => TextButton(
            onPressed: () async {
              result = await showDeleteWithCodeDialog(
                context,
                title: 'Delete BELLA and all her records?',
                intro: 'These will be erased forever:',
                items: const ['Breedings: 10 (9 farrowed)', 'Health checks: 4'],
                notes: const ["She's pregnant (Day 62)."],
                hint: "This can't be undone.",
                canArchiveInstead: canArchiveInstead,
              );
              done = true;
            },
            child: const Text('open'),
          ),
        ),
      ),
    )));
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    return done ? result : null;
  };
}

Breeding _cycle(String id, String bred) => Breeding.fromJson({
      'id': id,
      'sowId': 's1',
      'sowNumber': 'BELLA',
      'breed': 'Landrace',
      'breedingDate': bred,
      'gestationDays': 114,
      'expectedFarrowingDate': bred,
      'boarId': '',
      'notes': '',
      'pregnancyStatus': 'confirmed',
      'breedingAttempts': const [],
      'completed': true,
      'farrowingDate': bred,
      'totalBorn': 12,
      'bornAlive': 12,
      'stillborn': 0,
      'mummified': 0,
      'ownerId': 'owner-1',
    });

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('lists what will be erased; Delete forever waits for the right code', (tester) async {
    await _openDialog(tester)();
    expect(find.text('Delete BELLA and all her records?'), findsOneWidget);
    expect(find.byKey(const Key('deleteItem')), findsNWidgets(2));
    expect(find.byKey(const Key('deleteNote')), findsOneWidget);

    ElevatedButton confirm() => tester.widget(find.byKey(const Key('deleteWithCodeConfirm')));
    expect(confirm().onPressed, isNull);

    await tester.enterText(find.byKey(const Key('deleteCodeInput')), 'WRONG1');
    await tester.pump();
    expect(confirm().onPressed, isNull);

    final code = tester.widget<Text>(find.byKey(const Key('deleteCode'))).data!;
    await tester.enterText(find.byKey(const Key('deleteCodeInput')), code.toLowerCase());
    await tester.pump();
    expect(confirm().onPressed, isNotNull);
    await tester.tap(find.byKey(const Key('deleteWithCodeConfirm')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('deleteWithCode')), findsNothing);
  });

  testWidgets('Archive instead closes it with that choice; not offered when already archived', (tester) async {
    DeleteChoice? choice;
    await tester.pumpWidget(_withAuth(MaterialApp(
      home: Scaffold(
        body: Builder(
          builder: (context) => Column(children: [
            TextButton(
              onPressed: () async => choice = await showDeleteWithCodeDialog(
                context,
                title: 't',
                hint: 'h',
                canArchiveInstead: true,
              ),
              child: const Text('with'),
            ),
            TextButton(
              onPressed: () async => choice = await showDeleteWithCodeDialog(context, title: 't', hint: 'h'),
              child: const Text('without'),
            ),
          ]),
        ),
      ),
    )));
    await tester.tap(find.text('with'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('archiveInstead')));
    await tester.pumpAndSettle();
    expect(choice, DeleteChoice.archiveInstead);

    await tester.tap(find.text('without'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('archiveInstead')), findsNothing);
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(choice, DeleteChoice.cancel);
  });

  testWidgets('Reproductive History: Owner sees "Delete cycle" on every cycle; Caretaker does not', (tester) async {
    (Breeding, int)? deleting;
    Future<void> pump({bool owner = true}) async {
      await tester.pumpWidget(ChangeNotifierProvider<AuthController>.value(
        value: fakeAuthController(),
        child: MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: ReproductiveHistory(
                breedings: [_cycle('old', '2025-01-01'), _cycle('new', '2026-05-01')],
                dayOf: (_) => 0,
                progressOf: (_) => 0,
                onViewAssessments: (_, _) {},
                onDeleteCycle: owner ? (b, n) => deleting = (b, n) : null,
              ),
            ),
          ),
        ),
      ));
      await tester.pumpAndSettle();
    }

    await pump();
    expect(find.byKey(const Key('deleteCycle-old')), findsOneWidget);
    expect(find.byKey(const Key('deleteCycle-new')), findsOneWidget);
    await tester.ensureVisible(find.byKey(const Key('deleteCycle-old')));
    await tester.tap(find.byKey(const Key('deleteCycle-old')));
    expect(deleting?.$1.id, 'old');
    expect(deleting?.$2, 1);

    await pump(owner: false);
    expect(find.byKey(const Key('deleteCycle-old')), findsNothing);
  });

  test('SowDeleteImpact: empty only when nothing would be erased', () {
    expect(SowDeleteImpact.fromJson(const {}).isEmpty, isTrue);
    expect(SowDeleteImpact.fromJson(const {'careRecords': 1}).isEmpty, isFalse);
    expect(SowDeleteImpact.fromJson(const {'breedings': 10, 'farrowings': 9}).farrowings, 9);
  });
}
