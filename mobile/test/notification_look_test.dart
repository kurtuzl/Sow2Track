// The notification look (same as Web): the icon in its own colour says what
// it's about; a word label only when it needs acting on; one title style;
// the caretaker after a teal initial, the sow after a pink pig.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/models/notification.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:provider/provider.dart';

import 'test_helpers/fake_auth.dart';

import 'package:mobile/notifications/notification_look.dart';
import 'package:mobile/shared/widgets/health_icon.dart';
import 'package:mobile/shared/widgets/lucide_icons.dart';

AppNotification n(
  String type, [
  Map<String, dynamic> data = const {},
  DateTime? at,
]) => AppNotification.fromJson({
  'id': 'x',
  'type': type,
  'data': data,
  'read': false,
  'createdAt': (at ?? DateTime.now()).toUtc().toIso8601String(),
});

void main() {
  labelsFollowToday();
  setUpAll(setUpFirebaseAuthTestMocks);
  ownerNameAndTint();
  neatList();
  filters();
  healthHeadsUp();
  test(
    'the icon keeps its own colour; only what needs acting on gets a label',
    () {
      final overdue = notificationLook(
        n('taskOverdue', {'taskCategory': 'general'}),
      );
      expect(overdue.glyph, same(Lucide.clipboardList));
      expect(overdue.colour, NotifColour.farm);
      expect(overdue.urgency, NotifUrgency.overdue);

      final given = notificationLook(
        n('careUpdatedByCaretaker', {
          'action': 'recorded',
          'category': 'medication',
        }),
      );
      expect(given.glyph, same(Lucide.pill));
      expect(given.colour, NotifColour.care);
      expect(given.urgency, isNull);

      final health = notificationLook(
        n('taskCompletedByOwner', {'taskAction': 'health_assessment'}),
      );
      expect(health.glyph, same(healthGlyph));
      expect(notificationToDo(n('caretakerLeaveRequested')), isTrue);
      expect(notificationToDo(n('caretakerJoined')), isFalse);
    },
  );

  test('one title style; groups by day', () {
    expect(sentenceCase('Farm Task overdue'), 'Farm task overdue');
    final now = DateTime(2026, 10, 16, 12);
    expect(
      notificationGroup(n('taskCreated', {}, DateTime(2026, 10, 16, 9)), now),
      NotifGroup.today,
    );
    expect(
      notificationGroup(n('taskCreated', {}, DateTime(2026, 10, 15, 9)), now),
      NotifGroup.yesterday,
    );
    expect(
      notificationGroup(n('taskCreated', {}, DateTime(2026, 10, 10, 9)), now),
      NotifGroup.earlier,
    );
  });

  testWidgets(
    'the caretaker gets a teal initial, the sow a pink pig — the first mention only',
    (tester) async {
      await tester.pumpWidget(
        ChangeNotifierProvider<AuthController>.value(
          value: fakeAuthController(),
          child: const MaterialApp(
            home: Scaffold(
              body: NotificationBodyText(
                body: 'Kurtaker recorded TEST for S-001 (S-001).',
                caretaker: 'Kurtaker',
                sow: 'S-001',
              ),
            ),
          ),
        ),
      );
      // No role word for a caretaker (only the Owner gets one).
      expect(
        find.textContaining('Kurtaker recorded TEST', findRichText: true),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('notificationCaretakerInitial')),
        findsOneWidget,
      );
      expect(find.byKey(const Key('notificationSowBadge')), findsOneWidget);
      expect(find.text('K'), findsOneWidget);
    },
  );
}

AppNotification m(
  String type,
  Map<String, dynamic> data, {
  bool read = false,
  bool settled = false,
}) => AppNotification.fromJson({
  'id': 'x',
  'type': type,
  'data': data,
  'read': read,
  'settled': settled,
  'createdAt': DateTime(2026, 10, 14, 9).toUtc().toIso8601String(),
});

