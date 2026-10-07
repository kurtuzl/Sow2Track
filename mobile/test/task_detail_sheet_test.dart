import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/calendar/widgets/event_detail_sheet.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:provider/provider.dart';

import 'test_helpers/fake_auth.dart';

String _en(String key) => kTranslations['en']![key]!;

Task _task(Map<String, dynamic> overrides) => Task.fromJson({
      'id': 't1',
      'title': 'Check water',
      'description': '',
      'category': 'general',
      'sowId': null,
      'dueDate': '2026-09-01',
      'dueTime': '09:00',
      'completed': false,
      'completedAt': null,
      'ownerId': 'owner-1',
      ...overrides,
    });

/// Opens the Owner's Task Details sheet the same way calendar_screen.dart
/// does, and returns once it's on screen.
Future<void> _open(
  WidgetTester tester,
  Task task, {
  String? assignedCaretakerName,
  VoidCallback? onMarkDone,
  VoidCallback? onUndo,
}) async {
  await tester.pumpWidget(
    ChangeNotifierProvider<AuthController>.value(
      value: fakeAuthController(),
      child: MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () => openTaskDetailSheet(
                context,
                task: task,
                assignedCaretakerName: assignedCaretakerName,
                onEdit: () {},
                onMarkDone: onMarkDone,
                onUndo: onUndo,
              ),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    ),
  );
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
}

/// The value shown in the info box headed [heading].
Finder _box(String heading, String value) => find.descendant(
      of: find.ancestor(of: find.text(heading), matching: find.byType(Container)).first,
      matching: find.text(value),
    );

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('caretaker-created, still assigned to them: only "Created By"',
      (tester) async {
    await _open(
      tester,
      _task({
        'assignedTo': 'c1',
        'createdBy': 'uid-juan',
        'createdByRole': 'caretaker',
        'createdByName': 'Juan',
      }),
      assignedCaretakerName: 'Juan',
      onMarkDone: () {},
    );

    expect(_box(_en('createdByHeading'), 'Juan'), findsOneWidget);
    expect(find.text(_en('assignedToHeading')), findsNothing);
    expect(find.text(_en('completedByHeading')), findsNothing);
    expect(find.text(_en('markDone')), findsOneWidget);
  });

  testWidgets('caretaker-created, reassigned to someone else: both "Created By" and "Assigned To"',
      (tester) async {
    await _open(
      tester,
      _task({
        'assignedTo': 'c1',
        'createdBy': 'uid-ana',
        'createdByRole': 'caretaker',
        'createdByName': 'Ana',
      }),
      assignedCaretakerName: 'Juan',
      onMarkDone: () {},
    );

    expect(_box(_en('createdByHeading'), 'Ana'), findsOneWidget);
    expect(_box(_en('assignedToHeading'), 'Juan'), findsOneWidget);
  });

  testWidgets('description and completion notes are separate sections; empty ones are hidden',
      (tester) async {
    await _open(
      tester,
      _task({
        'description': 'Use the 5 ml dose.',
        'assignedTo': 'c1',
        'createdByRole': 'owner',
        'completed': true,
        'completedAt': '2026-09-01T08:00:00.000Z',
        'completedBy': 'uid-juan',
        'completedByRole': 'caretaker',
        'completedByName': 'Juan',
        'completionNotes': 'All piglets done.',
      }),
      assignedCaretakerName: 'Juan',
    );

    expect(_box(_en('descriptionLabel'), 'Use the 5 ml dose.'), findsOneWidget);
    expect(_box(_en('completionNotesLabel'), 'All piglets done.'), findsOneWidget);
    // No related sow and no Created By (Owner-created) — nothing empty shown.
    expect(find.text(_en('relatedSow')), findsNothing);
    expect(find.text(_en('createdByHeading')), findsNothing);
  });

  testWidgets('a task with no description shows no Description section', (tester) async {
    await _open(tester, _task({}), onMarkDone: () {});

    expect(find.text(_en('descriptionLabel')), findsNothing);
    expect(find.text(_en('completionNotesLabel')), findsNothing);
    expect(find.text(_en('assignedToHeading')), findsNothing);
  });

  testWidgets('Owner-created assigned task: no "Created By" box', (tester) async {
    await _open(
      tester,
      _task({'assignedTo': 'c1', 'createdBy': 'owner-1', 'createdByRole': 'owner'}),
      assignedCaretakerName: 'Juan',
      onMarkDone: () {},
    );

    expect(find.text(_en('createdByHeading')), findsNothing);
    expect(_box(_en('assignedToHeading'), 'Juan'), findsOneWidget);
  });

  testWidgets('Owner-completed caretaker task keeps "Assigned To" and shows "Completed By: You"',
      (tester) async {
    await _open(
      tester,
      _task({
        'assignedTo': 'c1',
        'createdByRole': 'owner',
        'completed': true,
        'completedAt': '2026-09-01T08:00:00.000Z',
        'completedByRole': 'owner',
        'completedByName': 'Kurt',
      }),
      assignedCaretakerName: 'Juan',
      onUndo: () {},
    );

    expect(_box(_en('assignedToHeading'), 'Juan'), findsOneWidget);
    expect(_box(_en('completedByHeading'), _en('youLabel')), findsOneWidget);
    expect(find.text(_en('reopenTaskButton')), findsOneWidget);
  });

  testWidgets('caretaker-completed task names the caretaker as completer', (tester) async {
    await _open(
      tester,
      _task({
        'assignedTo': 'c1',
        'completed': true,
        'completedAt': '2026-09-01T08:00:00.000Z',
        'completedBy': 'uid-juan',
        'completedByRole': 'caretaker',
        'completedByName': 'Juan',
      }),
      assignedCaretakerName: 'Juan',
    );

    expect(_box(_en('completedByHeading'), 'Juan'), findsOneWidget);
    expect(find.text(_en('reopenTaskButton')), findsNothing);
    expect(find.text(_en('markDone')), findsNothing);
  });
}
