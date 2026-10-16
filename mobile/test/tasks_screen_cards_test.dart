// Owner Mobile Tasks — same card design as Web (Figma Make Tasks.tsx):
// Overdue (red), Due Today (amber), Completed (green), Upcoming (neutral),
// the readable due line (date / Today + time + relative hint), the Upcoming
// tab + stat card, and the completed card's notes
// box + completed-by row. "All" never includes completed tasks.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/shared/widgets/lucide_icons.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/app_colors.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/services/caretaker_api.dart';
import 'package:mobile/services/farm_api.dart';
import 'package:mobile/services/notification_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/services/task_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/caretaker_controller.dart';
import 'package:mobile/state/farm_controller.dart';
import 'package:mobile/state/notification_controller.dart';
import 'package:mobile/state/task_controller.dart';
import 'package:mobile/tasks/tasks_screen.dart';

import 'test_helpers/fake_auth.dart';
import 'test_helpers/lucide_finder.dart';

Future<String?> _noToken() async => null;

Task _task(String id, String dueDate, {bool completed = false, String category = 'general', String? notes}) =>
    Task.fromJson({
      'id': id,
      'title': 'Task $id',
      'description': '',
      'category': category,
      'sowId': null,
      'dueDate': dueDate,
      // Today's task: late in the day, so it's still Due Today (not yet Overdue).
      'dueTime': dueDate == todayString() ? '23:59' : '09:00',
      'completed': completed,
      'completedAt': completed ? '2026-10-08T01:00:00.000Z' : null,
      'completedByName': completed ? 'Kurt' : null,
      'completedByRole': completed ? 'owner' : null,
      'completionNotes': notes,
      'ownerId': 'owner-1',
      'assignedTo': null,
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

final _tasks = [
  _task('over', '2000-01-01'),
  _task('today', todayString()),
  _task('later', '2099-01-01', category: 'cleaning'),
  _task('done', '2000-01-02', completed: true, notes: 'Pen cleaned.'),
];

class _FakeTaskApi extends TaskApi {
  _FakeTaskApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Task>> list() async => _tasks;
  @override
  Future<List<Task>> listCaretakerManagement() async => [];
}

class _FakeSowApi extends SowApi {
  _FakeSowApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Sow>> list() async => [];
}

class _FakeCaretakerApi extends CaretakerApi {
  _FakeCaretakerApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Caretaker>> list() async => [];
}

Future<void> _pump(WidgetTester tester) async {
  tester.view.physicalSize = const Size(900, 3000);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final tasks = TaskController(taskApi: _FakeTaskApi(), sowApi: _FakeSowApi());
  await tasks.load();
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<FarmController>.value(
            value: FarmController(farmApi: FarmApi(ApiClient(tokenProvider: _noToken)))),
        ChangeNotifierProvider<NotificationController>.value(
            value: NotificationController(notificationApi: NotificationApi(ApiClient(tokenProvider: _noToken)))),
        ChangeNotifierProvider<TaskController>.value(value: tasks),
        ChangeNotifierProvider<CaretakerController>.value(
            value: CaretakerController(caretakerApi: _FakeCaretakerApi())),
      ],
      child: const MaterialApp(home: TasksScreen()),
    ),
  );
  await tester.pumpAndSettle();
}

Finder _card(String id) => find.byKey(Key('taskCard-$id'));

BoxDecoration _decoration(WidgetTester tester, String id) =>
    tester.widget<Container>(_card(id)).decoration! as BoxDecoration;

Color _border(WidgetTester tester, String id) => (_decoration(tester, id).border! as Border).top.color;

