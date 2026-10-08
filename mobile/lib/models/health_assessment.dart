/// Mirrors `healthAssessmentController.serializeAssessment` for
/// `GET/POST/PATCH/DELETE /api/health-assessments` (Owner-only on the backend).
/// Same shape the Web app consumes (`web/src/lib/types.ts` `HealthAssessment`).
///
/// A health assessment is recorded against a specific gestation cycle: it keeps
/// both [breedingId] (the cycle) and [sowId] (the animal), and the link to the
/// cycle is retained even after that breeding is completed / farrowed — so the
/// Reproductive History can list the assessments belonging to one past cycle
/// without ever mixing in another cycle's records.
class HealthAssessment {
  const HealthAssessment({
    required this.id,
    required this.breedingId,
    required this.sowId,
    required this.sowNumber,
    required this.assessmentDate,
    required this.gestationDay,
    required this.appetite,
    required this.activityLevel,
    required this.movement,
    required this.physicalCondition,
    required this.behavior,
    required this.otherSigns,
    required this.notes,
    required this.photos,
    required this.riskLevel,
    required this.riskIndicators,
    required this.recommendation,
    this.actionTaken = '',
    this.actionTakenBy = '',
    required this.submittedBy,
    required this.submittedByName,
    required this.ownerId,
    this.farmId = '',
    this.createdAt,
    this.taskId,
    this.actionTakenAt,
  });

  final String id;

  /// The gestation cycle this assessment belongs to (`breedings/{id}`).
  final String breedingId;
  final String sowId;
  final String sowNumber;

  /// `yyyy-MM-dd` — the Manila calendar day the backend stamped on save.
  final String assessmentDate;

  /// Whole gestation days elapsed at [assessmentDate], derived server-side.
  final int gestationDay;

  // The six daily-condition checklist answers. Values are the exact wire
  // strings from `backend/src/utils/assessment.js` `ASSESSMENT_FIELDS`.
  final String appetite; // normal | reduced | no-appetite
  final String activityLevel; // normal | less-active | very-inactive
  final String movement; // normal | difficulty-walking
  final String physicalCondition; // no-concern | swelling | wound-or-injury
  final String behavior; // normal | unusual
  final String otherSigns; // none | unusual-discharge | other-concern

  final String notes;

  /// Base64 image data URLs, at most 5.
  final List<String> photos;

  /// `low` | `medium` | `high` — derived by the backend from the six answers.
  final String riskLevel;
  final List<String> riskIndicators;
  final String recommendation;

  /// What was done for the sow after the assessment — an optional follow-up,
  /// added/edited from View Assessment ("Not recorded yet" until then).
  /// Unrelated to [riskLevel]/[riskIndicators]/[recommendation].
  final String actionTaken;

  /// "Name • Role" credit line, server-stamped whenever [actionTaken] is saved.
  final String actionTakenBy;

  /// When [actionTaken] was last saved — null when never recorded (or saved
  /// before this was tracked).
  final DateTime? actionTakenAt;

  final String submittedBy;
  final String submittedByName;
  final String ownerId;

  /// The farm this record belongs to (Multiple Farms).
  final String farmId;
  final DateTime? createdAt;

  /// The Health Assessment task this assessment was submitted for (and
  /// completed), when it was one.
  final String? taskId;

  /// Newest first — by assessment day, then by submission time, so two
  /// assessments on the same day (e.g. a routine one and a later task's)
  /// always resolve to the one submitted last, as the backend orders them.
  static int newestFirst(HealthAssessment a, HealthAssessment b) {
    final byDay = b.assessmentDate.compareTo(a.assessmentDate);
    if (byDay != 0) return byDay;
    final at = a.createdAt, bt = b.createdAt;
    if (at == null || bt == null) return 0;
    return bt.compareTo(at);
  }

  static const String riskLow = 'low';
  static const String riskMedium = 'medium';
  static const String riskHigh = 'high';

  factory HealthAssessment.fromJson(Map<String, dynamic> json) =>
      HealthAssessment(
        id: json['id'] as String? ?? '',
        breedingId: json['breedingId'] as String? ?? '',
        sowId: json['sowId'] as String? ?? '',
        sowNumber: json['sowNumber'] as String? ?? '',
        assessmentDate: json['assessmentDate'] as String? ?? '',
        gestationDay: (json['gestationDay'] as num?)?.toInt() ?? 0,
        appetite: json['appetite'] as String? ?? '',
        activityLevel: json['activityLevel'] as String? ?? '',
        movement: json['movement'] as String? ?? '',
        physicalCondition: json['physicalCondition'] as String? ?? '',
        behavior: json['behavior'] as String? ?? '',
        otherSigns: json['otherSigns'] as String? ?? '',
        notes: json['notes'] as String? ?? '',
        photos: (json['photos'] as List<dynamic>? ?? const [])
            .whereType<String>()
            .toList(),
        riskLevel: json['riskLevel'] as String? ?? riskLow,
        riskIndicators: (json['riskIndicators'] as List<dynamic>? ?? const [])
            .whereType<String>()
            .toList(),
        recommendation: json['recommendation'] as String? ?? '',
        actionTaken: json['actionTaken'] as String? ?? '',
        actionTakenBy: json['actionTakenBy'] as String? ?? '',
        submittedBy: json['submittedBy'] as String? ?? '',
        submittedByName: json['submittedByName'] as String? ?? '',
        ownerId: json['ownerId'] as String? ?? '',
        farmId: json['farmId'] as String? ?? '',
        createdAt: json['createdAt'] is String
            ? DateTime.tryParse(json['createdAt'] as String)
            : null,
        taskId: json['taskId'] as String?,
        actionTakenAt: json['actionTakenAt'] is String
            ? DateTime.tryParse(json['actionTakenAt'] as String)
            : null,
      );
}
