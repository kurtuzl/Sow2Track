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
    this.photoCount = 0,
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
    this.actionTakenByUid,
    this.daysAfterFarrowing,
    this.formVersion = 1,
    this.stage = 'gestation',
    this.waterIntake,
    this.breathing = const [],
    this.bodyCondition,
    this.bodySigns = const [],
    this.pregnancySigns = const [],
    this.udderSigns = const [],
    this.manure,
    this.temperatureC,
    this.notImproving = false,
    this.indicatorCodes = const [],
    this.advice = AssessmentAdvice.none,
  });

  final String id;

  /// The gestation cycle this assessment belongs to (`breedings/{id}`) —
  /// '' only for an Open-stage assessment of a never-bred sow.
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
  // physicalCondition / otherSigns: the original (v1) form only ('' on v2).
  final String physicalCondition; // no-concern | swelling | wound-or-injury
  final String behavior; // normal | unusual (v1) | restless | isolating | aggressive
  final String otherSigns; // none | unusual-discharge | other-concern

  /// 1 = the original six questions; 2 = the stage-aware checklist.
  final int formVersion;

  /// Her stage when assessed: gestation | lactating | open | bred.
  final String stage;

  // Health Assessment v2 answers.
  final String? waterIntake; // normal | less | unsure
  final List<String> breathing; // coughing | heavy-breathing
  final String? bodyCondition; // thin | good | fat
  final List<String> bodySigns; // swelling | wound | skin-redness | sores
  final List<String> pregnancySigns; // discharge | bloody-discharge | straining | abortion-signs
  final List<String> udderSigns; // hard-hot-red | refuses-nursing | piglets-hungry | bad-discharge
  final String? manure; // normal | hard | watery | bloody
  final double? temperatureC;

  /// The same warning sign as at her previous check (raised one level).
  final bool notImproving;

  /// Warning-sign codes (translated by the app); [riskIndicators] holds
  /// their English labels.
  final List<String> indicatorCodes;

  /// Practical tips and stage context for the Suggested next step.
  final AssessmentAdvice advice;

  bool get isV2 => formVersion == 2;

  final String notes;

  /// Base64 image data URLs, at most 5.
  final List<String> photos;

  /// How many photos it has — lists send only this (photos load on view).
  final int photoCount;

  /// Photos it has, or that it will load when shown.
  int get photosTotal => photos.isNotEmpty ? photos.length : photoCount;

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

  /// The account that saved [actionTaken] (null for older entries) — for
  /// "Recorded by You".
  final String? actionTakenByUid;

  /// Assessed after farrowing (until weaning): her day of lactation then;
  /// null for an assessment in gestation.
  final int? daysAfterFarrowing;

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
        photoCount: (json['photoCount'] as num?)?.toInt() ?? 0,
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
        actionTakenByUid: json['actionTakenByUid'] as String?,
        daysAfterFarrowing: (json['daysAfterFarrowing'] as num?)?.toInt(),
        formVersion: (json['formVersion'] as num?)?.toInt() ?? 1,
        stage: json['stage'] as String? ??
            ((json['daysAfterFarrowing'] as num?) != null ? 'lactating' : 'gestation'),
        waterIntake: json['waterIntake'] as String?,
        breathing: _strings(json['breathing']),
        bodyCondition: json['bodyCondition'] as String?,
        bodySigns: _strings(json['bodySigns']),
        pregnancySigns: _strings(json['pregnancySigns']),
        udderSigns: _strings(json['udderSigns']),
        manure: json['manure'] as String?,
        temperatureC: (json['temperatureC'] as num?)?.toDouble(),
        notImproving: json['notImproving'] == true,
        indicatorCodes: _strings(json['indicatorCodes']),
        advice: json['advice'] is Map<String, dynamic>
            ? AssessmentAdvice.fromJson(json['advice'] as Map<String, dynamic>)
            : AssessmentAdvice.none,
      );
}

List<String> _strings(Object? value) =>
    (value as List<dynamic>? ?? const []).whereType<String>().toList();

/// What the app needs to explain a result: practical tips (codes, most
/// urgent first), signs that can be normal for her stage, and whether she's
/// close to farrowing / just farrowed. Same as Web's `AssessmentAdvice`.
class AssessmentAdvice {
  const AssessmentAdvice({
    this.tips = const [],
    this.softCodes = const [],
    this.nearFarrowing = false,
    this.earlyPostpartum = false,
  });

  final List<String> tips;
  final List<String> softCodes;
  final bool nearFarrowing;
  final bool earlyPostpartum;

  static const none = AssessmentAdvice();

  factory AssessmentAdvice.fromJson(Map<String, dynamic> json) => AssessmentAdvice(
        tips: _strings(json['tips']),
        softCodes: _strings(json['softCodes']),
        nearFarrowing: json['nearFarrowing'] == true,
        earlyPostpartum: json['earlyPostpartum'] == true,
      );
}
