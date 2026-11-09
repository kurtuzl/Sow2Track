// Boars tab, Short list: his row shows his name, breed · pen and status; the
// count says boars; Pen shows without pens only when asked. Same as Web.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/models/boar.dart';
import 'package:mobile/services/boar_api.dart';
import 'package:mobile/services/breeding_api.dart';
import 'package:mobile/shared/widgets/pen_controls.dart';
import 'package:mobile/shared/widgets/short_list.dart';
import 'package:mobile/sow/widgets/boar_short_row.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:mobile/state/boar_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<String?> _noToken() async => null;

Boar _boar(String pen) => Boar.fromJson({
  'id': 'b1',
  'boarNumber': 'B-1',
  'breed': 'Duroc',
  'pen': pen,
  'idType': 'ear_tag',
  'archived': false,
  'registrationDate': '2026-09-01',
});

Future<void> _pump(WidgetTester tester, Widget child) async {
  final client = ApiClient(tokenProvider: _noToken);
  await tester.pumpWidget(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthController>.value(
          value: fakeAuthController(),
        ),
        ChangeNotifierProvider<BoarController>.value(
          value: BoarController(
            boarApi: BoarApi(client),
            breedingApi: BreedingApi(client),
          ),
        ),
      ],
      child: MaterialApp(home: Scaffold(body: child)),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('his row: name, breed · pen, status; tap opens', (tester) async {
    var opened = false;
    await _pump(
      tester,
      BoarShortRow(boar: _boar('Boar pen'), onOpen: () => opened = true),
    );
    expect(find.text('B-1'), findsOneWidget);
    expect(find.text('Duroc · Pen Boar pen'), findsOneWidget);
    expect(
      find.textContaining('Not used for breeding yet', findRichText: true),
      findsOneWidget,
    );
    await tester.tap(find.byKey(const Key('boarRow-b1')));
    expect(opened, isTrue);
  });

  testWidgets('the count says boars', (tester) async {
    final model = ShortListModel('boars');
    await _pump(tester, ShortListTop(model: model, count: 7, boars: true));
    expect(find.text('7 boars'), findsOneWidget);
  });

  testWidgets('Pen filter: shows without pens only when asked', (tester) async {
    await _pump(
      tester,
      PenFilter(pens: const ['', ''], value: '', onChanged: (_) {}),
    );
    expect(find.byKey(const Key('penFilter')), findsNothing);
    await _pump(
      tester,
      PenFilter(
        pens: const ['', ''],
        value: '',
        onChanged: (_) {},
        showWithoutPens: true,
      ),
    );
    expect(find.byKey(const Key('penFilter')), findsOneWidget);
  });
}
