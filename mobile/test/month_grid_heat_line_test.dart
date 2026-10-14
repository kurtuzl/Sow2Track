// Month grid: an open heat check window marks each of its days with a short
// indigo line under the date (it's listed once when a day is tapped).

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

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

  bool window(int day) => day >= 10 && day <= 16;

  testWidgets('Owner grid: a line on Oct 10–16 only', (tester) async {
    await _pump(
      tester,
      MonthGrid(year: 2026, month: 10, todayDay: 14, dotsForDay: (_) => const [], heatForDay: window),
    );
    for (var d = 10; d <= 16; d++) {
      expect(find.byKey(ValueKey('dayHeat-$d')), findsOneWidget, reason: 'Oct $d');
    }
    expect(find.byKey(const ValueKey('dayHeat-9')), findsNothing);
    expect(find.byKey(const ValueKey('dayHeat-17')), findsNothing);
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
        heatForDay: window,
      ),
    );
    expect(find.byKey(const ValueKey('dayHeat-12')), findsOneWidget);
    expect(find.byKey(const ValueKey('dayHeat-20')), findsNothing);
  });
}
