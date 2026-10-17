// Caretaker Tasks card — same Figma design as the Owner card: Overdue (red),
// Due Today (amber), Completed (green, no fade), Upcoming (neutral), the
// readable due line (date / Today / Tomorrow + time + relative hint), the completed card's notes box +
// completed-by row, the teal "Assigned by" chip, and its Farm Task chip.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/shared/widgets/lucide_icons.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/tasks/widgets/caretaker_task_card.dart';
import 'package:mobile/core/app_colors.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

Task _task(
  String id,
  String dueDate, {
  bool completed = false,
  String category = 'general',
  String? notes,
  String? createdBy = 'owner-uid',
  String? completedBy,
  String? title,
  String description = '',
}) =>
    Task.fromJson({
      'id': id,
      'title': title ?? 'Task $id',
      'description': description,
      'category': category,
      'sowId': null,
      'dueDate': dueDate,
      'dueTime': '09:00',
      'completed': completed,
      'completedAt': completed ? '2026-10-08T01:00:00.000Z' : null,
      'completedBy': completedBy,
      'completedByName': completed ? 'Maria' : null,
      'completedByRole': completed ? 'caretaker' : null,
      'completionNotes': notes,
      'ownerId': 'owner-1',
      'assignedTo': 'c1',
      'createdBy': createdBy,
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

Future<void> _pump(WidgetTester tester, Task task, {bool overdue = false}) async {
  await tester.pumpWidget(
    ChangeNotifierProvider<AuthController>.value(
      value: fakeAuthController(),
      child: MaterialApp(
        home: Scaffold(
          body: CaretakerTaskCard(
            task: task,
            sow: null,
            ownerName: 'Kurt',
            currentUid: 'ct-uid',
            overdue: overdue,
            busy: false,
            onToggle: () {},
          ),
        ),
      ),
    ),
  );
}

Finder _card(String id) => find.byKey(Key('caretakerTaskCard-$id'));
BoxDecoration _deco(WidgetTester tester, String id) => tester.widget<Container>(_card(id)).decoration! as BoxDecoration;
Color _border(WidgetTester tester, String id) => (_deco(tester, id).border! as Border).top.color;
Text _dueDate(WidgetTester tester) => tester.widget<Text>(find.byKey(const Key('taskDueDate')));

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('Overdue: red card, an Overdue pill; the date stays calm', (tester) async {
    await _pump(tester, _task('over', '2000-01-01'), overdue: true);
    expect(_border(tester, 'over'), AppColors.red200);
    expect(_dueDate(tester).data, 'Jan 1, 2000');
    expect(find.descendant(of: find.byKey(const Key('statusPill')), matching: find.text('Overdue')), findsOneWidget);
    expect(_dueDate(tester).style!.color, AppColors.neutral500);
  });

  testWidgets('Due Today: amber card and a Due Today pill', (tester) async {
    await _pump(tester, _task('today', todayString()));
    expect(_border(tester, 'today'), AppColors.amber200);
    expect(_dueDate(tester).data, 'Today');
    expect(find.descendant(of: find.byKey(const Key('statusPill')), matching: find.text('Due Today')), findsOneWidget);
  });

  testWidgets('Upcoming: neutral white card, no status pill; a Farm Task chip, teal Assigned-by chip', (tester) async {
    await _pump(tester, _task('later', '2099-01-01'));
    expect(_border(tester, 'later'), AppColors.neutral200);
    expect(_deco(tester, 'later').color, AppColors.white);
    expect(_dueDate(tester).data, 'Jan 1, 2099');
    expect(_dueDate(tester).style!.color, AppColors.neutral500);
    expect(find.byKey(const Key('statusPill')), findsNothing);
    expect(find.text('Farm Task'), findsOneWidget);
    expect(find.text('Assigned by Kurt'), findsOneWidget);
    expect(find.byWidgetPredicate((w) => w is LucideIcon && w.glyph == Lucide.user), findsOneWidget);
  });

  testWidgets('an old Cleaning task reads as Farm Task', (tester) async {
    await _pump(tester, _task('clean', '2099-01-01', category: 'cleaning'));
    expect(find.text('Farm Task'), findsOneWidget);
  });

  testWidgets('Completed: subtle green card (no fade) with the notes box and completed-by row', (tester) async {
    await _pump(tester, _task('done', '2000-01-02', completed: true, notes: 'Pen cleaned.'));
    expect(_border(tester, 'done'), AppColors.emerald100);
    expect(find.ancestor(of: _card('done'), matching: find.byType(Opacity)), findsNothing);
    expect(find.byKey(const Key('taskCompletionNotes')), findsOneWidget);
    expect(find.text('Pen cleaned.'), findsOneWidget);
    expect(find.textContaining('Completed by Maria'), findsOneWidget);
    // Completed: the plain date, no relative hint.
    expect(_dueDate(tester).data, 'Jan 2, 2000');
    expect(find.byKey(const Key('taskDueRelative')), findsNothing);
  });

  testWidgets('done by the person looking at it: "Completed by you"', (tester) async {
    await _pump(tester, _task('mine', '2000-01-02', completed: true, completedBy: 'ct-uid'));
    expect(find.textContaining('Completed by you'), findsOneWidget);
    expect(find.textContaining('Completed by Maria'), findsNothing);
  });

  // ── Readable due line ────────────────────────────────────────────────

  String plusDays(int n) {
    final t = parseDate(todayString())!;
    return dateString(DateTime(t.year, t.month, t.day + n));
  }

  String? textOf(WidgetTester tester, String key) {
    final f = find.byKey(Key(key));
    return f.evaluate().isEmpty ? null : tester.widget<Text>(f).data;
  }

  testWidgets('date + time with calendar/clock icons and a 12-hour time', (tester) async {
    await _pump(tester, _task('later', '2099-10-15'));
    expect(textOf(tester, 'taskDueDate'), 'Oct 15, 2099');
    expect(textOf(tester, 'taskDueTime'), '9:00 AM');
    expect(find.byWidgetPredicate((w) => w is LucideIcon && w.glyph == Lucide.calendarDays), findsOneWidget);
    expect(find.byWidgetPredicate((w) => w is LucideIcon && w.glyph == Lucide.clock), findsOneWidget);
  });

  for (final (label, days, date, relative) in [
    ('tomorrow', 1, 'Tomorrow', null),
    ('in 7 days', 7, null, '(in 7 days)'),
    ('6 days ago', -6, null, '(6 days ago)'),
    ('1 day ago', -1, null, '(1 day ago)'),
    ('beyond a month', 60, null, null),
  ]) {
    testWidgets('relative hint: $label', (tester) async {
      await _pump(tester, _task('t', plusDays(days)), overdue: days < 0);
      if (date != null) expect(textOf(tester, 'taskDueDate'), date);
      expect(textOf(tester, 'taskDueRelative'), relative);
    });
  }

  // ── Card hierarchy ───────────────────────────────────────────────────

  testWidgets('hierarchy: title, then the chips, then the due line on its own row', (tester) async {
    await _pump(tester, _task('clean', '2099-01-01', category: 'cleaning'));
    final title = find.text('Task clean');
    final due = find.byKey(const Key('taskDueLine'));
    final chip = find.text('Farm Task');
    expect(tester.getTopLeft(chip).dy, greaterThan(tester.getBottomLeft(title).dy));
    expect(tester.getTopLeft(due).dy, greaterThan(tester.getBottomLeft(chip).dy));
    // The due line is no longer packed into the chip Wrap.
    expect(find.ancestor(of: due, matching: find.byType(Wrap)), findsNothing);
    final t = tester.widget<Text>(title);
    expect(t.maxLines, 2);
    expect(t.style!.fontWeight, FontWeight.w600);
  });

  testWidgets('a plain task still shows its kind (Farm Task) — every card has the same rows', (tester) async {
    await _pump(tester, _task('plain', '2099-01-01', createdBy: 'ct-uid'));
    expect(find.byKey(const Key('kindChip')), findsOneWidget);
    expect(find.text('Farm Task'), findsOneWidget);
  });

  testWidgets('long titles and descriptions stay compact at phone width', (tester) async {
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 2.625;
    addTearDown(tester.view.reset);
    final long = _task(
      'long',
      plusDays(-3),
      category: 'feeding',
      title: 'Very long task title ' * 8,
      description: 'A long description that keeps going ' * 10,
    );
    await _pump(tester, long, overdue: true);
    expect(tester.takeException(), isNull);
    final desc = tester.widget<Text>(find.textContaining('A long description'));
    expect(desc.maxLines, 2);
    expect(desc.overflow, TextOverflow.ellipsis);
  });
}
