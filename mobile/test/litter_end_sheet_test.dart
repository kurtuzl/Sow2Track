// "What happened to all her piglets?" — three choices (Weaned / All died /
// Gone early), each asking only what it needs, and Save returns exactly that.
// Same as Web's LitterEndWindow.test.tsx.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/date_utils.dart';
import 'package:mobile/core/vaccination_timeline.dart';
import 'package:mobile/home/widgets/litter_end_sheet.dart';
import 'package:mobile/models/breeding.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

Breeding _litter(int day) => Breeding.fromJson({
  'id': 'b1',
  'sowId': 's1',
  'sowNumber': 'LW-21',
  'completed': true,
  'farrowingDate': vaxAddDays(todayString(), -day),
  'bornAlive': 12,
});

/// Opens the sheet; the returned list gets what Save gave back.
Future<List<LitterEndResult?>> _open(WidgetTester tester, int day) async {
  tester.view.physicalSize = const Size(1080, 2400);
  tester.view.devicePixelRatio = 2.4;
  addTearDown(tester.view.reset);
  final results = <LitterEndResult?>[];
  await tester.pumpWidget(
    ChangeNotifierProvider<AuthController>.value(
      value: fakeAuthController(),
      child: MaterialApp(
        home: Builder(
          builder: (context) => TextButton(
            onPressed: () async => results.add(
              await openLitterEndSheet(
                context,
                breeding: _litter(day),
                sowTag: 'LW-21',
              ),
            ),
            child: const Text('open'),
          ),
        ),
      ),
    ),
  );
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
  return results;
}

Future<void> _tap(WidgetTester tester, String key) async {
  final f = find.byKey(Key(key));
  await tester.ensureVisible(f);
  await tester.pumpAndSettle();
  await tester.tap(f);
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets('opens with three choices, nothing picked; Weaned locked before Day 21', (
    tester,
  ) async {
    final results = await _open(tester, 1);
    expect(find.text("LW-21's piglets"), findsOneWidget);
    expect(find.textContaining('· 12 alive · Day 1 of 30 ·'), findsOneWidget);
    expect(find.text('What happened to all her piglets?'), findsOneWidget);
    expect(find.text('sold or moved'), findsOneWidget);
    expect(find.text('Pick what happened'), findsOneWidget);
    // Locked: tapping Weaned picks nothing.
    await _tap(tester, 'afterFarrowingReason-weaned');
    expect(find.text('Pick what happened'), findsOneWidget);
    await _tap(tester, 'afterFarrowingWeanSave');
    expect(results, isEmpty);
  });

  testWidgets('All died → Other opens a box to type; Save returns why "other" + the text', (
    tester,
  ) async {
    final results = await _open(tester, 1);
    await _tap(tester, 'afterFarrowingReason-died');
    for (final label in ['Crushed', 'Diarrhea', 'Sick', 'Weak', 'Cold', 'Other']) {
      expect(find.text(label), findsOneWidget);
    }
    expect(find.byKey(const Key('litterDiedOtherText')), findsNothing);
    await _tap(tester, 'litterDiedWhy-other');
    await tester.enterText(
      find.byKey(const Key('litterDiedOtherText')),
      '  crushed  ',
    );
    await tester.pumpAndSettle();
    expect(find.text('Save'), findsOneWidget);
    await _tap(tester, 'afterFarrowingWeanSave');
    final r = results.single!;
    expect(r.reason, 'died');
    expect(r.why, 'other');
    expect(r.note, 'crushed');
    expect(r.weanedOn, todayString());
  });

  testWidgets('Gone early → Other opens a box; its text is returned', (tester) async {
    final results = await _open(tester, 1);
    await _tap(tester, 'afterFarrowingReason-gone');
    // Sold · Fed by bottle · Other — no "Given to another sow" (type it in Other).
    expect(find.text('Given to another sow'), findsNothing);
    expect(find.byKey(const Key('litterGoneWhy-bottle')), findsOneWidget);
    expect(find.byKey(const Key('litterGoneNote')), findsNothing);
    await _tap(tester, 'litterGoneWhy-other');
    await tester.enterText(
      find.byKey(const Key('litterGoneNote')),
      'Sold for lechon',
    );
    await tester.pumpAndSettle();
    await _tap(tester, 'afterFarrowingWeanSave');
    final r = results.single!;
    expect(r.reason, 'gone');
    expect(r.why, 'other');
    expect(r.note, 'Sold for lechon');
  });

  testWidgets('Weaned (Day 24) → count starts empty, stops at born alive, shows not weaned', (
    tester,
  ) async {
    final results = await _open(tester, 24);
    await _tap(tester, 'afterFarrowingReason-weaned');
    expect(find.textContaining('Early. Her wean day is'), findsOneWidget);
    final count = find.byKey(const Key('afterFarrowingCount'));
    expect(tester.widget<TextField>(count).controller!.text, '');
    // No count yet: Save waits.
    await _tap(tester, 'afterFarrowingWeanSave');
    expect(results, isEmpty);
    await tester.enterText(count, '15');
    await tester.pumpAndSettle();
    expect(tester.widget<TextField>(count).controller!.text, '12');
    await tester.enterText(count, '10');
    await tester.pumpAndSettle();
    expect(find.text('How many piglets were weaned?'), findsOneWidget);
    expect(
      find.text('2 died, were sold, or were moved before weaning.'),
      findsOneWidget,
    );
    await _tap(tester, 'afterFarrowingWeanSave');
    final r = results.single!;
    expect(r.reason, 'weaned');
    expect(r.weanedCount, 10);
    expect(r.note, isNull);
  });
}
