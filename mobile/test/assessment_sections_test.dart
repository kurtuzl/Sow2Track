// A cycle's health history in sections — During gestation, After farrowing,
// After weaning (Open) — same as Web.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/assessment_rules.dart';
import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/sow_condition/assessment_display.dart';
import 'package:mobile/state/auth_controller.dart';

import 'test_helpers/fake_auth.dart';

HealthAssessment _a(String id, String stage, {int? daysAfterFarrowing}) => HealthAssessment.fromJson({
      'id': id,
      'breedingId': 'b1',
      'sowId': 's1',
      'riskLevel': 'low',
      'stage': stage,
      'daysAfterFarrowing': ?daysAfterFarrowing,
    });

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  test('sections in cycle order; bred counts as gestation; empty ones left out', () {
    final rows = [
      _a('o1', 'open'),
      _a('l1', 'lactating', daysAfterFarrowing: 2),
      _a('g2', 'gestation'),
      _a('b1', 'bred'),
    ];
    final layout = historyLayout(rows);
    expect(
      [for (final e in layout) e.index == null ? 'header:${e.section}(${e.count})' : rows[e.index!].id],
      ['header:gestation(2)', 'g2', 'b1', 'header:lactating(1)', 'l1', 'header:open(1)', 'o1'],
    );
    expect(historyLayout([_a('g1', 'gestation')]).where((e) => e.index == null).length, 1);
  });

  test('an original (v1) assessment without a stored stage: after farrowing when it says so', () {
    final v1 = HealthAssessment.fromJson({'id': 'x', 'riskLevel': 'low', 'daysAfterFarrowing': 4});
    expect(historySectionOf(v1), 'lactating');
  });

  testWidgets('the section header shows its name and count', (tester) async {
    await tester.pumpWidget(ChangeNotifierProvider<AuthController>.value(
      value: fakeAuthController(),
      child: const MaterialApp(home: Scaffold(body: HistorySectionHeader(section: 'open', count: 3))),
    ));
    expect(find.text('OPEN · NOT PREGNANT (3)'), findsOneWidget);
  });
}
