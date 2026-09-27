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

  testWidgets('lists only active caretakers as assignable options', (tester) async {
    await _pump(tester, [
      _caretaker('c-active', 'Active Maria', 'active'),
      _caretaker('c-pending', 'Pending Juan', 'pending'),
      _caretaker('c-declined', 'Declined Ana', 'declined'),
    ]);

    await tester.tap(find.byType(DropdownButtonFormField<String?>));
    await tester.pumpAndSettle();

    expect(find.text('Active Maria'), findsOneWidget);
    expect(find.text('Pending Juan'), findsNothing);
    expect(find.text('Declined Ana'), findsNothing);
  });

  testWidgets('shows only "Unassigned" when there are no active caretakers', (tester) async {
    await _pump(tester, [
      _caretaker('c-pending', 'Pending Juan', 'pending'),
      _caretaker('c-declined', 'Declined Ana', 'declined'),
    ]);

    await tester.tap(find.byType(DropdownButtonFormField<String?>));
    await tester.pumpAndSettle();

    expect(find.text('Pending Juan'), findsNothing);
    expect(find.text('Declined Ana'), findsNothing);
  });

  testWidgets(
      'keeps an existing pending assignee visible as the current selection, '
      'but not choosable elsewhere as a new one', (tester) async {
    final caretakers = [
      _caretaker('c-active', 'Active Maria', 'active'),
      _caretaker('c-pending', 'Pending Juan', 'pending'),
    ];
    await _pump(tester, caretakers, value: 'c-pending');

    // Still shown as the current selection, collapsed in the closed field.
    expect(find.text('Pending Juan'), findsOneWidget);

    // Opening the menu shows it once as a menu entry (plus the closed
    // field's own label underneath) alongside the active caretaker — never
    // duplicated as if it were a separately re-addable option.
    await tester.tap(find.byType(DropdownButtonFormField<String?>));
    await tester.pumpAndSettle();

    expect(find.text('Pending Juan'), findsNWidgets(2));
    expect(find.text('Active Maria'), findsOneWidget);
  });
}
