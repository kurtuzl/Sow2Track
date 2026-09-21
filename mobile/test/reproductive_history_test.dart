import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/sow/widgets/reproductive_history.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:provider/provider.dart';

import 'test_helpers/fake_auth.dart';

Breeding _breeding({
  required String id,
  required String breedingDate,
  String? createdAt,
  bool completed = true,
  int gestationDays = 114,
  String? farrowingDate,
  int? actualGestationDays,
  Map<String, dynamic>? farrowedBy,
}) =>
    Breeding.fromJson({
      'id': id,
      'sowId': 'sow-1',
      'sowNumber': 'SW-001',
      'breed': 'Landrace',
      'breedingDate': breedingDate,
      'gestationDays': gestationDays,
      'expectedFarrowingDate': '',
      'boarId': 'BR-1',
      'notes': '',
      'pregnancyStatus': 'confirmed',
      'breedingAttempts': const [],
      'completed': completed,
      'ownerId': 'owner-1',
      'createdAt': ?createdAt,
      'farrowingDate': farrowingDate,
      'actualGestationDays': actualGestationDays,
      'farrowedBy': farrowedBy,
    });

Future<void> _pump(
  WidgetTester tester,
  List<Breeding> breedings, {
  void Function(Breeding breeding, int cycleNumber)? onViewAssessments,
}) {
  return tester.pumpWidget(
    ChangeNotifierProvider<AuthController>.value(
      value: fakeAuthController(),
      child: MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: ReproductiveHistory(
              breedings: breedings,
              dayOf: (_) => 0,
              progressOf: (_) => 0,
              onViewAssessments: onViewAssessments ?? (_, _) {},
            ),
          ),
        ),
      ),
    ),
  );
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('displays cycles strictly by number descending (#4 -> #1)',
      (tester) async {
    // Scrambled input; cycle numbers come from createdAt order.
    final breedings = [
      _breeding(
          id: 'c2',
          breedingDate: '2026-04-01',
          createdAt: '2026-04-02T00:00:00.000Z'),
      _breeding(
          id: 'c4',
          breedingDate: '2026-10-01',
          createdAt: '2026-10-02T00:00:00.000Z'),
      _breeding(
          id: 'c1',
          breedingDate: '2026-01-01',
          createdAt: '2026-01-02T00:00:00.000Z'),
      _breeding(
          id: 'c3',
          breedingDate: '2026-07-01',
          createdAt: '2026-07-02T00:00:00.000Z'),
    ];

    await _pump(tester, breedings);

    for (final label in ['Cycle #1', 'Cycle #2', 'Cycle #3', 'Cycle #4']) {
      expect(find.text(label), findsOneWidget);
    }

    final y4 = tester.getTopLeft(find.text('Cycle #4')).dy;
    final y3 = tester.getTopLeft(find.text('Cycle #3')).dy;
    final y2 = tester.getTopLeft(find.text('Cycle #2')).dy;
    final y1 = tester.getTopLeft(find.text('Cycle #1')).dy;

    expect(y4, lessThan(y3));
    expect(y3, lessThan(y2));
    expect(y2, lessThan(y1));
  });

  testWidgets(
      'the most recently CREATED record is Cycle #4 and appears first, even '
      'when it is the active cycle with the oldest breedingDate', (tester) async {
    // Reported real "firebase test" data shape.
    final breedings = [
      _breeding(
          id: 'first',
          breedingDate: '2026-08-28',
          createdAt: '2026-08-28T12:55:00.000Z'), // -> Cycle #1
      _breeding(
          id: 'second',
          breedingDate: '2026-08-28',
          createdAt: '2026-08-28T14:37:00.000Z'), // -> Cycle #2
      _breeding(
          id: 'third',
          breedingDate: '2026-08-07',
          createdAt: '2026-08-30T09:56:00.000Z'), // -> Cycle #3
      _breeding(
          id: 'active',
          breedingDate: '2026-07-15',
          createdAt: '2026-08-30T13:41:00.000Z',
          completed: false), // created last -> Cycle #4
    ];

    await _pump(tester, breedings);

    final y4 = tester.getTopLeft(find.text('Cycle #4')).dy;
    final y3 = tester.getTopLeft(find.text('Cycle #3')).dy;
    final y2 = tester.getTopLeft(find.text('Cycle #2')).dy;
    final y1 = tester.getTopLeft(find.text('Cycle #1')).dy;

    // Strict descending #4 -> #3 -> #2 -> #1.
    expect(y4, lessThan(y3));
    expect(y3, lessThan(y2));
    expect(y2, lessThan(y1));

    // The In Gestation badge is on the TOP card (Cycle #4) — because that
    // record was created most recently, NOT because it is active.
    final yBadge = tester.getTopLeft(find.text('In Gestation')).dy;
    expect((yBadge - y4).abs(), lessThan(90)); // same card as the #4 label
    expect(yBadge, lessThan(y3));
  });

  testWidgets('active status does not special-case position — a middle cycle '
      'stays at its number', (tester) async {
    final breedings = [
      _breeding(
          id: 'c1',
          breedingDate: '2026-01-01',
          createdAt: '2026-01-02T00:00:00.000Z'),
      _breeding(
          id: 'c2',
          breedingDate: '2026-04-01',
          createdAt: '2026-04-02T00:00:00.000Z',
          completed: false), // ACTIVE, but Cycle #2 by createdAt
      _breeding(
          id: 'c3',
          breedingDate: '2026-07-01',
          createdAt: '2026-07-02T00:00:00.000Z'),
    ];

    await _pump(tester, breedings);

    final y3 = tester.getTopLeft(find.text('Cycle #3')).dy;
    final y2 = tester.getTopLeft(find.text('Cycle #2')).dy;
    final y1 = tester.getTopLeft(find.text('Cycle #1')).dy;

    expect(y3, lessThan(y2)); // #3 above the active #2
    expect(y2, lessThan(y1)); // active #2 above #1 — not pulled to the top

    final yBadge = tester.getTopLeft(find.text('In Gestation')).dy;
    expect((yBadge - y2).abs(), lessThan(90)); // badge is on the #2 card
  });

  testWidgets('renders the empty state when there is no history',
      (tester) async {
    await _pump(tester, const []);
    expect(find.text('No reproductive history recorded'), findsOneWidget);
  });

  testWidgets(
      'every cycle offers "View Health Assessments" and reports its own '
      'breeding + cycle number', (tester) async {
    final breedings = [
      _breeding(
          id: 'older',
          breedingDate: '2026-01-01',
          createdAt: '2026-01-02T00:00:00.000Z'), // -> Cycle #1
      _breeding(
          id: 'newer',
          breedingDate: '2026-06-01',
          createdAt: '2026-06-02T00:00:00.000Z'), // -> Cycle #2
    ];

    final calls = <(String, int)>[];
    await _pump(
      tester,
      breedings,
      onViewAssessments: (b, n) => calls.add((b.id, n)),
    );

    final buttons = find.text('View Health Assessments');
    expect(buttons, findsNWidgets(2));

    // Top card is Cycle #2 ("newer"); bottom is Cycle #1 ("older").
    await tester.ensureVisible(buttons.first);
    await tester.tap(buttons.first);
    await tester.ensureVisible(buttons.last);
    await tester.tap(buttons.last);
    expect(calls, [('newer', 2), ('older', 1)]);
  });

  testWidgets(
      'shows Expected Gestation Days for an active cycle, and adds Actual '
      'Gestation Days once completed', (tester) async {
    await _pump(tester, [
      _breeding(
        id: 'active',
        breedingDate: '2026-01-01',
        completed: false,
        gestationDays: 120,
      ),
    ]);
    expect(find.text('120 days'), findsOneWidget);
    expect(find.text('Actual Gestation Days'), findsNothing);
  });

  testWidgets('shows both Expected and Actual Gestation Days for a completed '
      'cycle', (tester) async {
    await _pump(tester, [
      _breeding(
        id: 'done',
        breedingDate: '2026-01-01',
        completed: true,
        gestationDays: 114,
        farrowingDate: '2026-04-25',
        actualGestationDays: 110,
      ),
    ]);
    expect(find.text('Expected Gestation Days'), findsOneWidget);
    expect(find.text('114 days'), findsOneWidget);
    expect(find.text('Actual Gestation Days'), findsOneWidget);
    expect(find.text('110 days'), findsOneWidget);
  });

  testWidgets(
      'hides Farrowed By entirely for a legacy completed record with no '
      'farrowedBy data', (tester) async {
    await _pump(tester, [
      _breeding(
        id: 'legacy',
        breedingDate: '2026-01-01',
        completed: true,
        farrowingDate: '2026-04-25',
      ),
    ]);
    expect(find.text('Farrowed By'), findsNothing);
  });

  testWidgets(
      'shows Farrowed By as "Name (Role)" when the recorder is not the '
      'current viewer', (tester) async {
    await _pump(tester, [
      _breeding(
        id: 'recorded',
        breedingDate: '2026-01-01',
        completed: true,
        farrowingDate: '2026-04-25',
        farrowedBy: const {
          'role': 'Caretaker',
          'userId': 'caretaker-uid-1',
          'name': 'Maria Santos',
        },
      ),
    ]);
    expect(find.text('Farrowed By'), findsOneWidget);
    expect(find.text('Maria Santos (Caretaker)'), findsOneWidget);
  });
}