Finder _inCard(String id, String key) => find.descendant(of: _card(id), matching: find.byKey(Key(key)));
Text _dueDateIn(WidgetTester tester, String id) => tester.widget<Text>(_inCard(id, 'taskDueDate'));

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('"All" never includes completed tasks', (tester) async {
    await _pump(tester);
    expect(_card('over'), findsOneWidget);
    expect(_card('today'), findsOneWidget);
    expect(_card('later'), findsOneWidget);
    expect(_card('done'), findsNothing);
  });

  testWidgets('Overdue is red, Due Today is amber, Upcoming is neutral — a status pill beside the title; the date stays calm', (tester) async {
    await _pump(tester);

    expect(_border(tester, 'over'), AppColors.red200);
    expect(_dueDateIn(tester, 'over').data, 'Jan 1, 2000');
    expect(find.descendant(of: _card('over'), matching: find.text('Overdue')), findsOneWidget);
    expect(_dueDateIn(tester, 'over').style!.color, AppColors.neutral500);

    expect(_border(tester, 'today'), AppColors.amber200);
    expect(_dueDateIn(tester, 'today').data, 'Today');
    expect(find.descendant(of: _card('today'), matching: find.text('Due Today')), findsOneWidget);

    expect(_border(tester, 'later'), AppColors.neutral200);
    expect(_decoration(tester, 'later').color, AppColors.white);
    expect(_dueDateIn(tester, 'later').data, 'Jan 1, 2099');
    expect(_dueDateIn(tester, 'later').style!.color, AppColors.neutral500);

    // Every card shows its kind — General and Cleaning both read as Farm Task.
    expect(find.descendant(of: _card('over'), matching: find.text('Farm Task')), findsOneWidget);
    expect(find.descendant(of: _card('later'), matching: find.text('Farm Task')), findsOneWidget);
  });

  testWidgets('Completed tab: a subtle green card (no fade) with the notes box and completed-by row', (tester) async {
    await _pump(tester);
    await tester.tap(find.text('Completed').first);
    await tester.pumpAndSettle();

    expect(_card('done'), findsOneWidget);
    expect(_card('over'), findsNothing);
    expect(_border(tester, 'done'), AppColors.emerald100);
    expect(find.ancestor(of: _card('done'), matching: find.byType(Opacity)), findsNothing);
    expect(find.descendant(of: _card('done'), matching: find.byKey(const Key('taskCompletionNotes'))), findsOneWidget);
    expect(find.descendant(of: _card('done'), matching: find.text('Pen cleaned.')), findsOneWidget);
    expect(find.descendant(of: _card('done'), matching: find.byWidgetPredicate((w) => w is LucideIcon && w.glyph == Lucide.user)), findsOneWidget);
    expect(_dueDateIn(tester, 'done').data, 'Jan 2, 2000');
    expect(_inCard('done', 'taskDueRelative'), findsNothing);
  });

  // ── Due Today tab + stat cards ────────────────────────────────────────

  List<String> shownIds() => [
        for (final id in ['over', 'today', 'later', 'done'])
          if (_card(id).evaluate().isNotEmpty) id,
      ];
  Finder stat(String key) => find.byKey(Key('taskStat-$key'));
  String statText(String key) => [
        for (final w in find.descendant(of: stat(key), matching: find.byType(Text)).evaluate())
          (w.widget as Text).data ?? '',
      ].join('|');

  testWidgets('Due Today tab shows only active tasks due today', (tester) async {
    await _pump(tester);
    await tester.tap(find.text('Due Today').first);
    await tester.pumpAndSettle();
    expect(shownIds(), ['today']);
  });

  testWidgets('stat cards show Due Today / Overdue / Completed counts in amber / red / green', (tester) async {
    await _pump(tester);
    expect(statText('dueToday'), '1|Due Today');
    expect(statText('overdue'), '1|Overdue');
    expect(statText('completed'), '1|Completed');
    expect(tester.widget<Material>(stat('dueToday')).color, AppColors.amber50);
    expect(tester.widget<Material>(stat('overdue')).color, AppColors.red50);
    expect(tester.widget<Material>(stat('completed')).color, AppColors.emerald50);
  });

  testWidgets('tapping a stat card applies its filter; tapping it again returns to All (never completed)', (tester) async {
    await _pump(tester);
    Color borderOf(String key) =>
        ((tester.widget<Material>(stat(key)).shape! as RoundedRectangleBorder).side).color;

    await tester.tap(stat('dueToday'));
    await tester.pumpAndSettle();
    expect(shownIds(), ['today']);
    expect(borderOf('dueToday'), AppColors.amber500); // selected

    await tester.tap(stat('overdue'));
    await tester.pumpAndSettle();
    expect(shownIds(), ['over']);

    await tester.tap(stat('completed'));
    await tester.pumpAndSettle();
    expect(shownIds(), ['done']);

    await tester.tap(stat('completed'));
    await tester.pumpAndSettle();
    expect(shownIds(), ['over', 'today', 'later']); // back to All: no completed
    expect(borderOf('completed'), AppColors.emerald200);
  });

  testWidgets('fits a phone-width screen (no overflow) — four tabs scroll, three stat cards fit', (tester) async {
    await _pump(tester);
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 2.625; // ~411 dp wide
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(stat('dueToday'), findsOneWidget);
    expect(find.text('Completed'), findsWidgets);
  });

  // ── Upcoming tab + stat card ─────────────────────────────────────────

  testWidgets('Upcoming tab shows only active tasks due after today, with the neutral card', (tester) async {
    await _pump(tester);
    await tester.tap(find.text('Upcoming').first);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('taskCard-later')), findsOneWidget);
    for (final id in ['over', 'today', 'done']) {
      expect(find.byKey(Key('taskCard-$id')), findsNothing, reason: id);
    }
    final deco = tester.widget<Container>(find.byKey(const Key('taskCard-later'))).decoration! as BoxDecoration;
    expect(deco.color, AppColors.white);
    expect((deco.border! as Border).top.color, AppColors.neutral200);
  });

  testWidgets('Upcoming stat card: neutral, counts active future tasks, toggles its filter', (tester) async {
    await _pump(tester);
    final upcoming = find.byKey(const Key('taskStat-upcoming'));
    final texts = [
      for (final w in find.descendant(of: upcoming, matching: find.byType(Text)).evaluate()) (w.widget as Text).data,
    ];
    expect(texts, ['1', 'Upcoming']);
    expect(tester.widget<Material>(upcoming).color, AppColors.white);

    await tester.tap(upcoming);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('taskCard-later')), findsOneWidget);
    expect(find.byKey(const Key('taskCard-over')), findsNothing);
    await tester.tap(upcoming);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('taskCard-over')), findsOneWidget); // back to All
  });

  // ── Header: status filter row + full-width category dropdown ─────────

  testWidgets('status filters share one horizontal row; the category dropdown sits full-width below it', (tester) async {
    await _pump(tester);
    final row = find.byKey(const Key('taskStatusFilters'));
    final dropdown = find.byKey(const Key('taskCategoryDropdown'));
    final labels = ['All', 'Due Today', 'Missing', 'Upcoming', 'Completed'];
    final tops = {
      for (final l in labels) tester.getTopLeft(find.descendant(of: row, matching: find.text(l))).dy.round(),
    };
    expect(tops.length, 1, reason: 'all five tabs on one line');
    expect(tester.getTopLeft(dropdown).dy, greaterThan(tester.getBottomLeft(row).dy));
    // Full width of the header (24 dp gutters on each side).
    expect(tester.getSize(dropdown).width, tester.view.physicalSize.width / tester.view.devicePixelRatio - 48);
    expect(tester.getTopLeft(dropdown).dx, tester.getTopLeft(row).dx);
  });

  testWidgets('category dropdown: rounded, subtle border + chevron; picking a category filters and highlights it', (tester) async {
    await _pump(tester);
    final dropdown = find.byKey(const Key('taskCategoryDropdown'));
    BoxDecoration deco() => tester.widget<Container>(dropdown).decoration! as BoxDecoration;
    expect(find.descendant(of: dropdown, matching: find.text('All kinds of work')), findsOneWidget);
    expect(find.descendant(of: dropdown, matching: findLucide(Lucide.chevronDown)), findsOneWidget);
    expect(find.descendant(of: dropdown, matching: findLucide(Lucide.listFilter)), findsOneWidget);
    expect(deco().borderRadius, BorderRadius.circular(12));
    expect((deco().border! as Border).top.color, AppColors.neutral200);

    await tester.tap(dropdown);
    await tester.pumpAndSettle();
    // Kind of work: Farm tasks takes General and Cleaning; Health check has none here.
    expect(find.text('Farm Tasks'), findsWidgets);
    await tester.tap(find.text('Health Assessment').last);
    await tester.pumpAndSettle();
    expect(shownIds(), <String>[]);
    expect((deco().border! as Border).top.color, AppColors.emerald200);
  });
}
