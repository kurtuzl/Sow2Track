// Calendar → a heat check window → "Record heat check" opens the form for
// THAT sow right there (her name in the title) — not a jump to Home where
// you'd have to find her again. Same as Web.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/calendar/widgets/heat_window_sheet.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/heat_calendar.dart';
import 'package:mobile/core/pregnancy_check.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/services/pregnancy_check_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/pregnancy_check_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

class _FakeCheckApi extends PregnancyCheckApi {
  _FakeCheckApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<PregnancyCheck>> list() async => const [];
  @override
  Future<({List<PregnancyCheck> checks, List<OpenHeatTask> openTasks})> overview() async =>
      (checks: const <PregnancyCheck>[], openTasks: const <OpenHeatTask>[]);
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('Record heat check opens the form for that sow, right on the calendar', (tester) async {
    final bred = addCheckDays(todayString(), -20);
    final breeding = Breeding.fromJson({
      'id': 'b1',
      'sowId': 's1',
      'sowNumber': 'SEP 22',
      'breed': 'Landrace',
      'breedingDate': bred,
      'gestationDays': 114,
      'expectedFarrowingDate': addCheckDays(bred, 114),
      'boarId': '',
      'notes': '',
      'pregnancyStatus': 'pending',
      'breedingAttempts': [
        {'date': bred, 'boarId': '', 'result': 'pending'},
      ],
      'completed': false,
      'ownerId': 'owner-1',
    });
    final heat = heatWindowEntries([breeding], const [], {}, todayString()).first;
    final controller = PregnancyCheckController(api: _FakeCheckApi());

    await tester.pumpWidget(ChangeNotifierProvider<AuthController>.value(
      value: fakeAuthController(),
      child: MaterialApp(
        home: Scaffold(
          body: Builder(
            builder: (context) => TextButton(
              onPressed: () => openHeatWindowSheet(
                context,
                heat: heat,
                breeding: breeding,
                caretakerId: null,
                caretakerName: null,
                checks: const [],
                canRecord: true,
                canAssign: false,
                checkController: controller,
              ),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    ));
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('calHeatRecord')));
    await tester.pumpAndSettle();

    // The record form, named for her — still on the calendar.
    expect(find.text('Record heat check · SEP 22'), findsOneWidget);
  });
}
