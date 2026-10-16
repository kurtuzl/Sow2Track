// Mobile calendars (Owner + Caretaker), same as Web: completed tasks no longer
// add dots to the month grid; a day that had tasks completed shows a tiny ✓.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/calendar/widgets/month_grid.dart';
import 'package:mobile/caretakers/calendar/widgets/caretaker_month_grid.dart';
import 'package:mobile/core/app_colors.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';
import 'test_helpers/lucide_finder.dart';
import 'package:mobile/shared/widgets/lucide_icons.dart';

Widget _wrap(Widget child) => ChangeNotifierProvider<AuthController>.value(
      value: fakeAuthController(),
      child: MaterialApp(home: Scaffold(body: child)),
    );

// Day 8: one open task (a dot) + completed ones (✓). Day 9: completed only.
List<Color> _dots(int day) => day == 8 ? const [AppColors.blue500] : const [];
bool _done(int day) => day == 8 || day == 9;

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  for (final (name, grid) in [
    (
      'Owner',
      const MonthGrid(year: 2026, month: 10, todayDay: 10, dotsForDay: _dots, doneForDay: _done),
    ),
    (
      'Caretaker',
      CaretakerMonthGrid(
        year: 2026,
        month: 10,
        todayDay: 10,
        selectedDay: null,
        dotsForDay: _dots,
        doneForDay: _done,
        onDayTap: (_) {},
      ),
    ),
  ]) {
    testWidgets('$name grid: ✓ marks days with completed tasks; other days have none', (tester) async {
      await tester.pumpWidget(_wrap(grid));
      expect(find.byKey(const ValueKey('dayDone-8')), findsOneWidget);
      expect(find.byKey(const ValueKey('dayDone-9')), findsOneWidget);
      expect(find.byKey(const ValueKey('dayDone-7')), findsNothing);
      final check = tester.widget<LucideIcon>(find.byKey(const ValueKey('dayDone-9')));
      expect(check.glyph, Lucide.check);
      expect(check.color, AppColors.emerald600);
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('without doneForDay the grid shows no ✓ (backwards compatible)', (tester) async {
    await tester.pumpWidget(_wrap(const MonthGrid(year: 2026, month: 10, todayDay: 10, dotsForDay: _dots)));
    expect(findLucide(Lucide.check), findsNothing);
  });
}
