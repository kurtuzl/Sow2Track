// Settings → Delete account: the warning (real counts, Cancel / Proceed),
// then the typed code + password; a wrong password says so. Same as Web.

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/services/auth_service.dart';
import 'package:mobile/services/user_api.dart';
import 'package:mobile/settings/sheets/delete_account_flow.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

class _FakeUserApi extends UserApi {
  _FakeUserApi() : super(ApiClient(tokenProvider: _noToken));

  @override
  Future<Map<String, dynamic>> fetchDeletePreview() async => {
        'role': 'Owner',
        'farms': [
          {
            'id': 'f1',
            'name': 'Green Valley Farm',
            'sows': 24,
            'boars': 3,
            'breedings': 41,
            'healthChecks': 12,
            'tasks': 8,
            'caretakers': 2,
          },
        ],
      };
}

class _NoAuthStream extends AuthService {
  _NoAuthStream({required super.userApi});

  @override
  Stream<User?> authStateChanges() => const Stream.empty();
}

class _DeletingAuth extends AuthController {
  _DeletingAuth(UserApi api) : super(_NoAuthStream(userApi: api), api);

  final List<String> passwords = [];

  @override
  Future<void> deleteAccount(String password) async {
    passwords.add(password);
    throw FirebaseAuthException(code: 'invalid-credential');
  }
}

Future<_DeletingAuth> _pump(WidgetTester tester) async {
  final api = _FakeUserApi();
  final auth = _DeletingAuth(api);
  tester.view.physicalSize = const Size(390, 1200);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: auth),
        Provider<UserApi>.value(value: api),
      ],
      child: MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () => openDeleteAccountFlow(context),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    ),
  );
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
  return auth;
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('warns with real counts first, then asks for code + password',
      (tester) async {
    await _pump(tester);
    expect(
      find.textContaining(
        'Green Valley Farm: 24 sows, 3 boars, 41 breedings, 12 health checks, 8 tasks',
      ),
      findsOneWidget,
    );
    expect(find.textContaining('2 caretaker(s) will lose access'), findsOneWidget);
    expect(find.text("This can't be undone."), findsOneWidget);

    await tester.tap(find.byKey(const Key('deleteAccountProceed')));
    await tester.pumpAndSettle();

    ElevatedButton confirm() => tester.widget<ElevatedButton>(
          find.byKey(const Key('deleteAccountConfirm')),
        );
    final code = tester
        .widget<Text>(find.byKey(const Key('deleteAccountCodeText')))
        .data!;
    await tester.enterText(find.byKey(const Key('deleteAccountCodeInput')), code);
    await tester.pump();
    expect(confirm().onPressed, isNull); // still needs the password
    await tester.enterText(find.byKey(const Key('deleteAccountPassword')), 'secret1');
    await tester.pump();
    expect(confirm().onPressed, isNotNull);
  });

  testWidgets('a wrong password says so and the window stays open',
      (tester) async {
    final auth = await _pump(tester);
    await tester.tap(find.byKey(const Key('deleteAccountProceed')));
    await tester.pumpAndSettle();
    final code = tester
        .widget<Text>(find.byKey(const Key('deleteAccountCodeText')))
        .data!;
    await tester.enterText(find.byKey(const Key('deleteAccountCodeInput')), code);
    await tester.enterText(find.byKey(const Key('deleteAccountPassword')), 'wrong');
    await tester.pump();
    await tester.tap(find.byKey(const Key('deleteAccountConfirm')));
    await tester.pumpAndSettle();

    expect(auth.passwords, ['wrong']);
    expect(find.byKey(const Key('deleteAccountError')), findsOneWidget);
    expect(find.byKey(const Key('deleteAccountCode')), findsOneWidget);
  });
}