void labelsFollowToday() {
  final today = DateTime(2026, 10, 16, 12);
  NotifUrgency? label(AppNotification x) =>
      notificationLook(x, now: today).urgency;

  test('labels follow today, not the day it was sent', () {
    // Sent Oct 14 "due in N days".
    expect(label(m('taskReminder', {'days': 1})), NotifUrgency.overdue);
    expect(label(m('taskReminder', {'days': 2})), NotifUrgency.dueToday);
    expect(label(m('taskReminder', {'days': 5})), NotifUrgency.dueSoon);
    expect(
      label(m('careDue', {'dueDate': '2026-10-15'})),
      NotifUrgency.overdue,
    );
    expect(
      label(m('careDue', {'dueDate': '2026-10-16'})),
      NotifUrgency.dueToday,
    );
  });

  test('a heat check goes by its window; the last day only on that day', () {
    AppNotification heat(String type, String from, String to) =>
        m(type, {'from': from, 'to': to});
    expect(
      label(heat('heatCheckDue', '2026-10-17', '2026-10-20')),
      NotifUrgency.dueSoon,
    );
    expect(
      label(heat('heatCheckDue', '2026-10-14', '2026-10-18')),
      NotifUrgency.dueToday,
    );
    expect(
      label(heat('heatCheckDue', '2026-10-10', '2026-10-15')),
      NotifUrgency.overdue,
    );
    expect(
      label(heat('heatCheckLastDay', '2026-10-12', '2026-10-16')),
      NotifUrgency.dueToday,
    );
    expect(
      label(heat('heatCheckLastDay', '2026-10-12', '2026-10-15')),
      NotifUrgency.overdue,
    );
  });

  test('decisions say Action needed; reading keeps the label; dealt with: no label, not To do', () {
    expect(label(m('farmInvitation', {})), NotifUrgency.actionNeeded);
    expect(label(m('farrowingHandedOver', {})), NotifUrgency.actionNeeded);
    // "Mark all as read" must never hide overdue work.
    expect(
      label(m('taskReminder', {'days': 2}, read: true)),
      NotifUrgency.dueToday,
    );
    expect(label(m('pregnancyDecisionDue', {}, settled: true)), isNull);
    expect(
      notificationToDo(m('farmInvitation', {}, settled: true), now: today),
      isFalse,
    );
    expect(notificationToDo(m('farmInvitation', {}), now: today), isTrue);
  });
}

void ownerNameAndTint() {
  test("a caretaker's notification names the Owner", () {
    expect(
      withOwnerName('The Owner deleted "cc".', 'Juan'),
      'Juan deleted "cc".',
    );
    expect(
      withOwnerName('… — the Owner plans care.', 'Juan'),
      '… — Juan plans care.',
    );
    expect(
      withOwnerName('Tinanggal ng May-ari ang "cc".', 'Juan'),
      'Tinanggal ni Juan ang "cc".',
    );
    expect(
      withOwnerName('Ang May-ari ang magtatala.', 'Juan'),
      'Si Juan ang magtatala.',
    );
    // No name known: unchanged.
    expect(
      withOwnerName('The Owner deleted "cc".', null),
      'The Owner deleted "cc".',
    );
  });

  testWidgets(
    'the Owner gets a green initial; overdue rows are tinted red until done',
    (tester) async {
      Future<void> pump(AppNotification x) => tester.pumpWidget(
        ChangeNotifierProvider<AuthController>.value(
          value: fakeAuthController(),
          child: MaterialApp(
            home: Scaffold(
              body: NotificationRowView(
                notification: x,
                title: 'Farm task overdue',
                body: withOwnerName('The Owner deleted "cc".', 'Juan'),
                owner: 'Juan',
                onTap: () {},
              ),
            ),
          ),
        ),
      );
      await pump(m('taskOverdue', {'dueDate': '2020-01-01'}));
      expect(find.byKey(const Key('notificationOwnerInitial')), findsOneWidget);
      // Her role in plain words after the name.
      expect(
        find.textContaining('Juan (Owner) deleted', findRichText: true),
        findsOneWidget,
      );
      expect(find.byKey(const Key('notificationTint-overdue')), findsOneWidget);
      await pump(m('taskOverdue', {'dueDate': '2020-01-01'}, settled: true));
      expect(find.byKey(const Key('notificationTint-none')), findsOneWidget);
    },
  );
}

