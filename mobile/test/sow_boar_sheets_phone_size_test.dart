// The Sows & Boars forms (Add / Edit Sow, Add / Edit Boar) fit common phone
// sizes — 360×640 dp (small Android) and 393×852 dp — with nothing spilling
// off the edge, also with the keyboard open, and their Save button can
// always be reached.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/core/theme.dart';
import 'package:mobile/models/boar.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/models/sow.dart';
import 'package:mobile/services/boar_api.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/services/sow_api.dart';
import 'package:mobile/shared/widgets/primary_button.dart';
import 'package:mobile/sow/sheets/add_boar_sheet.dart';
import 'package:mobile/sow/sheets/add_sow_sheet.dart';
import 'package:mobile/sow/sheets/edit_boar_sheet.dart';
import 'package:mobile/sow/sheets/edit_sow_sheet.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/boar_controller.dart';
import 'package:mobile/state/sow_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;
ApiClient _client() => ApiClient(tokenProvider: _noToken);

class _BreedingApi extends BreedingApi {
  _BreedingApi() : super(_client());
  @override
  Future<List<Breeding>> list() async => const [];
}

class _SowApi extends SowApi {
  _SowApi() : super(_client());
  @override
  Future<List<Sow>> list() async => [_sow];
}

class _BoarApi extends BoarApi {
  _BoarApi() : super(_client());
  @override
  Future<List<Boar>> list() async => [_boar];
}

final _sow = Sow.fromJson({
  'id': 's1',
  'tagId': 'SEP 21 - ASSIGN TO KURTAKER LONG NAME',
  'breed': 'Large White Landrace Cross',
  'weight': '180',
  'status': 'Open',
  'notes': 'A long note about her so the notes box has some text in it.',
  'archived': false,
  'ownerId': 'owner-1',
});

final _boar = Boar.fromJson({
  'id': 'bo1',
  'boarNumber': 'BRAHH - THE BIG DUROC BOAR',
  'breed': 'Duroc',
  'weight': '250',
  'notes': '',
  'archived': false,
  'ownerId': 'owner-1',
  'registrationDate': '2026-01-10',
});

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  final sheets = <String, void Function(BuildContext)>{
    'Add Sow': openAddSowSheet,
    'Edit Sow': (c) => openEditSowSheet(c, _sow),
    'Add Boar': openAddBoarSheet,
    'Edit Boar': (c) => openEditBoarSheet(c, _boar),
  };
  const sizes = [Size(360, 640), Size(393, 852)];

  for (final entry in sheets.entries) {
    for (final size in sizes) {
      for (final keyboard in [false, true]) {
        testWidgets(
            '${entry.key} fits ${size.width.toInt()}×${size.height.toInt()} dp'
            '${keyboard ? ' with the keyboard open' : ''}', (tester) async {
          tester.view.physicalSize = size * 3;
          tester.view.devicePixelRatio = 3;
          if (keyboard) tester.view.viewInsets = const FakeViewPadding(bottom: 300 * 3);
          addTearDown(tester.view.reset);
          final breedingApi = _BreedingApi();
          final sows = SowController(sowApi: _SowApi(), breedingApi: breedingApi);
          await sows.load();
          final boars = BoarController(boarApi: _BoarApi(), breedingApi: breedingApi);
          await boars.load();
          await tester.pumpWidget(MultiProvider(
            providers: [
              ChangeNotifierProvider<AuthController>.value(value: fakeAuthController()),
              ChangeNotifierProvider.value(value: sows),
              ChangeNotifierProvider.value(value: boars),
            ],
            child: MaterialApp(
              theme: Sow2TrackTheme.light(),
              home: Builder(
                builder: (context) => Scaffold(
                  body: TextButton(onPressed: () => entry.value(context), child: const Text('open')),
                ),
              ),
            ),
          ));
          await tester.tap(find.text('open'));
          await tester.pumpAndSettle();
          expect(tester.takeException(), isNull);
          // Its Save button can be reached (scrolled to) and sits on screen.
          final save = find.byType(PrimaryButton).first;
          await tester.ensureVisible(save);
          await tester.pumpAndSettle();
          final rect = tester.getRect(save);
          expect(rect.left >= 0 && rect.right <= size.width, isTrue, reason: 'Save inside the width');
          expect(rect.bottom <= size.height, isTrue, reason: 'Save above the bottom');
        });
      }
    }
  }
}
