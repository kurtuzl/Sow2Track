// Notification Settings — one sheet, one Save: each switch with its timing
// right under it, grouped Sows / Work / Team (Team is the Owner's). Saves
// one PATCH with every setting, never dropping one it didn't touch.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/shared/widgets/menu_select.dart';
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

Future<void> _pumpHost(WidgetTester tester, _FakeUserApi api, {AuthController? auth, Size size = const Size(390, 1400)}) async {
  await tester.binding.setSurfaceSize(size);
  addTearDown(() => tester.binding.setSurfaceSize(null));

  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: auth ?? fakeOwnerAuthController()),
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

Future<void> _pick(WidgetTester tester, Key picker, String option) async {
  await tester.ensureVisible(find.byKey(picker));
  await tester.pumpAndSettle();
  await tester.tap(find.descendant(of: find.byKey(picker), matching: find.byType(AppMenuButton<int>)));
  await tester.pumpAndSettle();
  await tester.tap(find.text(option).last);
  await tester.pumpAndSettle();
}

Future<void> _save(WidgetTester tester) async {
  final save = find.widgetWithText(ElevatedButton, 'Save Settings');
  await tester.ensureVisible(save);
  await tester.pumpAndSettle();
  await tester.tap(save);
  await tester.pumpAndSettle();
}

Switch _switchIn(WidgetTester tester, Key tile) =>
    tester.widget<Switch>(find.descendant(of: find.byKey(tile), matching: find.byType(Switch)));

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

  testWidgets('one sheet: Sows / Work / Team, timings under their switches, no Notification Timing',
      (tester) async {
    await _pumpHost(tester, _FakeUserApi(_base));
    expect(tester.takeException(), isNull);

    expect(find.text('SOWS'), findsOneWidget);
    expect(find.text('WORK'), findsOneWidget);
    expect(find.text('TEAM'), findsOneWidget);
    expect(find.byKey(const Key('nsFarrowingDays')), findsOneWidget);
    expect(find.byKey(const Key('heatReminderTimeRow')), findsOneWidget);
    expect(find.byKey(const Key('nsTaskMinutes')), findsOneWidget);
    expect(find.text('Notification Timing'), findsNothing);
    expect(find.text('Immediately'), findsNothing);
    expect(find.widgetWithText(ElevatedButton, 'Save Settings'), findsOneWidget);
  });

  testWidgets('a caretaker sees no Team (Caretaker updates)', (tester) async {
    await _pumpHost(tester, _FakeUserApi(_base), auth: fakeCaretakerAuthController(uid: 'ct-1'));
    expect(find.text('TEAM'), findsNothing);
    expect(find.byKey(const Key('nsCaretaker')), findsNothing);
    expect(find.textContaining('given to you'), findsWidgets);
    // Their heat checks come as tasks: no Heat check reminders row; the
    // morning time sits under Task & care; owner messages always come.
    expect(find.byKey(const Key('nsHeat')), findsNothing);
    expect(find.byKey(const Key('nsMorningTime')), findsOneWidget);
    expect(find.text('Task & care reminders'), findsOneWidget);
    expect(find.byKey(const Key('nsOwnerMessages')), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('the Owner sees Heat check reminders with their morning time, and no caretaker note', (tester) async {
    await _pumpHost(tester, _FakeUserApi(_base));
    expect(find.byKey(const Key('nsHeat')), findsOneWidget);
    expect(find.text('Your morning time: heat checks, today\'s care, and new heat check tasks.'), findsOneWidget);
    expect(find.byKey(const Key('nsMorningTime')), findsNothing);
    expect(find.byKey(const Key('nsOwnerMessages')), findsNothing);
  });

  testWidgets('saves a timing change and a switch change together, in one PATCH', (tester) async {
    final api = _FakeUserApi(_base);
    await _pumpHost(tester, api);

    await _pick(tester, const Key('nsTaskMinutes'), 'At task time');
    final caretakerSwitch = find.descendant(of: find.byKey(const Key('nsCaretaker')), matching: find.byType(Switch));
    await tester.ensureVisible(caretakerSwitch);
    await tester.pumpAndSettle();
    await tester.tap(caretakerSwitch);
    await tester.pumpAndSettle();
    await _save(tester);

    expect(api.updateMeCalls, hasLength(1));
    expect(api.updateMeCalls.single.taskReminderMinutes, 0);
    expect(api.updateMeCalls.single.caretakerActivity, isFalse);
  });

  testWidgets('a switch off greys its timing and makes it untappable', (tester) async {
    await _pumpHost(tester, _FakeUserApi(_base));

    await tester.tap(find.descendant(of: find.byKey(const Key('nsFarrowing')), matching: find.byType(Switch)));
    await tester.pumpAndSettle();
    expect(_switchIn(tester, const Key('nsFarrowing')).value, isFalse);

    final ignore = tester.widget<IgnorePointer>(
      find.ancestor(of: find.byKey(const Key('nsFarrowingDays')), matching: find.byType(IgnorePointer)).first,
    );
    expect(ignore.ignoring, isTrue);
  });

  testWidgets('changing one setting does not drop any other', (tester) async {
    final api = _FakeUserApi(
      _base.copyWith(farrowingReminders: false, sowAttentionAlerts: false, farrowingPrepDays: 14),
    );
    await _pumpHost(tester, api);

    await _pick(tester, const Key('nsTaskMinutes'), 'At task time');
    await _save(tester);

    final saved = api.updateMeCalls.single;
    expect(saved.farrowingReminders, isFalse);
    expect(saved.taskReminders, isTrue);
    expect(saved.sowAttentionAlerts, isFalse);
    expect(saved.caretakerActivity, isTrue);
    expect(saved.farrowingPrepDays, 14);
    expect(saved.taskReminderDays, 1);
    expect(saved.taskReminderMinutes, 0);
  });

  testWidgets('fits a small phone (360 dp) with no overflow', (tester) async {
    await _pumpHost(tester, _FakeUserApi(_base), size: const Size(360, 1400));
    expect(tester.takeException(), isNull);
  });
}