void neatList() {
  final today = DateTime(2026, 10, 16, 12);

  test('the text follows today: "in N days", short and relative dates', () {
    // Sent Oct 14 "in 2 days" → due today now.
    expect(notifDaysNow(m('taskReminder', {'days': 2}), now: today), 0);
    expect(notifDaysNow(m('taskReminder', {'days': 1}), now: today), -1);
    expect(notifDueDate(m('taskReminder', {'days': 1})), '2026-10-15');
    expect(notifShortDay('2026-10-15', now: today), 'Oct 15');
    expect(notifShortDay('2025-12-01', now: today), 'Dec 1, 2025');
  });

  test(
    'the same news by the same person groups; anything to do never does',
    () {
      AppNotification del(String id) => AppNotification.fromJson({
        'id': id,
        'type': 'taskDeleted',
        'data': {'caretakerName': 'K', 'taskTitle': id},
        'read': true,
        'createdAt': DateTime.now().toUtc().toIso8601String(),
      });
      AppNotification late(String id) => AppNotification.fromJson({
        'id': id,
        'type': 'taskOverdue',
        'data': <String, dynamic>{},
        'read': false,
        'createdAt': DateTime.now().toUtc().toIso8601String(),
      });
      final groups = groupNews([
        del('a'),
        del('b'),
        late('o'),
        late('p'),
        del('c'),
      ]);
      expect(
        [
          for (final g in groups)
            '${g.lead.id}:${g.rest.map((r) => r.id).join(',')}',
        ],
        ['a:b,c', 'o:', 'p:'],
      );
      expect(
        notificationIsOld(m('taskDeleted', {}), now: DateTime(2026, 12, 1)),
        isTrue,
      );
    },
  );

  testWidgets('one row for the same news ("Show 2 more"), a To do count', (
    tester,
  ) async {
    AppNotification x(String id, String type, Map<String, dynamic> data) =>
        AppNotification.fromJson({
          'id': id,
          'type': type,
          'data': data,
          'read': false,
          'createdAt': DateTime.now().toUtc().toIso8601String(),
        });
    await tester.pumpWidget(
      ChangeNotifierProvider<AuthController>.value(
        value: fakeAuthController(),
        child: MaterialApp(
          home: Scaffold(
            body: NotificationListView(
              notifications: [
                x('a', 'taskDeleted', {'caretakerName': 'K', 'taskTitle': 'a'}),
                x('b', 'taskDeleted', {'caretakerName': 'K', 'taskTitle': 'b'}),
                x('c', 'taskDeleted', {'caretakerName': 'K', 'taskTitle': 'c'}),
                x('o', 'caretakerLeaveRequested', {'caretakerName': 'K'}),
              ],
              rowBuilder: (n, _) => Text('row-${n.id}'),
            ),
          ),
        ),
      ),
    );
    expect(find.text('row-a'), findsOneWidget);
    expect(find.text('row-b'), findsNothing);
    expect(find.text('Show 2 more like this'), findsOneWidget);
    await tester.tap(find.text('Show 2 more like this'));
    await tester.pump();
    expect(find.text('row-b'), findsOneWidget);
    expect(find.text('row-c'), findsOneWidget);
    // The leave request still needs a decision: Due today shows "1".
    expect(
      find.descendant(
        of: find.byKey(const Key('notificationsCount-dueToday')),
        matching: find.text('1'),
      ),
      findsOneWidget,
    );
  });
}

