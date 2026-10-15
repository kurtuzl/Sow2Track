// Who records a farrowing — same rule as Web and the server:
// - Caretaker: Farrowed works only when the Owner switched it on for them;
//   otherwise it's shown locked ("Only the Owner can farrow this sow.").
// - Owner card: "Assigned: …" + "Kurtaker can farrow this sow [switch]".
// - Caretaker Farrowing page: "You record these" / "The Owner records these".

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/caretakers/home/widgets/caretaker_farrowing_action.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/home/widgets/farrowing_handler_line.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/caretaker.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/caretaker_api.dart';
import 'package:mobile/services/my_caretaker_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/breeding_controller.dart';
import 'package:mobile/state/caretaker_controller.dart';
import 'package:mobile/state/my_caretaker_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

Caretaker _caretaker(String id, String name) => Caretaker.fromJson({
      'id': id,
      'ownerId': 'owner-1',
      'email': '$name@farm.com',
      'name': name,
      'status': 'active',
      'farmId': 'farm-1',
      'invitedAt': '2026-01-01T00:00:00.000Z',
      'joinedAt': '2026-01-02T00:00:00.000Z',
      'createdAt': '2026-01-01T00:00:00.000Z',
    });

Breeding _breeding({String? handler}) => Breeding.fromJson({
      'id': 'b1',
      'sowId': 's1',
      'sowNumber': 'AUG 31',
      'breed': 'Landrace',
      'breedingDate': '2026-08-31',
      'gestationDays': 114,
      'expectedFarrowingDate': '2026-12-23',
      'boarId': '',
      'notes': '',
      'pregnancyStatus': 'confirmed',
      'breedingAttempts': const [],
      'completed': false,
      'ownerId': 'owner-1',
      'farrowingCaretakerId': handler,
    });

class _FakeMyCaretakerApi extends MyCaretakerApi {
  _FakeMyCaretakerApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<Caretaker> fetchMine() async => _caretaker('c1', 'Kurtaker');
}

class _FakeSowApi extends SowApi {
  _FakeSowApi(this.sows) : super(ApiClient(tokenProvider: _noToken));
  final List<Sow> sows;
  @override
  Future<List<Sow>> list() async => sows;
}

class _FakeBreedingApi extends BreedingApi {
  _FakeBreedingApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Breeding>> list() async => const [];
}

class _FakeCaretakerApi extends CaretakerApi {
  _FakeCaretakerApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Caretaker>> list() async => [_caretaker('c1', 'Kurtaker'), _caretaker('c2', 'Juan')];
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  Future<void> pumpCaretaker(WidgetTester tester, Breeding b) async {
    final me = MyCaretakerController(api: _FakeMyCaretakerApi());
    await me.load();
    await tester.pumpWidget(MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<MyCaretakerController>.value(value: me),
      ],
      child: MaterialApp(home: Scaffold(body: CaretakerFarrowingAction(breeding: b, onFarrowed: () {}))),
    ));
    await tester.pumpAndSettle();
  }

  testWidgets('caretaker: switch off → Farrowed shown but locked, with the note', (tester) async {
    await pumpCaretaker(tester, _breeding());
    expect(find.byKey(const Key('caretakerFarrowed')), findsNothing);
    final locked = tester.widget<TextButton>(find.byKey(const Key('caretakerFarrowedLocked')));
    expect(locked.onPressed, isNull);
    expect(find.text('Only the Owner can farrow this sow.'), findsOneWidget);
  });

  testWidgets('caretaker: handed to them → Farrowed (the card row "Farrows her" says You)', (tester) async {
    await pumpCaretaker(tester, _breeding(handler: 'c1'));
    expect(find.byKey(const Key('caretakerFarrowed')), findsOneWidget);
    expect(find.byKey(const Key('caretakerFarrowedLocked')), findsNothing);
  });

  testWidgets('caretaker: handed to someone else → no Farrowed', (tester) async {
    await pumpCaretaker(tester, _breeding(handler: 'c2'));
    expect(find.byKey(const Key('caretakerFarrowed')), findsNothing);
  });

  testWidgets('owner card: Assigned + "Kurtaker can farrow this sow" switch (off by default)', (tester) async {
    final sow = Sow.fromJson({'id': 's1', 'tagId': 'AUG 31', 'breed': 'L', 'status': 'In Gestation', 'assignedTo': 'c1'});
    final breedings = BreedingController(sowApi: _FakeSowApi([sow]), breedingApi: _FakeBreedingApi());
    await breedings.load();
    final caretakers = CaretakerController(caretakerApi: _FakeCaretakerApi());
    await caretakers.load();
    await tester.pumpWidget(MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<BreedingController>.value(value: breedings),
        ChangeNotifierProvider<CaretakerController>.value(value: caretakers),
      ],
      child: MaterialApp(home: Scaffold(body: FarrowingHandlerLine(breeding: _breeding()))),
    ));
    await tester.pumpAndSettle();
    // No separate caretaker badge — the box names her.
    expect(find.text('Caretaker: Kurtaker'), findsNothing);
    // "Farrows her" row — You by default, with "Give to Kurtaker".
    expect(find.text('Farrows her'), findsOneWidget);
    expect(tester.widget<Text>(find.byKey(const Key('farrowingWhoValue-b1'))).data, 'You');
    expect(find.text('Give to Kurtaker'), findsOneWidget);
  });

  testWidgets('owner card: not assigned → no switch, assign her first', (tester) async {
    final sow = Sow.fromJson({'id': 's1', 'tagId': 'AUG 31', 'breed': 'L', 'status': 'In Gestation'});
    final breedings = BreedingController(sowApi: _FakeSowApi([sow]), breedingApi: _FakeBreedingApi());
    await breedings.load();
    final caretakers = CaretakerController(caretakerApi: _FakeCaretakerApi());
    await caretakers.load();
    await tester.pumpWidget(MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
        ChangeNotifierProvider<BreedingController>.value(value: breedings),
        ChangeNotifierProvider<CaretakerController>.value(value: caretakers),
      ],
      child: MaterialApp(home: Scaffold(body: FarrowingHandlerLine(breeding: _breeding()))),
    ));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('farrowingSwitch-b1')), findsNothing);
    expect(tester.widget<Text>(find.byKey(const Key('farrowingWhoValue-b1'))).data, 'You · She has no caretaker yet');
  });
}
