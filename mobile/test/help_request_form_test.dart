// Login help → "Request help from the team": a short form (no login) that
// lands in the team's Admin page. The sheet shows only the team email.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/auth/login_help.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/services/user_api.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

class _FakeUserApi extends UserApi {
  _FakeUserApi() : super(ApiClient(tokenProvider: _noToken));
  Map<String, String>? sent;

  @override
  Future<void> sendHelpRequest({
    required String name,
    required String farmName,
    required String oldEmail,
    required String contactEmail,
    required String message,
  }) async {
    sent = {
      'name': name,
      'farmName': farmName,
      'oldEmail': oldEmail,
      'contactEmail': contactEmail,
      'message': message,
    };
  }
}

Future<_FakeUserApi> _open(WidgetTester tester) async {
  tester.view.physicalSize = const Size(393 * 3, 2400 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  final api = _FakeUserApi();
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(
          value: fakeAuthController(),
        ),
        Provider<UserApi>.value(value: api),
      ],
      child: MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () => showLoginHelpSheet(context),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    ),
  );
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
  return api;
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets(
    'the help sheet shows only the team email — no example phone number',
    (tester) async {
      await _open(tester);
      expect(find.text('sow2track.capstone@outlook.ph'), findsOneWidget);
      expect(find.text('(02) 8888-6236'), findsNothing);
    },
  );

  testWidgets(
    'needs a name and an email they can open now; then sends and says where the team replies',
    (tester) async {
      final api = await _open(tester);
      await tester.tap(find.byKey(const Key('loginHelpRequest')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('helpRequestForm')), findsOneWidget);

      await tester.ensureVisible(find.byKey(const Key('helpReqSend')));
      await tester.tap(find.byKey(const Key('helpReqSend')));
      await tester.pumpAndSettle();
      expect(find.text('Type your name.'), findsOneWidget);
      expect(find.text('Type an email you can open now.'), findsOneWidget);
      expect(api.sent, isNull);

      await tester.enterText(
        find.byKey(const Key('helpReqName')),
        'Ramon Dela Cruz',
      );
      await tester.enterText(find.byKey(const Key('helpReqFarm')), 'Demo Farm');
      await tester.enterText(
        find.byKey(const Key('helpReqContact')),
        'ramondelacruz@gmail.com',
      );
      await tester.ensureVisible(find.byKey(const Key('helpReqSend')));
      await tester.tap(find.byKey(const Key('helpReqSend')));
      await tester.pumpAndSettle();
      expect(api.sent?['name'], 'Ramon Dela Cruz');
      expect(api.sent?['contactEmail'], 'ramondelacruz@gmail.com');
      expect(find.byKey(const Key('helpRequestSent')), findsOneWidget);
      expect(find.textContaining('ramondelacruz@gmail.com'), findsOneWidget);
    },
  );
}