void filters() {
  AppNotification x(String id, String type, Map<String, dynamic> data) =>
      AppNotification.fromJson({
        'id': id,
        'type': type,
        'data': data,
        'read': true,
        'createdAt': DateTime.now().toUtc().toIso8601String(),
      });

  test('tabs: Due today holds decisions too; Overdue; who did it', () {
    expect(notifDueTodayTab(x('a', 'caretakerLeaveRequested', {})), isTrue);
    expect(
      notifOverdueTab(x('a', 'careDue', {'dueDate': '2020-01-01'})),
      isTrue,
    );
    expect(
      notifFromCaretaker(x('a', 'taskCompleted', {'caretakerName': 'K'})),
      isTrue,
    );
    expect(notifFromCaretaker(x('a', 'farrowingReminder', {})), isFalse);
    expect(notifFromOwner(x('a', 'taskAssigned', {})), isTrue);
    expect(notifFromOwner(x('a', 'taskDeletedByOwner', {})), isTrue);
    expect(
      notifFromOwner(x('a', 'careUpdatedByCaretaker', {'byOwner': true})),
      isTrue,
    );
    expect(notifFromOwner(x('a', 'sowAttention', {})), isFalse);
  });

  test('a task due today turns Overdue once its time passes', () {
    final today = DateTime.now();
    final d =
        '${today.year}-${today.month.toString().padLeft(2, '0')}-${today.day.toString().padLeft(2, '0')}';
    final t = x('a', 'taskReminder', {
      'days': 0,
      'dueDate': d,
      'dueTime': '09:00',
    });
    final morning = DateTime(today.year, today.month, today.day, 8, 30);
    final later = DateTime(today.year, today.month, today.day, 9, 0);
    expect(notificationLook(t, now: morning).urgency, NotifUrgency.dueToday);
    expect(notificationLook(t, now: later).urgency, NotifUrgency.overdue);
  });

  testWidgets(
    'All · Due today · Overdue · Caretaker; tap a sow name for only hers',
    (tester) async {
      await tester.pumpWidget(
        ChangeNotifierProvider<AuthController>.value(
          value: fakeAuthController(),
          child: MaterialApp(
            home: Scaffold(
              body: NotificationListView(
                notifications: [
                  x('a', 'farrowingHandedOver', {'sowNumber': 'AUG 31'}),
                  x('b', 'sowAssigned', {'sowNumber': 'SEP 21'}),
                ],
                rowBuilder: (n, _) => Column(
                  children: [
                    Text('row-${n.id}'),
                    NotificationBodyText(
                      body: 'About ${n.sowNumber}.',
                      sow: n.sowNumber,
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      );
      // Opens on All; "Due today" holds the decision (read, still waiting).
      expect(find.text('row-b'), findsOneWidget);
      expect(
        find.byKey(const Key('notificationsCount-dueToday')),
        findsOneWidget,
      );
      await tester.tap(find.byKey(const Key('notificationTab-dueToday')));
      await tester.pump();
      expect(find.text('row-a'), findsOneWidget);
      expect(find.text('row-b'), findsNothing);
      await tester.tap(find.byKey(const Key('notificationTab-all')));
      await tester.pump();
      expect(find.text('row-b'), findsOneWidget);
      // Tap "SEP 21" in the text: only hers.
      await tester.tapOnText(find.textRange.ofSubstring('SEP 21'));
      await tester.pump();
      expect(find.byKey(const Key('notificationsShowing')), findsOneWidget);
      expect(find.text('row-a'), findsNothing);
      expect(find.text('row-b'), findsOneWidget);
      await tester.tap(find.byKey(const Key('notificationsShowingClear')));
      await tester.pump();
      expect(find.text('row-a'), findsOneWidget);
    },
  );
}

void healthHeadsUp() {
  test(
    'a health check alert is a heads-up: its risk shows, not "Action needed"',
    () {
      AppNotification a(Map<String, dynamic> data, {bool settled = false}) =>
          AppNotification.fromJson({
            'id': 'a',
            'type': 'sowAttention',
            'data': data,
            'read': false,
            'settled': settled,
            'createdAt': DateTime.now().toUtc().toIso8601String(),
          });
      expect(notificationLook(a({'riskLevel': 'high'})).urgency, isNull);
      expect(notificationToDo(a({'riskLevel': 'high'})), isFalse);
      expect(notifRiskLabelOf(a({'riskLevel': 'high'})), 'high');
      expect(notifRiskLabelOf(a({'riskLevel': 'medium'})), 'medium');
      expect(notifRiskLabelOf(a({'riskLevel': 'high'}, settled: true)), isNull);
    },
  );
}
