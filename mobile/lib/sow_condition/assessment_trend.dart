import '../models/assessment_history.dart';
import '../models/health_assessment.dart';

enum AssessmentTrend { better, same, worse }

/// Compared with the sow's previous assessment in the same cycle (undone ones
/// skipped): better / same / worse, and that previous assessment. Null for
/// her first one. Same as Web's `compareWithPrevious`.
({AssessmentTrend trend, HealthAssessment previous})? compareWithPrevious(
  HealthAssessment current,
  List<AssessmentHistoryEntry> history,
) {
  String key(HealthAssessment a) => '${a.assessmentDate}|${a.createdAt?.toUtc().toIso8601String() ?? ''}';
  final currentKey = key(current);
  final earlier = history
      .where((e) => e.assessment.id != current.id && !e.undone && key(e.assessment).compareTo(currentKey) < 0)
      .map((e) => e.assessment)
      .toList()
    ..sort((a, b) => key(b).compareTo(key(a)));
  if (earlier.isEmpty) return null;
  final previous = earlier.first;
  final diff = _rank(current.riskLevel) - _rank(previous.riskLevel);
  return (
    trend: diff < 0 ? AssessmentTrend.better : (diff > 0 ? AssessmentTrend.worse : AssessmentTrend.same),
    previous: previous,
  );
}

int _rank(String riskLevel) => switch (riskLevel) {
      HealthAssessment.riskHigh => 2,
      HealthAssessment.riskLow => 0,
      _ => 1,
    };
