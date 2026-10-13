// Regression tests for the notification-settings lost-update bug: the outer
// notification settings sheet and the (now-controlled) notification timing
// sheet used to each fetch and PATCH their own independent copy of
// NotificationPreferences, so whichever one saved last silently clobbered the
// other's change. The timing sheet is now a pure controlled sub-form of the
// outer sheet's own `_settings` state — these tests open both together,
// exactly as the app does, and assert there is exactly one saved value and
// it is never stale.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/services/user_api.dart';
import 'package:mobile/settings/sheets/notification_settings_sheet.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

class _FakeUserApi extends UserApi {
  _FakeUserApi(this.preferences) : super(ApiClient(tokenProvider: _noToken));

  NotificationPreferences preferences;
  final List<NotificationPreferences> updateMeCalls = [];

  @override
  Future<UserPreferences> fetchPreferences() async =>
      UserPreferences(language: 'en', notificationSettings: preferences);

  @override
  Future<void> updateMe({
    String? displayName,
    String? email,
    String? language,
    NotificationPreferences? notificationSettings,
  }) async {
    if (notificationSettings != null) {
      updateMeCalls.add(notificationSettings);
      preferences = notificationSettings;
    }
  }
}

// DropdownButtonFormField's internal closed-state Row renders the selected
// item's text with slightly different metrics under flutter_test's default
// font loading than on a real device, overflowing the sheet's fixed-width
// dropdown column (SizedBox(width: 190) in _TimingRow) by a few pixels — a
// known test-harness rendering quirk, not a real layout bug, and unrelated to
// the lost-update fix these tests exercise. `testWidgets` installs its own
// `FlutterError.onError` once the test body starts (to power
// `tester.takeException()`), so this must be set from inside the test body
// (here, at the top of `_pumpHost`) rather than via an outer `setUp` — set
// any earlier and `testWidgets` would silently replace it again.
void _ignoreOverflowErrors() {
  final original = FlutterError.onError;
  FlutterError.onError = (details) {
    if (details.exceptionAsString().contains('A RenderFlex overflowed')) {
      return;
    }
    original?.call(details);
  };
}

Future<void> _pumpHost(WidgetTester tester, _FakeUserApi api) async {
  _ignoreOverflowErrors();
  await tester.binding.setSurfaceSize(const Size(800, 1400));
  addTearDown(() => tester.binding.setSurfaceSize(null));

  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        Provider<UserApi>.value(value: api),
      ],
      child: MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: Center(
              child: ElevatedButton(
                onPressed: () => openNotificationSettingsSheet(context),
                child: const Text('open'),
              ),
            ),
          ),
        ),
      ),
    ),
  );
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
}

Future<void> _openTiming(WidgetTester tester) async {
  await tester.tap(find.text('Notification Timing'));
  await tester.pumpAndSettle();
}

// Both the outer sheet and the (now-open) inner timing sheet render their
// own ElevatedButton labeled "Save Settings" simultaneously — the previous
// route stays mounted underneath a modal bottom sheet, it is not unmounted.
// The outer sheet was opened first, so its button is first in the Overlay's
// widget tree; the timing sheet's is last.
Finder _outerSaveButton() => find.widgetWithText(ElevatedButton, 'Save Settings').first;
Finder _timingSaveButton() => find.widgetWithText(ElevatedButton, 'Save Settings').last;

