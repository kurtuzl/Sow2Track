// Issue 11D — Caretaker's own "New Task" button. Must only appear for an
// ACTIVE caretaker; a pending (or declined) caretaker must not see it at all.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/tasks/caretaker_tasks_screen.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/app_colors.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/models/notification.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/task.dart';
import 'package:mobile/services/my_caretaker_api.dart';
import 'package:mobile/services/my_home_api.dart';
import 'package:mobile/services/my_notification_api.dart';
import 'package:mobile/services/my_task_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/my_caretaker_controller.dart';
import 'package:mobile/state/my_notification_controller.dart';
import 'package:mobile/state/my_task_controller.dart';

import 'test_helpers/fake_auth.dart';
import 'test_helpers/lucide_finder.dart';
import 'package:mobile/shared/widgets/lucide_icons.dart';

Future<String?> _noToken() async => null;

Caretaker _caretaker(String status) => Caretaker.fromJson({
      'id': 'c-1',
      'ownerId': 'owner-1',
      'email': 'maria@farm.com',
      'status': status,
      'farrowingAccess': false,
      'invitedAt': '2026-01-01T00:00:00.000Z',
      'joinedAt': status == 'active' ? '2026-01-02T00:00:00.000Z' : null,
      'farmId': 'farm-1',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

class _FakeMyCaretakerApi extends MyCaretakerApi {
  _FakeMyCaretakerApi(this.status) : super(ApiClient(tokenProvider: _noToken));
  final String status;

  @override
  Future<Caretaker> fetchMine() async => _caretaker(status);
}

class _FakeMyTaskApi extends MyTaskApi {
  _FakeMyTaskApi([this.tasks = const []]) : super(ApiClient(tokenProvider: _noToken));
  final List<Task> tasks;

  @override
  Future<List<Task>> list() async => tasks;
}

Task _task(String id, String dueDate, {bool completed = false}) => Task.fromJson({
      'id': id,
      'title': 'Task $id',
      'description': '',
      'category': 'general',
      'sowId': null,
      'dueDate': dueDate,
      // Today's task: late in the day, so it's still Due Today (not yet Overdue).
      'dueTime': dueDate == todayString() ? '23:59' : '09:00',
      'completed': completed,
      'completedAt': completed ? '2026-10-08T01:00:00.000Z' : null,
      'completedByName': completed ? 'Maria' : null,
      'completedByRole': completed ? 'caretaker' : null,
      'ownerId': 'owner-1',
      'assignedTo': 'c-1',
      'createdBy': 'owner-uid',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

final _tasks = [
  _task('over', '2000-01-01'),
  _task('today', todayString()),
  _task('later', '2099-01-01'),
  _task('done', '2000-01-02', completed: true),
];

class _FakeMyHomeApi extends MyHomeApi {
  _FakeMyHomeApi() : super(ApiClient(tokenProvider: _noToken));

  @override
  Future<List<Sow>> mySows() async => [];
}

class _FakeMyNotificationApi extends MyNotificationApi {
  _FakeMyNotificationApi() : super(ApiClient(tokenProvider: _noToken));

  @override
  Future<({List<AppNotification> notifications, int unreadCount})> list() async =>
      (notifications: <AppNotification>[], unreadCount: 0);
}

Future<void> _pump(WidgetTester tester, String caretakerStatus, {List<Task> tasks = const []}) async {
  final myCaretakerController = MyCaretakerController(api: _FakeMyCaretakerApi(caretakerStatus));
  await myCaretakerController.load();

  final myTaskController = MyTaskController(api: _FakeMyTaskApi(tasks), myHomeApi: _FakeMyHomeApi());
  final myNotificationController = MyNotificationController(api: _FakeMyNotificationApi());

  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<MyCaretakerController>.value(value: myCaretakerController),
        ChangeNotifierProvider<MyTaskController>.value(value: myTaskController),
        ChangeNotifierProvider<MyNotificationController>.value(value: myNotificationController),
      ],
      child: MaterialApp(
        // The green header's leaves and the invitation dot move forever; with
        // the phone's "remove animations" on they stay still, so pumpAndSettle ends.
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context).copyWith(disableAnimations: true),
          child: child!,
        ),
        home: const CaretakerTasksScreen(),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('pending caretaker does not see the New Task button', (tester) async {
    await _pump(tester, 'pending');
    expect(find.text('New Task'), findsNothing);
  });

  testWidgets('declined caretaker does not see the New Task button', (tester) async {
    await _pump(tester, 'declined');
    expect(find.text('New Task'), findsNothing);
  });

  testWidgets('active caretaker sees the New Task button', (tester) async {
    await _pump(tester, 'active');
    expect(find.text('New Task'), findsOneWidget);
  });

  // ── Due Today tab + stat cards (same as Owner) ────────────────────────

  Finder card(String id) => find.byKey(Key('caretakerTaskCard-$id'));
  List<String> shownIds() => [
        for (final id in ['over', 'today', 'later', 'done'])
          if (card(id).evaluate().isNotEmpty) id,
      ];
  Finder stat(String key) => find.byKey(Key('taskStat-$key'));
  String statText(String key) => [
        for (final w in find.descendant(of: stat(key), matching: find.byType(Text)).evaluate())
          (w.widget as Text).data ?? '',
      ].join('|');

  Future<void> pumpTasks(WidgetTester tester) async {
    tester.view.physicalSize = const Size(900, 3000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await _pump(tester, 'active', tasks: _tasks);
  }

  testWidgets('"All" never includes completed tasks', (tester) async {
    await pumpTasks(tester);
    expect(shownIds(), ['over', 'today', 'later']);
  });

  testWidgets('Due Today tab shows only active tasks due today', (tester) async {
    await pumpTasks(tester);
    await tester.tap(find.text('Due Today').first);
    await tester.pumpAndSettle();
    expect(shownIds(), ['today']);
  });

  testWidgets('Due Today tab with nothing due today shows its own empty state', (tester) async {
    tester.view.physicalSize = const Size(900, 3000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await _pump(tester, 'active', tasks: [_task('later', '2099-01-01')]);
    await tester.tap(find.text('Due Today').first);
    await tester.pumpAndSettle();
    expect(find.text('No Tasks Due Today'), findsOneWidget);
    expect(find.text('No tasks are scheduled for today.'), findsOneWidget);
  });

  testWidgets('stat cards show Due Today / Overdue / Completed counts in amber / red / green', (tester) async {
    await pumpTasks(tester);
    expect(statText('dueToday'), '1|Due Today');
    expect(statText('overdue'), '1|Overdue');
    expect(statText('completed'), '1|Completed');
    expect(tester.widget<Material>(stat('dueToday')).color, AppColors.amber50);
    expect(tester.widget<Material>(stat('overdue')).color, AppColors.red50);
    expect(tester.widget<Material>(stat('completed')).color, AppColors.emerald50);
  });

  testWidgets('tapping a stat card applies its filter; tapping it again returns to All', (tester) async {
    await pumpTasks(tester);
    await tester.tap(stat('dueToday'));
    await tester.pumpAndSettle();
    expect(shownIds(), ['today']);
    await tester.tap(stat('overdue'));
    await tester.pumpAndSettle();
    expect(shownIds(), ['over']);
    await tester.tap(stat('completed'));
    await tester.pumpAndSettle();
    expect(shownIds(), ['done']);
    await tester.tap(stat('completed'));
    await tester.pumpAndSettle();
    expect(shownIds(), ['over', 'today', 'later']);
  });

  testWidgets('fits a phone-width screen (no overflow)', (tester) async {
    await _pump(tester, 'active', tasks: _tasks);
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 2.625;
    addTearDown(tester.view.reset);
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(stat('dueToday'), findsOneWidget);
  });

  // ── Upcoming tab + stat card ─────────────────────────────────────────

  testWidgets('Upcoming tab shows only active tasks due after today, with the neutral card', (tester) async {
    await pumpTasks(tester);
    await tester.tap(find.text('Upcoming').first);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('caretakerTaskCard-later')), findsOneWidget);
    for (final id in ['over', 'today', 'done']) {
      expect(find.byKey(Key('caretakerTaskCard-$id')), findsNothing, reason: id);
    }
    final deco = tester.widget<Container>(find.byKey(const Key('caretakerTaskCard-later'))).decoration! as BoxDecoration;
    expect(deco.color, AppColors.white);
    expect((deco.border! as Border).top.color, AppColors.neutral200);
  });

  testWidgets('Upcoming stat card: neutral, counts active future tasks, toggles its filter', (tester) async {
    await pumpTasks(tester);
    final upcoming = find.byKey(const Key('taskStat-upcoming'));
    final texts = [
      for (final w in find.descendant(of: upcoming, matching: find.byType(Text)).evaluate()) (w.widget as Text).data,
    ];
    expect(texts, ['1', 'Upcoming']);
    expect(tester.widget<Material>(upcoming).color, AppColors.white);

    await tester.tap(upcoming);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('caretakerTaskCard-later')), findsOneWidget);
    expect(find.byKey(const Key('caretakerTaskCard-over')), findsNothing);
    await tester.tap(upcoming);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('caretakerTaskCard-over')), findsOneWidget); // back to All
  });

  // ── Header: status filter row + full-width category dropdown ─────────

  testWidgets('status filters share one horizontal row; the category dropdown sits full-width below it', (tester) async {
    await pumpTasks(tester);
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
    await pumpTasks(tester);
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
