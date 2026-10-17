// The Farrowing Day column when nothing is in it: before she farrows, what the
// Farrowing Result form will ask; after, that nothing was given. Same as Web.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/vaccination_timeline.dart';
import 'package:mobile/i18n/translations.dart';
import 'package:mobile/models/vaccination_record.dart';
import 'package:mobile/sow_condition/vaccination/vax_timeline.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:provider/provider.dart';

import 'test_helpers/fake_auth.dart';

String _en(String key) => kTranslations['en']![key]!;

Future<void> _pump(
  WidgetTester tester, {
  List<VaccinationRecord> records = const [],
  List<String> awaitingKeys = const [],
  bool farrowedCycle = false,
}) async {
  await tester.pumpWidget(
    ChangeNotifierProvider<AuthController>.value(
      value: fakeAuthController(),
      child: MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: VaxTimeline(
              cols: sowGestationCols,
              refDate: '2027-02-04',
              records: records,
              busyId: null,
              awaitingKeys: awaitingKeys,
              farrowedCycle: farrowedCycle,
              onAddToCol: (_, _) {},
              onComplete: (_) {},
              onUndo: (_) {},
              onEdit: (_) {},
              onDelete: (_) {},
            ),
          ),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  testWidgets(
    'before she farrows: "Asked on the Farrowing Result form: Antibiotic Injection"',
    (tester) async {
      await _pump(tester, awaitingKeys: const ['farrowing']);
      final note = find.byKey(const Key('vaxFarrowingAsked'));
      expect(note, findsOneWidget);
      expect(
        find.descendant(
          of: note,
          matching: find.textContaining('Antibiotic Injection'),
          skipOffstage: false,
        ),
        findsOneWidget,
      );
      expect(find.textContaining(_en('vaxFarrowingAskedNote')), findsOneWidget);
      expect(find.byKey(const Key('vaxFarrowingNothing')), findsNothing);
    },
  );

  testWidgets('planned: the card says it, no note', (tester) async {
    await _pump(
      tester,
      awaitingKeys: const ['farrowing'],
      records: [
        VaccinationRecord.fromJson({
          'id': 'ab',
          'sowId': 's1',
          'breedingId': 'b1',
          'type': VaccinationRecord.typeSow,
          'name': 'Antibiotic Injection',
          'category': VaccinationRecord.categoryMedication,
          'timingKey': 'farrowing',
          'scheduledDate': null,
          'completed': false,
        }),
      ],
    );
    expect(find.byKey(const Key('vaxFarrowingAsked')), findsNothing);
  });

  testWidgets(
    'after she farrowed with nothing given: "Nothing given on farrowing day"',
    (tester) async {
      await _pump(tester, farrowedCycle: true);
      expect(find.text(_en('vaxFarrowingNothingGiven')), findsOneWidget);
      expect(find.byKey(const Key('vaxFarrowingAsked')), findsNothing);
    },
  );
}
