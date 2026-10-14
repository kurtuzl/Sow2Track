// Sows list (Owner and Caretaker): bred and waiting for her pregnancy check
// has its own card (2×2 with In Gestation, After Farrowing, Open), so Open is
// only the sows ready for breeding. Without an awaiting count the cards stay
// one row. Same as Web.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/sow/widgets/sow_stat_card.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

Future<void> _pump(WidgetTester tester, Widget cards) async {
  await tester.pumpWidget(ChangeNotifierProvider<AuthController>.value(
    value: fakeAuthController(),
    child: MaterialApp(
      home: Scaffold(body: SizedBox(width: 360, child: cards)),
    ),
  ));
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('with awaiting: its own Awaiting Check card, in a 2×2 grid', (tester) async {
    await _pump(tester, const SowStatCards(inGestation: 8, awaiting: 4, lactating: 1, open: 2));
    expect(tester.takeException(), isNull);
    expect(find.text('Awaiting Check'), findsOneWidget);
    expect(find.text('Bred · waiting for pregnancy check'), findsOneWidget);
    expect(find.text('4'), findsOneWidget);
    expect(find.text('2'), findsOneWidget);

    // Awaiting sits beside In Gestation; Open on the second row.
    final awaitingY = tester.getTopLeft(find.byKey(const Key('sowStatAwaiting'))).dy;
    final openY = tester.getTopLeft(find.byKey(const Key('sowStatOpen'))).dy;
    expect(openY, greaterThan(awaitingY));
    expect(
      tester.getTopLeft(find.byKey(const Key('sowStatLactating'))).dy,
      openY,
    );
  });

  testWidgets('without awaiting: one row as before, no Awaiting card', (tester) async {
    await _pump(tester, const SowStatCards(inGestation: 3, lactating: 1, open: 5));
    expect(find.byKey(const Key('sowStatAwaiting')), findsNothing);
    expect(
      tester.getTopLeft(find.byKey(const Key('sowStatLactating'))).dy,
      tester.getTopLeft(find.byKey(const Key('sowStatOpen'))).dy,
    );
  });
}
