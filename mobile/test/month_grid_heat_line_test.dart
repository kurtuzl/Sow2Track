// Month grid: each open heat check window marks its days with a thin line
// under the date — one line per sow (each on her own row), a dot on her last
// day (the windows are listed when a day is tapped).

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/calendar/calendar_event.dart' show HeatDayLines;
import 'package:mobile/calendar/widgets/month_grid.dart';
import 'package:mobile/caretakers/calendar/widgets/caretaker_month_grid.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<void> _pump(WidgetTester tester, Widget grid) async {
  await tester.pumpWidget(ChangeNotifierProvider<AuthController>.value(
    value: fakeAuthController(),
    child: MaterialApp(home: Scaffold(body: grid)),
  ));
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  // Two sows: one in her window Oct 10–16 (row 0), one Oct 12–18 (row 1).
  HeatDayLines lines(int day) => (
        lanes: [
          day >= 10 && day <= 16 ? day == 16 : null,
          day >= 12 && day <= 18 ? day == 18 : null,
        ],
        more: 0,
      );

  testWidgets('Owner grid: one line per sow, a dot on her last day', (tester) async {
    await _pump(
      tester,
      MonthGrid(year: 2026, month: 10, todayDay: 14, dotsForDay: (_) => const [], heatForDay: lines),
    );
    for (var d = 10; d <= 16; d++) {
      expect(find.byKey(ValueKey('dayHeat-$d-0')), findsOneWidget, reason: 'Oct $d');
    }
    expect(find.byKey(const ValueKey('dayHeat-9-0')), findsNothing);
    // Both on Oct 14; only the 2nd sow on Oct 18.
    expect(find.byKey(const ValueKey('dayHeat-14-1')), findsOneWidget);
    expect(find.byKey(const ValueKey('dayHeat-18-0')), findsNothing);
    expect(find.byKey(const ValueKey('dayHeat-18-1')), findsOneWidget);
    // Last days.
    expect(find.byKey(const ValueKey('dayHeatLast-16-0')), findsOneWidget);
    expect(find.byKey(const ValueKey('dayHeatLast-15-0')), findsNothing);
    expect(find.byKey(const ValueKey('dayHeatLast-18-1')), findsOneWidget);
  });

  testWidgets('Caretaker grid: the same', (tester) async {
    await _pump(
      tester,
      CaretakerMonthGrid(
        year: 2026,
        month: 10,
        todayDay: 14,
        selectedDay: null,
        onDayTap: (_) {},
        dotsForDay: (_) => const [],
        heatForDay: lines,
      ),
    );
    expect(find.byKey(const ValueKey('dayHeat-12-0')), findsOneWidget);
    expect(find.byKey(const ValueKey('dayHeat-12-1')), findsOneWidget);
    expect(find.byKey(const ValueKey('dayHeat-20-0')), findsNothing);
  });
}
