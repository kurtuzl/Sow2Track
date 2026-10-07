import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/api_client.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/models/vaccination_record.dart';
import 'package:mobile/services/vaccination_record_api.dart';
import 'package:mobile/sow_condition/vaccination/vaccination_tab.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/vaccination_controller.dart';
import 'package:provider/provider.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

class _FakeVaxApi extends VaccinationRecordApi {
  _FakeVaxApi() : super(ApiClient(tokenProvider: _noToken));

  int listCalls = 0;

  @override
  Future<List<VaccinationRecord>> list() async {
    listCalls++;
    return const [];
  }
}

Sow _sow(String id) => Sow.fromJson({
      'id': id,
      'tagId': 'SW-001',
      'breed': 'Landrace',
      'weight': '',
      'status': 'In Gestation',
      'notes': '',
      'archived': false,
      'ownerId': 'uid-1',
    });

Breeding _breeding({bool completed = false, String? farrowingDate}) =>
    Breeding.fromJson({
      'id': 'b1',
      'sowId': 's1',
      'sowNumber': 'SW-001',
      'breed': 'Landrace',
      'breedingDate': '2026-06-01',
      'gestationDays': 114,
      'expectedFarrowingDate': '2026-09-23',
      'boarId': 'BR-1',
      'notes': '',
      'pregnancyStatus': 'confirmed',
      'breedingAttempts': const [],
      'completed': completed,
      'farrowingDate': ?farrowingDate,
      'ownerId': 'uid-1',
    });

String _en(String key, [Map<String, Object>? values]) {
  final template = kTranslations['en']![key]!;
  return values == null ? template : formatTranslation(template, values);
}

Widget _host({
  required AuthController auth,
  required VaccinationController vax,
  required ValueNotifier<List<Breeding>> breedings,
}) =>
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(value: auth),
        ChangeNotifierProvider<VaccinationController>.value(value: vax),
      ],
      child: MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: ValueListenableBuilder<List<Breeding>>(
              valueListenable: breedings,
              builder: (_, list, _) =>
                  VaccinationTab(sows: [_sow('s1')], breedings: list),
            ),
          ),
        ),
      ),
    );

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('re-fetches records every time the tab opens, like Web',
      (tester) async {
    final api = _FakeVaxApi();
    final vax = VaccinationController(api: api);
    await vax.load(); // already loaded once (e.g. an earlier visit)
    expect(api.listCalls, 1);

    await tester.pumpWidget(_host(
      auth: fakeAuthController(),
      vax: vax,
      breedings: ValueNotifier([_breeding()]),
    ));
    await tester.pumpAndSettle();

    expect(api.listCalls, 2);
  });

  testWidgets(
      'a breedings reload re-picks the cycle instead of leaving an empty '
      '"current" view (Web resets on [selectedSowId, breedings])',
      (tester) async {
    final vax = VaccinationController(api: _FakeVaxApi());
    final breedings = ValueNotifier([_breeding()]);

    await tester.pumpWidget(
        _host(auth: fakeAuthController(), vax: vax, breedings: breedings));
    await tester.pumpAndSettle();
    expect(
      find.text('${_en('vaxCycleNumberLabel', {'n': 1})} · '
          '${_en('vaxCurrentCycleOption')}'),
      findsOneWidget,
    );

    // The current cycle is farrowed elsewhere; the screen reloads breedings.
    breedings.value = [
      _breeding(completed: true, farrowingDate: '2026-09-20'),
    ];
    await tester.pumpAndSettle();

    expect(find.text(_en('vaxNoActiveCycleMessage')), findsNothing);
    expect(
      find.text(_en('vaxViewingHistoryCycleLabel', {'n': 1})),
      findsOneWidget,
    );
  });
}
