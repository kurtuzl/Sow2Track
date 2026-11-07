// Issue 10 — Farm Invitation modal. Widget tests for `showFarmInvitationSheet`
// and `FarmInvitationScreen`'s content, covering what changed (modal instead
// of a full page) and what must keep working exactly as before (live fetch by
// the exact caretakerId, Accept/Decline via the ID-specific flow, stale
// handling, 409 handling). Follows this project's Provider-based widget-test
// convention (see `reproductive_history_test.dart`).

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/farm_invitation_screen.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/api_exception.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/services/my_caretaker_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/my_caretaker_controller.dart';

import 'test_helpers/fake_auth.dart';
import 'test_helpers/lucide_finder.dart';
import 'package:mobile/shared/widgets/lucide_icons.dart';

Future<String?> _noToken() async => null;

Caretaker _caretaker({
  String id = 'inv-a',
  String status = 'pending',
  String farmName = 'Green Valley Farm',
  String ownerName = 'Test Owner A',
}) =>
    Caretaker.fromJson({
      'id': id,
      'ownerId': 'owner-1',
      'email': 'maria@farm.com',
      'status': status,
      'farrowingAccess': false,
      'invitedAt': '2026-01-01T00:00:00.000Z',
      'joinedAt': status == 'active' ? '2026-01-02T00:00:00.000Z' : null,
      'farmId': 'farm-1',
      'farmName': farmName,
      'ownerName': ownerName,
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

class _FakeMyCaretakerApi extends MyCaretakerApi {
  _FakeMyCaretakerApi() : super(ApiClient(tokenProvider: _noToken));

  final Map<String, Caretaker> byId = {};
  final List<String> fetchByIdCalls = [];
  final List<String> acceptByIdCalls = [];
  final List<String> declineByIdCalls = [];
  Object? acceptByIdError;
  Object? declineByIdError;

  @override
  Future<Caretaker> fetchMine() async =>
      throw ApiException('No caretaker invitation found for this account.', statusCode: 404);

  @override
  Future<Caretaker> fetchById(String id) async {
    fetchByIdCalls.add(id);
    final found = byId[id];
    if (found == null) throw ApiException('Invitation not found.', statusCode: 404);
    return found;
  }

  @override
  Future<Caretaker> acceptById(String id) async {
    acceptByIdCalls.add(id);
    if (acceptByIdError != null) throw acceptByIdError!;
    final updated = _caretaker(id: id, status: 'active', farmName: byId[id]?.farmName ?? '');
    byId[id] = updated;
    return updated;
  }

  @override
  Future<Caretaker> declineById(String id) async {
    declineByIdCalls.add(id);
    if (declineByIdError != null) throw declineByIdError!;
    final updated = _caretaker(id: id, status: 'declined', farmName: byId[id]?.farmName ?? '');
    byId[id] = updated;
    return updated;
  }
}

Future<MyCaretakerController> _pumpHost(
  WidgetTester tester,
  _FakeMyCaretakerApi api, {
  required String caretakerId,
}) async {
  // The sheet's content (icon+subtitle, two info cards, Accept/Decline) is
  // taller than the default 800x600 test surface, which would push the
  // buttons below the visible viewport and out of tap range.
  await tester.binding.setSurfaceSize(const Size(800, 1400));
  addTearDown(() => tester.binding.setSurfaceSize(null));

  final controller = MyCaretakerController(api: api);
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<MyCaretakerController>.value(value: controller),
      ],
      child: MaterialApp(
        // The green header's leaves and the invitation dot move forever; with
        // the phone's "remove animations" on they stay still, so pumpAndSettle ends.
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context).copyWith(disableAnimations: true),
          child: child!,
        ),
        home: Builder(
          builder: (context) => Scaffold(
            body: Center(
              child: ElevatedButton(
                onPressed: () =>
                    showFarmInvitationSheet(context, caretakerId: caretakerId),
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
  return controller;
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('opens as a modal bottom sheet, not a full page', (tester) async {
    final api = _FakeMyCaretakerApi()..byId['inv-a'] = _caretaker();
    await _pumpHost(tester, api, caretakerId: 'inv-a');

    // A modal sheet, over the host page...
    expect(find.byType(BottomSheet), findsOneWidget);
    // ...never a second full-page Scaffold pushed on top of it.
    expect(find.byType(Scaffold), findsOneWidget);
  });

  testWidgets('fetches and displays the exact caretakerId from the notification', (tester) async {
    final api = _FakeMyCaretakerApi()
      ..byId['farm-b-inv'] = _caretaker(
        id: 'farm-b-inv',
        farmName: 'Blue Ridge Farm',
        ownerName: 'Test Owner B',
      )
      ..byId['farm-a-inv'] = _caretaker(id: 'farm-a-inv', farmName: 'Green Valley Farm');
    await _pumpHost(tester, api, caretakerId: 'farm-b-inv');

    expect(api.fetchByIdCalls, ['farm-b-inv']);
    expect(find.textContaining('Blue Ridge Farm'), findsWidgets);
    // "**Test Owner B** invited you to help on Blue Ridge Farm…" (bold name).
    expect(find.textContaining('Test Owner B', findRichText: true), findsOneWidget);
  });

  testWidgets('dismissing the sheet (back) leaves the invitation pending — no action calls',
      (tester) async {
    final api = _FakeMyCaretakerApi()..byId['inv-a'] = _caretaker();
    await _pumpHost(tester, api, caretakerId: 'inv-a');

    // Sheet's own close (X) button dismisses it.
    await tester.tap(findLucide(Lucide.x));
    await tester.pumpAndSettle();

    expect(find.byType(BottomSheet), findsNothing);
    expect(api.acceptByIdCalls, isEmpty);
    expect(api.declineByIdCalls, isEmpty);
  });

  testWidgets('Accept calls acceptById with the exact id, closes the sheet and shows "Welcome to the team"',
      (tester) async {
    final api = _FakeMyCaretakerApi()..byId['inv-a'] = _caretaker();
    await _pumpHost(tester, api, caretakerId: 'inv-a');

    final acceptButton = find.widgetWithText(ElevatedButton, 'Accept Invitation');
    await tester.ensureVisible(acceptButton);
    await tester.pumpAndSettle();
    await tester.tap(acceptButton);
    await tester.pumpAndSettle();

    expect(api.acceptByIdCalls, ['inv-a']);
    // The sheet is gone; the full-screen welcome names the farm and owner.
    expect(find.text('Accept Invitation'), findsNothing);
    expect(find.textContaining("You're now part of Green Valley Farm."), findsOneWidget);
    expect(find.text('Owner: Test Owner A'), findsOneWidget);

    // Continue: the guided tour takes its place (its ring keeps breathing,
    // so no pumpAndSettle).
    await tester.tap(find.byKey(const Key('caretakerJoinedHome')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.textContaining("You're now part of Green Valley Farm."), findsNothing);
    expect(find.text('STEP 1 OF 7'), findsOneWidget);
  });

  testWidgets('the sheet lists what a caretaker can do: anytime vs only when the owner gives it', (tester) async {
    final api = _FakeMyCaretakerApi()..byId['inv-a'] = _caretaker();
    await _pumpHost(tester, api, caretakerId: 'inv-a');

    // Two groups of three tiles: anytime, and only when the owner gives it.
    expect(find.text('ANYTIME, ON ANY SOW'), findsOneWidget);
    expect(find.textContaining('GIVES THEM TO YOU'), findsOneWidget);
    expect(find.text('Tasks'), findsOneWidget);
  });

  testWidgets('Decline shows a confirm dialog, then calls declineById with the exact id',
      (tester) async {
    final api = _FakeMyCaretakerApi()..byId['inv-a'] = _caretaker();
    await _pumpHost(tester, api, caretakerId: 'inv-a');

    final declineButton = find.widgetWithText(TextButton, 'Decline');
    await tester.ensureVisible(declineButton);
    await tester.pumpAndSettle();
    await tester.tap(declineButton);
    await tester.pumpAndSettle();

    // Confirmation dialog — confirm the destructive action.
    await tester.tap(find.widgetWithText(ElevatedButton, 'Decline'));
    await tester.pumpAndSettle();

    expect(api.declineByIdCalls, ['inv-a']);
  });

  testWidgets('a stale (already-accepted) invitation shows no Accept/Decline controls',
      (tester) async {
    final api = _FakeMyCaretakerApi()..byId['inv-a'] = _caretaker(status: 'active');
    await _pumpHost(tester, api, caretakerId: 'inv-a');

    expect(find.text('Accept Invitation'), findsNothing);
    expect(find.widgetWithText(OutlinedButton, 'Decline'), findsNothing);
    expect(find.textContaining('caretaker of'), findsOneWidget);
  });

  testWidgets('a stale (already-declined) invitation shows no Accept/Decline controls',
      (tester) async {
    final api = _FakeMyCaretakerApi()..byId['inv-a'] = _caretaker(status: 'declined');
    await _pumpHost(tester, api, caretakerId: 'inv-a');

    expect(find.text('Accept Invitation'), findsNothing);
    expect(find.widgetWithText(OutlinedButton, 'Decline'), findsNothing);
  });

  testWidgets('a 409 on Accept (one-farm rule / stale) reloads live state instead of erroring',
      (tester) async {
    final api = _FakeMyCaretakerApi()
      ..byId['inv-a'] = _caretaker()
      ..acceptByIdError = ApiException('nope', statusCode: 409);
    await _pumpHost(tester, api, caretakerId: 'inv-a');

    final acceptButton = find.widgetWithText(ElevatedButton, 'Accept Invitation');
    await tester.ensureVisible(acceptButton);
    await tester.pumpAndSettle();
    await tester.tap(acceptButton);
    await tester.pumpAndSettle();

    // The 409 path re-fetches the live invitation rather than assuming
    // success or just showing a dead-end error.
    expect(api.fetchByIdCalls, ['inv-a', 'inv-a']);

    // Regression guard: `_busy` must be reset once the reload completes —
    // the button shows its label again, not stuck on an infinite spinner
    // (this used to hang `pumpAndSettle` forever before the fix).
    expect(find.text('Accept Invitation'), findsOneWidget);
    expect(find.byType(CircularProgressIndicator), findsNothing);
    expect(
      tester.widget<ElevatedButton>(find.widgetWithText(ElevatedButton, 'Accept Invitation')).enabled,
      isTrue,
    );
  });
}
