import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/assessment.dart';
import 'package:mobile/models/health_assessment.dart';

Map<String, dynamic> _json({
  String id = 'a1',
  String breedingId = 'b1',
  String sowId = 's1',
  String riskLevel = 'low',
  List<String> riskIndicators = const [],
  List<String> photos = const [],
  String notes = '',
}) =>
    {
      'id': id,
      'breedingId': breedingId,
      'sowId': sowId,
      'sowNumber': 'SW-001',
      'assessmentDate': '2026-09-05',
      'gestationDay': 40,
      'appetite': 'normal',
      'activityLevel': 'normal',
      'movement': 'normal',
      'physicalCondition': 'no-concern',
      'behavior': 'normal',
      'otherSigns': 'none',
      'notes': notes,
      'photos': photos,
      'riskLevel': riskLevel,
      'riskIndicators': riskIndicators,
      'recommendation': 'Keep monitoring.',
      'submittedBy': 'uid-1',
      'submittedByName': 'Owner Jane',
      'ownerId': 'uid-1',
      'createdAt': '2026-09-05T02:00:00.000Z',
    };

void main() {
  group('HealthAssessment.fromJson', () {
    test('parses the cycle link and every field', () {
      final a = HealthAssessment.fromJson(_json(
        breedingId: 'breeding-42',
        riskLevel: 'high',
        riskIndicators: ['No appetite', 'Difficulty walking'],
        photos: ['data:image/jpeg;base64,AAA', 'data:image/png;base64,BBB'],
        notes: 'Off her feed since morning.',
      ));

      expect(a.id, 'a1');
      expect(a.breedingId, 'breeding-42');
      expect(a.sowId, 's1');
      expect(a.sowNumber, 'SW-001');
      expect(a.assessmentDate, '2026-09-05');
      expect(a.gestationDay, 40);
      expect(a.appetite, 'normal');
      expect(a.riskLevel, 'high');
      expect(a.riskIndicators, ['No appetite', 'Difficulty walking']);
      expect(a.photos, hasLength(2));
      expect(a.notes, 'Off her feed since morning.');
      expect(a.submittedByName, 'Owner Jane');
      expect(a.createdAt, isNotNull);
    });

    test('tolerates missing / null list fields', () {
      final a = HealthAssessment.fromJson({
        'id': 'x',
        'breedingId': 'b',
        'sowId': 's',
      });
      expect(a.photos, isEmpty);
      expect(a.riskIndicators, isEmpty);
      expect(a.riskLevel, 'low');
      expect(a.gestationDay, 0);
    });
  });

  group('calculateAssessmentRisk (mirrors the backend scoring)', () {
    test('all-normal answers -> low with no indicators', () {
      final risk = calculateAssessmentRisk(AssessmentForm(
        appetite: 'normal',
        activityLevel: 'normal',
        movement: 'normal',
        physicalCondition: 'no-concern',
        behavior: 'normal',
        otherSigns: 'none',
      ));
      expect(risk.riskLevel, 'low');
      expect(risk.riskIndicators, isEmpty);
      expect(risk.recommendation, contains('good condition'));
    });

    test('a single 1-point concern -> medium', () {
      final risk = calculateAssessmentRisk(AssessmentForm(
        appetite: 'reduced',
        activityLevel: 'normal',
        movement: 'normal',
        physicalCondition: 'no-concern',
        behavior: 'normal',
        otherSigns: 'none',
      ));
      expect(risk.riskLevel, 'medium');
      expect(risk.riskIndicators, ['Reduced appetite']);
    });

    test('score of 3 stays medium; score of 4 tips to high', () {
      final medium = calculateAssessmentRisk(AssessmentForm(
        appetite: 'reduced', // 1
        activityLevel: 'normal',
        movement: 'normal',
        physicalCondition: 'swelling', // 1
        behavior: 'unusual', // 1
        otherSigns: 'none',
      ));
      expect(medium.riskLevel, 'medium');

      final high = calculateAssessmentRisk(AssessmentForm(
        appetite: 'no-appetite', // 2
        activityLevel: 'very-inactive', // 2
        movement: 'normal',
        physicalCondition: 'no-concern',
        behavior: 'normal',
        otherSigns: 'none',
      ));
      expect(high.riskLevel, 'high');
      expect(high.riskIndicators, ['No appetite', 'Very inactive']);
      expect(high.recommendation, contains('Immediate attention'));
    });
  });

  group('AssessmentForm', () {
    test('isComplete only once every question is answered', () {
      final form = AssessmentForm();
      expect(form.isComplete, isFalse);
      for (final q in assessmentQuestions) {
        form.setValue(q.key, q.options.first.value);
      }
      expect(form.isComplete, isTrue);
      expect(form.valueOf('appetite'), 'normal');
    });
  });

  group('label helpers', () {
    test('assessmentOptionLabelKey maps stored values to translation keys', () {
      expect(assessmentOptionLabelKey('appetite', 'no-appetite'),
          'optNoAppetite');
      expect(assessmentOptionLabelKey('movement', 'difficulty-walking'),
          'optDifficultyWalking');
      expect(assessmentOptionLabelKey('otherSigns', 'mystery'), 'mystery');
    });

    test('isNormalAnswer', () {
      expect(isNormalAnswer('normal'), isTrue);
      expect(isNormalAnswer('no-concern'), isTrue);
      expect(isNormalAnswer('none'), isTrue);
      expect(isNormalAnswer('swelling'), isFalse);
    });

    test('riskStyle label keys', () {
      expect(riskStyle('low').labelKey, 'normal');
      expect(riskStyle('medium').labelKey, 'needsMonitoringLabel');
      expect(riskStyle('high').labelKey, 'needsAttention');
      expect(riskStyle('nonsense').labelKey, 'normal');
    });
  });
}
