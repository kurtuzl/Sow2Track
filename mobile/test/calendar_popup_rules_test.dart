// Calendar colours, the Owner's own Health Assessment task, and the
// reminder box — same as Web.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/calendar/calendar_event.dart';
import 'package:mobile/core/app_colors.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/tasks/widgets/reminder_note.dart';
import 'package:mobile/tasks/widgets/task_form_fields.dart';

import 'test_helpers/fake_auth.dart';

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  test('each calendar category has its own colour: vaccine pink, heat check indigo (red only for missed), farrowing task orange', () {
    expect(calCategoryConfig(CalCategory.vaccination).dot, AppColors.pink500);
    expect(calCategoryConfig(CalCategory.heatCheck).dot, AppColors.indigo500);
    expect(calCategoryConfig(CalCategory.farrowing).dot, AppColors.orange500);
    final dots = {for (final c in CalCategory.values) calCategoryConfig(c).dot};
    expect(dots.length, CalCategory.values.length);
  });

  test("a Health Assessment task: the Owner may keep it (no caretaker) for any sow; a caretaker only their own", () {
    final sow = Sow.fromJson({'id': 's1', 'tagId': 'AYUN', 'breed': 'L', 'status': 'In Gestation', 'assignedTo': 'c1'});
    expect(healthAssessmentTaskError([sow], ['s1'], null), isNull);
    expect(healthAssessmentTaskError([sow], ['s1'], 'c1'), isNull);
    expect(healthAssessmentTaskError([sow], ['s1'], 'c2')?.key, 'healthTaskWrongCaretaker');
    expect(healthAssessmentTaskError([sow], const [], null)?.key, 'healthTaskNeedsSow');
  });

  testWidgets('the reminder box says who/when and links to Settings', (tester) async {
    var opened = false;
    await tester.pumpWidget(ChangeNotifierProvider<AuthController>.value(
      value: fakeAuthController(),
      child: MaterialApp(
        home: Scaffold(
          body: ReminderNote(text: 'Kurtaker gets a reminder before 6:00 AM.', onChange: () => opened = true),
        ),
      ),
    ));
    await tester.pumpAndSettle();
    expect(find.text('Kurtaker gets a reminder before 6:00 AM.'), findsOneWidget);
    await tester.tap(find.byKey(const Key('reminderChangeLink')));
    expect(opened, isTrue);
  });
}
