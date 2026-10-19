// Issue 11C — Mobile task assignment dropdown. Only ACTIVE caretakers may be
// selected; pending and declined caretakers must not appear as options.
//
// Issue 11F — editing a task already assigned to a now-inactive caretaker
// must keep showing that caretaker as the current selection, without making
// them (or any other inactive caretaker) choosable as a NEW assignment.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/models/caretaker.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/tasks/widgets/task_form_fields.dart';

import 'test_helpers/fake_auth.dart';
import 'test_helpers/lucide_finder.dart';
import 'package:mobile/shared/widgets/lucide_icons.dart';

Caretaker _caretaker(String id, String name, String status) => Caretaker.fromJson({
      'id': id,
      'ownerId': 'owner-1',
      'email': '$name@farm.com',
      'name': name,
      'status': status,
      'farrowingAccess': false,
      'invitedAt': '2026-01-01T00:00:00.000Z',
      'joinedAt': status == 'active' ? '2026-01-02T00:00:00.000Z' : null,
      'farmId': 'farm-1',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

Future<void> _pump(
  WidgetTester tester,
  List<Caretaker> caretakers, {
  String? value,
}) {
  return tester.pumpWidget(
    ChangeNotifierProvider<AuthController>.value(
      value: fakeAuthController(),
      child: MaterialApp(
        home: Scaffold(
          body: CaretakerAssigneeDropdown(
            caretakers: caretakers,
            value: value,
            onChanged: (_) {},
          ),
        ),
      ),
    ),
  );
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  // "Who will do it?" — Me plus active caretakers, as buttons.
  testWidgets('lists Me and only active caretakers as buttons', (tester) async {
    await _pump(tester, [
      _caretaker('c-active', 'Active Maria', 'active'),
      _caretaker('c-pending', 'Pending Juan', 'pending'),
      _caretaker('c-declined', 'Declined Ana', 'declined'),
    ]);
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('who-me')), findsOneWidget);
    expect(find.text('Me (Owner)'), findsOneWidget);
    expect(find.text('Active Maria'), findsOneWidget);
    expect(find.text('Pending Juan'), findsNothing);
    expect(find.text('Declined Ana'), findsNothing);
  });

  testWidgets('shows only "Me" when there are no active caretakers', (tester) async {
    await _pump(tester, [
      _caretaker('c-pending', 'Pending Juan', 'pending'),
      _caretaker('c-declined', 'Declined Ana', 'declined'),
    ]);
    await tester.pumpAndSettle();

    expect(find.text('Me (Owner)'), findsOneWidget);
    expect(find.text('Pending Juan'), findsNothing);
    expect(find.text('Declined Ana'), findsNothing);
  });

  testWidgets('keeps an existing pending assignee shown (selected), once', (tester) async {
    await _pump(tester, [
      _caretaker('c-active', 'Active Maria', 'active'),
      _caretaker('c-pending', 'Pending Juan', 'pending'),
    ], value: 'c-pending');
    await tester.pumpAndSettle();

    expect(find.text('Pending Juan'), findsOneWidget);
    expect(find.text('Active Maria'), findsOneWidget);
    expect(find.descendant(of: find.byKey(const Key('who-c-pending')), matching: findLucide(Lucide.circleDot)),
        findsOneWidget);
  });

  testWidgets('many caretakers: the same list going down, Me first, with a search box', (tester) async {
    await _pump(tester, [for (var i = 0; i < 6; i++) _caretaker('c$i', 'Care $i', 'active')]);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('whoSearch')), findsOneWidget);
    expect(find.byKey(const Key('who-me')), findsOneWidget);
    expect(find.byKey(const Key('who-c5')), findsOneWidget);
    await tester.enterText(find.byKey(const Key('whoSearch')), 'Care 3');
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('who-me')), findsOneWidget); // Me stays
    expect(find.byKey(const Key('who-c3')), findsOneWidget);
    expect(find.byKey(const Key('who-c5')), findsNothing);
  });
}
