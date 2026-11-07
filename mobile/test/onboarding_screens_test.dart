// The new sign-in / first-time screens at a small phone size: each builds
// with no layout errors (overflow), and shows its key parts.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/auth/about_sheet.dart';
import 'package:mobile/auth/signup_screen.dart';
import 'package:mobile/auth/welcome_screens.dart';
import 'package:mobile/caretakers/widgets/not_joined_farm_view.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/api_exception.dart';
import 'package:mobile/core/theme.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/services/my_caretaker_api.dart';
import 'package:mobile/services/my_home_api.dart';
import 'package:mobile/shared/widgets/role_selector.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/my_caretaker_controller.dart';
import 'package:mobile/state/my_home_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

class _FakeMyCaretakerApi extends MyCaretakerApi {
  _FakeMyCaretakerApi(this.mine) : super(ApiClient(tokenProvider: _noToken));

  final Caretaker? mine;

  @override
  Future<Caretaker> fetchMine() async =>
      mine ?? (throw ApiException('No caretaker invitation found for this account.', statusCode: 404));
}

Caretaker _pending() => Caretaker.fromJson({
      'id': 'inv-a',
      'ownerId': 'owner-1',
      'email': 'juan@farm.com',
      'status': 'pending',
      'farrowingAccess': false,
      'invitedAt': '2026-01-01T00:00:00.000Z',
      'farmId': 'farm-1',
      'farmName': 'Demo Farm',
      'ownerName': 'Ramon Dela Cruz',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

Future<void> _pump(WidgetTester tester, Widget home, {Caretaker? mine}) async {
  await tester.binding.setSurfaceSize(const Size(360, 740));
  addTearDown(() => tester.binding.setSurfaceSize(null));
  final caretaker = MyCaretakerController(api: _FakeMyCaretakerApi(mine));
  await caretaker.load();
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<MyCaretakerController>.value(value: caretaker),
        ChangeNotifierProvider<MyHomeController>.value(
          value: MyHomeController(api: MyHomeApi(ApiClient(tokenProvider: _noToken))),
        ),
      ],
      child: MaterialApp(theme: Sow2TrackTheme.light(), home: home),
    ),
  );
  await tester.pump();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('Create account: role cards, caretaker hides Farm name and shows the email hint', (tester) async {
    await _pump(tester, const SignUpScreen());
    expect(tester.takeException(), isNull);
    expect(find.byKey(const Key('roleCard-owner')), findsOneWidget);
    expect(find.byKey(const Key('aboutLink')), findsOneWidget);
    expect(find.byKey(const Key('signupAddPhone')), findsOneWidget);

    await tester.tap(find.byKey(const Key('roleCard-caretaker')));
    // Farm name and Add a phone slide away.
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.byKey(const Key('signupCaretakerEmailHint')), findsOneWidget);
    expect(find.byKey(const Key('signupAddPhone')), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('About sheet: Features and How to use follow the Owner / Caretaker pill', (tester) async {
    await _pump(
      tester,
      Builder(
        builder: (context) => Scaffold(
          body: Center(
            child: ElevatedButton(
              onPressed: () => showAboutSow2TrackSheet(context, role: SignUpRole.caretaker),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('aboutFeaturesCaretaker')), findsOneWidget);

    await tester.tap(find.byKey(const Key('aboutRole-owner')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('aboutFeaturesOwner')), findsOneWidget);
    expect(find.text('The website also has a Dashboard (farm summary) and Sow Analytics (charts and reports).'), findsOneWidget);

    await tester.tap(find.byKey(const Key('aboutTab-2')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('aboutHowToOwner')), findsOneWidget);
    expect(find.text('Step 1 of 5'), findsOneWidget);

    await tester.tap(find.byKey(const Key('aboutRole-caretaker')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('aboutHowToCaretaker')), findsOneWidget);

    await tester.tap(find.byKey(const Key('aboutTab-1')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('aboutRolesTable')), findsOneWidget);
    expect(find.byKey(const Key('aboutRole-owner')), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Verify email and both welcome screens build at phone size', (tester) async {
    await _pump(tester, VerifyEmailScreen(role: SignUpRole.owner, onContinue: () {}));
    expect(find.text('Check your inbox'), findsOneWidget);
    expect(find.byKey(const Key('verifyResend')), findsOneWidget);
    expect(tester.takeException(), isNull);

    await _pump(tester, OwnerWelcomeScreen(onContinue: () {}, onSkip: () async {}));
    expect(find.text('Keep track of your sows'.toUpperCase()), findsOneWidget);
    expect(find.byKey(const Key('ownerWelcomeContinue')), findsOneWidget);
    expect(tester.takeException(), isNull);

    await _pump(tester, const CaretakerJoinedScreen(farmName: 'Demo Farm', ownerName: 'Ramon Dela Cruz'));
    expect(find.text('Owner: Ramon Dela Cruz'), findsOneWidget);
    expect(find.text('Always'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Home before joining: waiting card with the email, or the invitation card', (tester) async {
    await _pump(tester, const Scaffold(body: NotJoinedHomePreview()));
    expect(find.byKey(const Key('notJoinedWaitingCard')), findsOneWidget);
    expect(find.text('No sows in gestation'), findsOneWidget);
    expect(tester.takeException(), isNull);

    await _pump(tester, const Scaffold(body: NotJoinedHomePreview()), mine: _pending());
    expect(find.byKey(const Key('notJoinedInvitedCard')), findsOneWidget);
    expect(find.text('Demo Farm invited you'), findsOneWidget);
    expect(find.byKey(const Key('notJoinedViewInvitation')), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
