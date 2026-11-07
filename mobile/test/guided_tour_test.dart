// The guided tour on the phone: the menu photo with one page lit per slide,
// Next / Back / Skip, "You're all set!" (See it again, Close); finishing or
// skipping it is remembered once; Settings opens it again; the Owner's
// welcome screen has Skip the tour.

import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/services/user_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/tour/guided_tour.dart';

import 'test_helpers/fake_auth.dart';

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);
  setUp(() => SharedPreferences.setMockInitialValues({}));

  late List<http.Request> calls;
  UserApi api({Object? tourSeenPhone = 'seen'}) {
    calls = [];
    return UserApi(
      ApiClient(
        tokenProvider: () async => 'token',
        farmIdProvider: () => 'f1',
        httpClient: MockClient((req) async {
          calls.add(req);
          final body = req.method == 'GET'
              ? {
                  'success': true,
                  'user': {
                    'uid': 'u1',
                    'role': 'Owner',
                    'tourSeen': {'web': null, 'phone': tourSeenPhone},
                  },
                }
              : {'success': true};
          return http.Response(
            jsonEncode(body),
            200,
            headers: {'content-type': 'application/json'},
          );
        }),
      ),
    );
  }

  Future<void> pump(
    WidgetTester tester,
    UserApi userApi,
    Widget home, {
    String uid = 'u1',
  }) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MultiProvider(
        providers: [
          ChangeNotifierProvider<AuthController>.value(
            value: fakeCaretakerAuthController(uid: uid),
          ),
          Provider<UserApi>.value(value: userApi),
        ],
        child: MaterialApp(home: home),
      ),
    );
    // The card slides up (starts on the next frame).
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 600));
  }

  testWidgets('Owner: 8 menu slides, Next / Back, Start using Sow2Track', (
    tester,
  ) async {
    await pump(tester, api(), const GuidedTourScreen(caretaker: false));
    expect(find.text('STEP 1 OF 8'), findsOneWidget);
    expect(find.text('Breeding & Farrowing'), findsOneWidget);
    expect(find.byKey(const Key('tourSpot')), findsOneWidget);
    expect(find.byKey(const Key('tourBack')), findsNothing);

    await tester.tap(find.byKey(const Key('tourNext')));
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.text('STEP 2 OF 8'), findsOneWidget);
    expect(find.text('Sows & Boars'), findsOneWidget);

    await tester.tap(find.byKey(const Key('tourBack')));
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.text('STEP 1 OF 8'), findsOneWidget);

    for (var i = 0; i < 7; i++) {
      await tester.tap(find.byKey(const Key('tourNext')));
      await tester.pump(const Duration(milliseconds: 600));
    }
    expect(find.text('Settings'), findsOneWidget);
    expect(find.text('Start using Sow2Track'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Caretaker: 7 slides', (tester) async {
    await pump(tester, api(), const GuidedTourScreen(caretaker: true));
    expect(find.text('STEP 1 OF 7'), findsOneWidget);
    expect(find.text('Farm Sows'), findsNothing);
    await tester.tap(find.byKey(const Key('tourNext')));
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.text('Farm Sows'), findsOneWidget);
  });

  testWidgets('Skip → "You’re all set!", remembered once; See it again', (
    tester,
  ) async {
    await pump(tester, api(), const GuidedTourScreen(caretaker: false));
    await tester.tap(find.byKey(const Key('tourSkip')));
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.text('You’re all set!'), findsOneWidget);
    final posts = calls.where((c) => c.method == 'POST').toList();
    expect(posts, hasLength(1));
    expect(posts.single.url.path, '/api/users/me/tour-seen');
    expect(jsonDecode(posts.single.body), {'platform': 'phone'});

    await tester.tap(find.byKey(const Key('tourAgain')));
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.text('STEP 1 OF 8'), findsOneWidget);
  });

  testWidgets('a new account sees it by itself once', (tester) async {
    final newApi = api(tourSeenPhone: null);
    await pump(
      tester,
      newApi,
      Builder(
        builder: (context) => Scaffold(
          body: TextButton(
            onPressed: () => showPhoneTourOnce(context, caretaker: false),
            child: const Text('home'),
          ),
        ),
      ),
      uid: 'new-owner',
    );
    await tester.tap(find.text('home'));
    // The server answers (real async), then the tour opens.
    await tester.runAsync(
      () => Future<void>.delayed(const Duration(milliseconds: 100)),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 800));
    expect(find.text('STEP 1 OF 8'), findsOneWidget);
  });

  testWidgets('an account that saw it: nothing opens by itself', (
    tester,
  ) async {
    await pump(
      tester,
      api(tourSeenPhone: '2026-11-09T00:00:00.000Z'),
      Builder(
        builder: (context) => Scaffold(
          body: TextButton(
            onPressed: () => showPhoneTourOnce(context, caretaker: false),
            child: const Text('home'),
          ),
        ),
      ),
      uid: 'old-owner',
    );
    await tester.tap(find.text('home'));
    // The server answers (real async), then the tour opens.
    await tester.runAsync(
      () => Future<void>.delayed(const Duration(milliseconds: 100)),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 800));
    expect(find.text('STEP 1 OF 8'), findsNothing);
  });
}