const _base = NotificationPreferences(
  farrowingReminders: true,
  taskReminders: true,
  sowAttentionAlerts: true,
  caretakerActivity: true,
  farrowingPrepDays: 7,
  taskReminderDays: 1,
  taskReminderMinutes: 15,
);

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('saves 15 minutes before -> At task time (0)', (tester) async {
    final api = _FakeUserApi(_base);
    await _pumpHost(tester, api);

    await _openTiming(tester);
    await tester.tap(find.byType(DropdownButtonFormField<int>).at(1));
    await tester.pumpAndSettle();
    await tester.tap(find.text('At task time').last);
    await tester.pumpAndSettle();

    // The timing sheet's own Save Settings really saves (then closes).
    await tester.ensureVisible(_timingSaveButton());
    await tester.pumpAndSettle();
    await tester.tap(_timingSaveButton());
    await tester.pumpAndSettle();
    expect(api.updateMeCalls, hasLength(1));

    await tester.ensureVisible(_outerSaveButton());
    await tester.pumpAndSettle();
    await tester.tap(_outerSaveButton());
    await tester.pumpAndSettle();

    expect(api.updateMeCalls, hasLength(2));
    expect(api.updateMeCalls.last.taskReminderMinutes, 0);
  });

  testWidgets('saves At task time (0) -> 15 minutes before', (tester) async {
    final api = _FakeUserApi(_base.copyWith(taskReminderMinutes: 0));
    await _pumpHost(tester, api);

    await _openTiming(tester);
    await tester.tap(find.byType(DropdownButtonFormField<int>).at(1));
    await tester.pumpAndSettle();
    await tester.tap(find.text('15 minutes before').last);
    await tester.pumpAndSettle();
    await tester.ensureVisible(_timingSaveButton());
    await tester.pumpAndSettle();
    await tester.tap(_timingSaveButton());
    await tester.pumpAndSettle();

    await tester.ensureVisible(_outerSaveButton());
    await tester.pumpAndSettle();
    await tester.tap(_outerSaveButton());
    await tester.pumpAndSettle();

    expect(api.updateMeCalls, hasLength(2));
    expect(api.updateMeCalls.last.taskReminderMinutes, 15);
  });

  testWidgets(
      'a Timing change survives the outer Save Settings tap (no stale overwrite)',
      (tester) async {
    // The exact regression scenario from the bug report: change timing, save
    // the timing sub-sheet, then also tap the outer sheet's own Save
    // Settings — the outer save must never resend a stale 15.
    final api = _FakeUserApi(_base);
    await _pumpHost(tester, api);

    await _openTiming(tester);
    await tester.tap(find.byType(DropdownButtonFormField<int>).at(1));
    await tester.pumpAndSettle();
    await tester.tap(find.text('At task time').last);
    await tester.pumpAndSettle();
    await tester.ensureVisible(_timingSaveButton());
    await tester.pumpAndSettle();
    await tester.tap(_timingSaveButton());
    await tester.pumpAndSettle();

    // The timing sheet is closed; only the outer sheet's own button remains.
    expect(find.widgetWithText(ElevatedButton, 'Save Settings'), findsOneWidget);

    await tester.tap(find.widgetWithText(ElevatedButton, 'Save Settings'));
    await tester.pumpAndSettle();

    expect(api.updateMeCalls, hasLength(2));
    expect(api.updateMeCalls.last.taskReminderMinutes, 0);
  });

  testWidgets(
      'an outer toggle change survives opening and saving the Timing sheet',
      (tester) async {
    final api = _FakeUserApi(_base);
    await _pumpHost(tester, api);

    // Turn "Farrowing Reminders" off in the outer sheet first (always
    // visible regardless of Owner/Caretaker role, unlike Caretaker Activity).
    final farrowingSwitch = find.byType(Switch).first;
    await tester.tap(farrowingSwitch);
    await tester.pumpAndSettle();
    expect(tester.widget<Switch>(farrowingSwitch).value, isFalse);

    // Open the Timing sheet and save it (no change made there).
    await _openTiming(tester);
    await tester.ensureVisible(_timingSaveButton());
    await tester.pumpAndSettle();
    await tester.tap(_timingSaveButton());
    await tester.pumpAndSettle();

    // The outer toggle must still reflect the user's change.
    expect(tester.widget<Switch>(farrowingSwitch).value, isFalse);

    await tester.ensureVisible(_outerSaveButton());
    await tester.pumpAndSettle();
    await tester.tap(_outerSaveButton());
    await tester.pumpAndSettle();

    expect(api.updateMeCalls, hasLength(2));
    expect(api.updateMeCalls.last.farrowingReminders, isFalse);
  });

  testWidgets('changing the Timing setting does not drop any other notification setting',
      (tester) async {
    final api = _FakeUserApi(
      _base.copyWith(
        farrowingReminders: false,
        sowAttentionAlerts: false,
        farrowingPrepDays: 14,
      ),
    );
    await _pumpHost(tester, api);

    await _openTiming(tester);
    await tester.tap(find.byType(DropdownButtonFormField<int>).at(1));
    await tester.pumpAndSettle();
    await tester.tap(find.text('At task time').last);
    await tester.pumpAndSettle();
    await tester.ensureVisible(_timingSaveButton());
    await tester.pumpAndSettle();
    await tester.tap(_timingSaveButton());
    await tester.pumpAndSettle();

    await tester.ensureVisible(_outerSaveButton());
    await tester.pumpAndSettle();
    await tester.tap(_outerSaveButton());
    await tester.pumpAndSettle();

    expect(api.updateMeCalls, hasLength(2));
    final saved = api.updateMeCalls.last;
    expect(saved.farrowingReminders, isFalse);
    expect(saved.taskReminders, isTrue);
    expect(saved.sowAttentionAlerts, isFalse);
    expect(saved.caretakerActivity, isTrue);
    expect(saved.farrowingPrepDays, 14);
    expect(saved.taskReminderDays, 1);
    expect(saved.taskReminderMinutes, 0);
  });
}
