// How a sow / boar is identified: pick the way first (ear tag, ear notch, name
// or looks), then the ID box asks for the right thing; pen / cage optional.
// Same as Web.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/theme.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/boar.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/boar_api.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/sow/sheets/add_boar_sheet.dart';
import 'package:mobile/sow/sheets/add_sow_sheet.dart';
import 'package:mobile/sow/widgets/identification_fields.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/boar_controller.dart';
import 'package:mobile/state/sow_controller.dart';
import 'package:provider/provider.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

String _en(String key) => kTranslations['en']![key]!;

class _FakeSowApi extends SowApi {
  _FakeSowApi() : super(ApiClient(tokenProvider: _noToken));
  Map<String, Object?>? sent;
  @override
  Future<List<Sow>> list() async => const [];
  @override
  Future<Sow> create({
    required String tagId,
    String? breed,
    String? weight,
    String? notes,
    int? previousGestationDays,
    String? idType,
    String? looks,
    String? pen,
  }) async {
    sent = {'tagId': tagId, 'idType': idType, 'looks': looks, 'pen': pen};
    return Sow.fromJson({'id': 'new', 'tagId': tagId, 'idType': idType});
  }
}

class _FakeBoarApi extends BoarApi {
  _FakeBoarApi() : super(ApiClient(tokenProvider: _noToken));
  Map<String, Object?>? sent;
  @override
  Future<List<Boar>> list() async => const [];
  @override
  Future<Boar> create({
    required String boarNumber,
    String? breed,
    String? weight,
    String? notes,
    String? registrationDate,
    String? idType,
    String? looks,
    String? pen,
  }) async {
    sent = {'boarNumber': boarNumber, 'idType': idType, 'pen': pen};
    return Boar.fromJson({'id': 'nb', 'boarNumber': boarNumber});
  }
}

class _FakeBreedingApi extends BreedingApi {
  _FakeBreedingApi() : super(ApiClient(tokenProvider: _noToken));
  @override
  Future<List<Breeding>> list() async => const [];
}

Future<(_FakeSowApi, _FakeBoarApi)> _pump(
  WidgetTester tester,
  void Function(BuildContext) open,
) async {
  tester.view.physicalSize = const Size(1080, 2600);
  tester.view.devicePixelRatio = 2;
  addTearDown(tester.view.reset);
  final sowApi = _FakeSowApi();
  final boarApi = _FakeBoarApi();
  final sows = SowController(sowApi: sowApi, breedingApi: _FakeBreedingApi());
  final boars = BoarController(
    boarApi: boarApi,
    breedingApi: _FakeBreedingApi(),
  );
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(
          value: fakeAuthController(),
        ),
        ChangeNotifierProvider.value(value: sows),
        ChangeNotifierProvider.value(value: boars),
      ],
      child: MaterialApp(
        theme: Sow2TrackTheme.light(),
        home: Scaffold(
          body: Builder(
            builder: (context) => TextButton(
              onPressed: () => open(context),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    ),
  );
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
  return (sowApi, boarApi);
}

Future<void> _tapIn(WidgetTester tester, Finder f) async {
  await tester.ensureVisible(f);
  await tester.pumpAndSettle();
  await tester.tap(f);
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets(
    'Add Sow: nothing chosen yet — the ID box waits, and that is what is still needed',
    (tester) async {
      await _pump(tester, openAddSowSheet);
      expect(find.text(_en('idHowSow'), findRichText: true), findsOneWidget);
      final box = tester.widget<TextFormField>(
        find.byKey(const Key('idValue')),
      );
      expect(box.enabled, isFalse);
      expect(find.textContaining(_en('idTypeStillNeeded')), findsWidgets);
    },
  );

  testWidgets(
    'Add Sow: the box asks for the right thing; a name saves how she looks and her pen',
    (tester) async {
      final (sowApi, _) = await _pump(tester, openAddSowSheet);
      await _tapIn(tester, find.byKey(const Key('idType-ear_tag')));
      expect(
        find.text(_en('idLabelEarTag'), findRichText: true),
        findsOneWidget,
      );
      expect(find.byKey(const Key('idLooks')), findsNothing);
      await _tapIn(tester, find.byKey(const Key('idType-name')));
      expect(find.text(_en('idLabelName'), findRichText: true), findsOneWidget);
      await tester.enterText(find.byKey(const Key('idValue')), ' Bebang ');
      await tester.enterText(
        find.byKey(const Key('idLooks')),
        'black, white spot',
      );
      await tester.enterText(find.byKey(const Key('idPen')), 'Pen 3');
      await tester.pumpAndSettle();
      await _tapIn(tester, find.text(_en('addSow')).last);
      expect(sowApi.sent, {
        'tagId': 'Bebang',
        'idType': 'name',
        'looks': 'black, white spot',
        'pen': 'Pen 3',
      });
    },
  );

  testWidgets(
    'Add Boar: "How do you identify him?" and an ear notch is saved',
    (tester) async {
      final (_, boarApi) = await _pump(tester, openAddBoarSheet);
      expect(find.text(_en('idHowBoar'), findRichText: true), findsOneWidget);
      await _tapIn(tester, find.byKey(const Key('idType-ear_notch')));
      expect(
        find.text(_en('idLabelEarNotch'), findRichText: true),
        findsOneWidget,
      );
      await tester.enterText(find.byKey(const Key('idValue')), '23-4');
      await tester.pumpAndSettle();
      await _tapIn(tester, find.text('${_en('add')} ${_en('boar')}').last);
      expect(boarApi.sent, {
        'boarNumber': '23-4',
        'idType': 'ear_notch',
        'pen': '',
      });
    },
  );

  testWidgets('IdTypeBadge: "Ear tag · Pen 3"; nothing when neither is set', (
    tester,
  ) async {
    Future<void> pumpBadge(String? type, String pen) => tester.pumpWidget(
      ChangeNotifierProvider<AuthController>.value(
        value: fakeAuthController(),
        child: MaterialApp(
          home: Scaffold(
            body: IdTypeBadge(type: type, pen: pen, boar: false),
          ),
        ),
      ),
    );
    await pumpBadge(idTypeEarTag, '3');
    expect(find.text(_en('idTypeEarTag')), findsOneWidget);
    expect(find.text('Pen 3'), findsOneWidget);
    await pumpBadge(null, '');
    expect(find.byKey(const Key('idTypeBadge')), findsNothing);
  });
}
