// Revision Matrix: "Include a search feature that will filter sows with health
// issues." Phone: the search finds a sign of her last check in English or
// Tagalog, the found sign comes first (marked), and "Health issues" toggles.
// Same as Web.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/sow_condition/assessment_display.dart';
import 'package:mobile/sow_condition/widgets/health_search.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

HealthAssessment _check(
  List<String> codes, {
  String risk = 'high',
  List<String> labels = const [],
}) => HealthAssessment.fromJson({
  'id': 'a1',
  'breedingId': 'b1',
  'sowId': 's1',
  'sowNumber': 'ROSA',
  'assessmentDate': '2026-11-01',
  'riskLevel': risk,
  'indicatorCodes': codes,
  'riskIndicators': labels,
  'recommendation': '',
  'actionTaken': '',
  'submittedBy': 'u',
  'submittedByName': 'U',
  'ownerId': 'u',
});

Future<AuthController> _pump(
  WidgetTester tester,
  Widget Function(BuildContext) build, {
  String lang = 'en',
}) async {
  // The stored language is read when the controller starts: store it first.
  SharedPreferences.setMockInitialValues({'sow2track_language': lang});
  final auth = fakeAuthController();
  await auth.setLanguage(lang);
  await tester.pumpWidget(
    ChangeNotifierProvider<AuthController>.value(
      value: auth,
      child: MaterialApp(
        home: Scaffold(body: Builder(builder: build)),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return auth;
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);
  setUp(() => SharedPreferences.setMockInitialValues({}));

  testWidgets(
    'a sign is found by its English, Tagalog or plain name — whatever the app language',
    (tester) async {
      final a = _check(['appetite.reduced']);
      final old = _check(const [], labels: const ['Eating less']);
      final found = <String, bool>{};
      late String oldLabel;
      await _pump(tester, (c) {
        for (final q in ['appetite', 'eating', 'kinakain', 'limping']) {
          found[q] = signsMatch(c, a, q);
        }
        found['none'] = signsMatch(c, null, 'appetite');
        oldLabel = assessmentSigns(c, old).single.label;
        return const SizedBox();
      }, lang: 'tl');
      expect(found, {
        'appetite': true,
        'eating': true,
        'kinakain': true,
        'limping': false,
        'none': false,
      });
      // An older record (English label only) is shown in Tagalog too.
      expect(oldLabel, 'Kaunti ang kinakain');
    },
  );

  testWidgets(
    'searching: the found sign comes first on her card, marked yellow',
    (tester) async {
      await _pump(
        tester,
        (_) => HealthSearchScope(
          query: 'thin',
          child: CardSignsLine(
            assessment: _check([
              'appetite.reduced',
              'activity.less',
              'body.thin',
            ]),
            sowNumber: 'ROSA',
          ),
        ),
      );
      final rich = tester.widget<RichText>(
        find
            .descendant(
              of: find.byKey(const Key('cardSignsLine')),
              matching: find.byType(RichText),
            )
            .first,
      );
      final text = rich.text.toPlainText();
      expect(text, contains('Thin · Eating less'));
      final marked = <String>[];
      rich.text.visitChildren((span) {
        if (span is TextSpan && span.style?.backgroundColor != null) {
          marked.add(span.text ?? '');
        }
        return true;
      });
      expect(marked, ['Thin']);
    },
  );

  testWidgets(
    'Health issues: tap to turn on, tap again to turn off; shows the count',
    (tester) async {
      var on = false;
      await _pump(
        tester,
        (_) => StatefulBuilder(
          builder: (context, setState) => HealthIssuesChip(
            on: on,
            count: 2,
            onChanged: (v) => setState(() => on = v),
          ),
        ),
      );
      expect(find.text('Health issues'), findsOneWidget);
      expect(find.text('2'), findsOneWidget);
      await tester.tap(find.byKey(const Key('healthIssuesChip')));
      await tester.pump();
      expect(on, isTrue);
      await tester.tap(find.byKey(const Key('healthIssuesChip')));
      await tester.pump();
      expect(on, isFalse);
    },
  );

  testWidgets('the line under the search: how many, or none', (tester) async {
    await _pump(
      tester,
      (_) => const HealthSearchLine(found: 2, shown: 2, query: 'appetite'),
    );
    expect(
      find.text('2 sows with “appetite” in their last health check'),
      findsOneWidget,
    );
    await _pump(
      tester,
      (_) => const HealthSearchLine(found: 0, shown: 0, query: 'zzz'),
      lang: 'tl',
    );
    expect(find.text('Walang inahin na tugma sa “zzz”'), findsOneWidget);
    await _pump(
      tester,
      (_) => const HealthSearchLine(found: 0, shown: 1, query: 'luna'),
    );
    expect(find.byKey(const Key('healthSearchLine')), findsNothing);
  });
}
