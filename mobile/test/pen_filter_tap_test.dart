// The Pen filter opens on a tap (its menu is built at the tap, so its words
// must not listen for language changes) — also beside the Short list switch.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/shared/widgets/pen_controls.dart';
import 'package:mobile/shared/widgets/short_list.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);
  setUp(() => SharedPreferences.setMockInitialValues({}));

  for (final withSwitch in [false, true]) {
    testWidgets(
      'tap opens the menu; picking a pen calls back (Short list beside it: $withSwitch)',
      (tester) async {
        tester.view.physicalSize = const Size(360, 800);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.reset);
        String? picked;
        await tester.pumpWidget(
          ChangeNotifierProvider<AuthController>.value(
            value: fakeAuthController(),
            child: MaterialApp(
              home: Scaffold(
                body: ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    Wrap(
                      spacing: 16,
                      runSpacing: 8,
                      children: [
                        PenFilter(
                          pens: const ['Pen 1', 'Pen 2', ''],
                          value: '',
                          onChanged: (v) => picked = v,
                        ),
                        if (withSwitch)
                          ShortListSwitch(on: true, onChanged: (_) {}),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
        await tester.tap(find.byKey(const Key('penFilterSelect')));
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
        expect(find.byKey(const Key('penFilterOption-Pen 1')), findsOneWidget);
        expect(find.byKey(const Key('penFilterOption-none')), findsOneWidget);
        await tester.tap(find.byKey(const Key('penFilterOption-Pen 2')));
        await tester.pumpAndSettle();
        expect(picked, 'Pen 2');
      },
    );
  }
}
