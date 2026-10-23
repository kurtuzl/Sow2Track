// Caretaker app can't load: plain words (never the server address), a big
// Try again, and Log Out as a quiet way out.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/caretaker_root_screen.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/api_exception.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/services/my_caretaker_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/my_caretaker_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

class _FailingApi extends MyCaretakerApi {
  _FailingApi(this.error) : super(ApiClient(tokenProvider: _noToken));
  final Object error;
  int calls = 0;

  @override
  Future<Caretaker> fetchMine() async {
    calls++;
    throw error;
  }
}

Future<_FailingApi> _pump(WidgetTester tester, Object error) async {
  final api = _FailingApi(error);
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeCaretakerAuthController()),
        ChangeNotifierProvider(create: (_) => MyCaretakerController(api: api)),
      ],
      child: const MaterialApp(home: CaretakerRootScreen()),
    ),
  );
  await tester.pumpAndSettle();
  return api;
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('no connection: friendly words, Try again reloads', (tester) async {
    final api = await _pump(
      tester,
      ApiException('Cannot reach the API at http://10.0.2.2:5000. Is the backend running?'),
    );
    expect(find.text("Can't connect right now"), findsOneWidget);
    expect(find.textContaining('Your farm records are safe'), findsOneWidget);
    expect(find.textContaining('10.0.2.2'), findsNothing);
    expect(find.byKey(const Key('caretakerLoadLogOut')), findsOneWidget);

    await tester.tap(find.byKey(const Key('caretakerLoadRetry')));
    await tester.pumpAndSettle();
    expect(api.calls, 2);
  });

  testWidgets('the server answered with an error: says so, not "no internet"',
      (tester) async {
    await _pump(tester, ApiException('boom', statusCode: 500));
    expect(find.text("Couldn't load your farm"), findsOneWidget);
    expect(find.text("Can't connect right now"), findsNothing);
  });
}
