// Lists send only an assessment's photo count; the photos load when it's
// shown (Owner's endpoint, or the caretaker's for a caretaker).

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';

import 'package:mobile/core/api_client.dart';
import 'package:mobile/models/health_assessment.dart';
import 'package:mobile/services/health_assessment_api.dart';
import 'package:mobile/sow_condition/widgets/assessment_common.dart';

Future<String?> _noToken() async => null;

// 1×1 transparent PNG.
const _png =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

class _FakeApi extends HealthAssessmentApi {
  _FakeApi() : super(ApiClient(tokenProvider: _noToken));
  final List<String> asked = [];
  @override
  Future<List<String>> photos(String id) async {
    asked.add(id);
    return [_png, _png];
  }
}

HealthAssessment _assessment({List<String> photos = const [], int count = 0}) => HealthAssessment.fromJson({
      'id': 'a1',
      'breedingId': 'b1',
      'sowId': 's1',
      'sowNumber': 'BELLA',
      'assessmentDate': '2026-10-13',
      'riskLevel': 'low',
      'photos': photos,
      'photoCount': count,
    });

void main() {
  test('photoCount and photosTotal', () {
    expect(_assessment(count: 3).photosTotal, 3);
    expect(_assessment(photos: [_png]).photosTotal, 1);
    expect(_assessment().photosTotal, 0);
  });

  testWidgets('loads the photos when the list only sent a count', (tester) async {
    final api = _FakeApi();
    await tester.pumpWidget(Provider<HealthAssessmentApi>.value(
      value: api,
      child: MaterialApp(home: Scaffold(body: LazyAssessmentPhotoGrid(assessment: _assessment(count: 2)))),
    ));
    expect(find.byKey(const Key('assessmentPhotosLoading')), findsOneWidget);
    await tester.pumpAndSettle();
    expect(api.asked, ['a1']);
    expect(find.byType(Image), findsNWidgets(2));
  });

  testWidgets('uses photos it already has without asking', (tester) async {
    final api = _FakeApi();
    await tester.pumpWidget(Provider<HealthAssessmentApi>.value(
      value: api,
      child: MaterialApp(home: Scaffold(body: LazyAssessmentPhotoGrid(assessment: _assessment(photos: [_png])))),
    ));
    await tester.pumpAndSettle();
    expect(api.asked, isEmpty);
    expect(find.byType(Image), findsOneWidget);
  });
}
