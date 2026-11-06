import '../core/date_utils.dart';

/// One entry in [Breeding.breedingAttempts] (backend `withLastAttempt`).
class BreedingAttempt {
  const BreedingAttempt({
    required this.date,
    required this.result,
    this.boarId,
    this.lostDate,
    this.lostReason,
    this.lostNote,
    this.reason,
  });

  final String date; // yyyy-MM-dd
  final String? boarId;

  /// `pending`, `confirmed`, or `unsuccessful`.
  final String result;

  /// Set when this pregnancy was lost before farrowing (or ended by archiving
  /// the sow): when, and `returned-to-heat` / `aborted` / `other` /
  /// `sow-archived`.
  final String? lostDate;
  final String? lostReason;

  /// "other": what happened, in the Owner's words.
  final String? lostNote;

  /// Why she was marked not pregnant (before being confirmed):
  /// `heat-seen` / `other`.
  final String? reason;

  factory BreedingAttempt.fromJson(Map<String, dynamic> json) =>
      BreedingAttempt(
        date: json['date'] as String? ?? '',
        boarId: json['boarId'] as String?,
        result: json['result'] as String? ?? 'pending',
        lostDate: json['lostDate'] as String?,
        lostReason: json['lostReason'] as String?,
        lostNote: json['lostNote'] as String?,
        reason: json['reason'] as String?,
      );
}

/// Who recorded a farrowing — derived and stored server-side, never client
/// input. Mirrors backend `buildFarrowedBy`.
class FarrowedBy {
  const FarrowedBy({required this.role, required this.userId, required this.name});

  /// `"Owner"` or `"Caretaker"`.
  final String role;
  final String userId;
  final String name;

  factory FarrowedBy.fromJson(Map<String, dynamic> json) => FarrowedBy(
        role: json['role'] as String? ?? '',
        userId: json['userId'] as String? ?? '',
        name: json['name'] as String? ?? '',
      );
}

/// Who confirmed the pregnancy / marked the breeding unsuccessful.
class PregnancyDecidedBy {
  const PregnancyDecidedBy({required this.role, required this.userId, required this.name, this.at});

  /// `"Owner"` or `"Caretaker"`.
  final String role;
  final String? userId;
  final String name;
  final String? at;

  factory PregnancyDecidedBy.fromJson(Map<String, dynamic> json) => PregnancyDecidedBy(
        role: json['role'] as String? ?? '',
        userId: json['userId'] as String?,
        name: json['name'] as String? ?? '',
        at: json['at'] as String?,
      );
}

/// Mirrors `breedingController.serializeBreeding` for
/// `GET/POST/PATCH /api/breedings` and the
/// `/:id/{confirm,unsuccessful,rebreed,farrow}` actions.
class Breeding {
  const Breeding({
    required this.id,
    required this.sowId,
    required this.sowNumber,
    required this.breed,
    required this.breedingDate,
    required this.gestationDays,
    required this.expectedFarrowingDate,
    required this.boarId,
    required this.notes,
    required this.pregnancyStatus,
    required this.breedingAttempts,
    required this.completed,
    required this.ownerId,
    this.farmId = '',
    this.farrowingDate,
    this.totalBorn,
    this.bornAlive,
    this.stillborn,
    this.mummified,
    this.farrowingNotes,
    this.farrowedBy,
    this.decidedBy,
    this.farrowingCaretakerId,
    this.farrowingCaretakerName,
    this.weanedOn,
    this.litterEndReason,
    this.weanedCount,
    this.litterTakenTo,
    this.litterTakenSowId,
    this.litterTakenSowTag,
    this.litterEndWhy,
    this.litterEndNote,
    this.penMovedTo,
    this.penMovedOn,
    this.penBeforeMove,
    this.penBackTo,
    this.penBackOn,
    this.actualGestationDays,
    this.createdAt,
  });

  final String id;
  final String sowId;
  final String sowNumber;
  final String breed;
  final String breedingDate; // yyyy-MM-dd
  final int gestationDays;
  final String expectedFarrowingDate; // yyyy-MM-dd
  final String boarId;
  final String notes;

  /// `pending`, `confirmed`, or `unsuccessful`.
  final String pregnancyStatus;
  final List<BreedingAttempt> breedingAttempts;
  final bool completed;
  final String ownerId;

  /// The farm this record belongs to (Multiple Farms).
  final String farmId;

  // Farrowing result — populated after POST /api/breedings/:id/farrow.
  final String? farrowingDate;
  final int? totalBorn;
  final int? bornAlive;
  final int? stillborn;
  final int? mummified;
  final String? farrowingNotes;

  /// Who recorded the farrowing — null for legacy records recorded before
  /// this field existed.
  final FarrowedBy? farrowedBy;

  /// Null: not decided yet (or decided before this was recorded).
  final PregnancyDecidedBy? decidedBy;

  /// Who records this pregnancy's farrowing: null = the Owner; else the
  /// caretaker it was handed over to on the gestation card. Same as Web.
  final String? farrowingCaretakerId;

  /// That caretaker's name — sent on the caretaker's own list only, so a
  /// caretaker sees "Ben", not "the farm owner", on another's sow.
  final String? farrowingCaretakerName;

  /// The day her litter was weaned (or her piglets died / were moved); null
  /// = not yet. Weaning ends her After Farrowing stage. Same as Web.
  final String? weanedOn;

  /// Why her litter ended that day: 'weaned', 'died', 'gone' (all left her
  /// early) or 'fostered' (older records, and archiving a nursing sow).
  final String? litterEndReason;

  /// How many piglets were weaned (null = not said).
  final int? weanedCount;

  /// Taken from her: where the piglets went ('bottle' / 'sow' / 'farm' /
  /// 'with-her'), the other sow (id + tag), and why ('no-milk' / 'sick' /
  /// 'sow-died' / 'crushing'). Same as Web.
  final String? litterTakenTo;
  final String? litterTakenSowId;
  final String? litterTakenSowTag;
  final String? litterEndWhy;

  /// What the farmer typed: the "Other" reason (all died) or what happened
  /// (gone early). Same as Web.
  final String? litterEndNote;

  /// Her pen moves in this cycle (null = not moved): to the farrowing pen
  /// ([penMovedTo], from [penBeforeMove]) and back ([penBackTo]). Dates
  /// `yyyy-MM-dd`. Same as Web.
  final String? penMovedTo;
  final String? penMovedOn;
  final String? penBeforeMove;
  final String? penBackTo;
  final String? penBackOn;

  /// Whole days from breedingDate to farrowingDate, computed by the backend.
  /// Null while not completed.
  final int? actualGestationDays;

  final DateTime? createdAt;

  static const String statusPending = 'pending';
  static const String statusConfirmed = 'confirmed';
  static const String statusUnsuccessful = 'unsuccessful';

  bool get isConfirmed => pregnancyStatus == statusConfirmed;

  /// Orders two records oldest -> newest by the sow's own timeline, not the
  /// order they were typed in (old cycles entered later still land in the
  /// right place) — same rule as Web's lib/cycles.ts:
  ///  1. the current, unfinished cycle is always the newest;
  ///  2. then by [breedingDate];
  ///  3. then by [farrowingDate];
  ///  4. then by [createdAt] (only so the order never changes).
  /// Used to assign the cycle number (Cycle #1 = her first, highest = most
  /// recent); lists are then displayed strictly by that number, highest first.
  static int compareChronology(Breeding a, Breeding b) {
    if (a.completed != b.completed) return a.completed ? -1 : 1;
    final byBred = _compareNullableDates(
      parseDate(a.breedingDate),
      parseDate(b.breedingDate),
    );
    if (byBred != 0) return byBred;
    final byFarrowed = _compareNullableDates(
      parseDate(a.farrowingDate),
      parseDate(b.farrowingDate),
    );
    if (byFarrowed != 0) return byFarrowed;
    return _compareNullableDates(a.createdAt, b.createdAt);
  }

  static int _compareNullableDates(DateTime? a, DateTime? b) {
    if (a == null && b == null) return 0;
    if (a == null) return -1; // unknown dates sort earliest (treated as oldest)
    if (b == null) return 1;
    return a.compareTo(b);
  }

  factory Breeding.fromJson(Map<String, dynamic> json) => Breeding(
        id: json['id'] as String? ?? '',
        sowId: json['sowId'] as String? ?? '',
        sowNumber: json['sowNumber'] as String? ?? '',
        breed: json['breed'] as String? ?? '',
        breedingDate: json['breedingDate'] as String? ?? '',
        gestationDays: (json['gestationDays'] as num?)?.toInt() ?? 114,
        expectedFarrowingDate: json['expectedFarrowingDate'] as String? ?? '',
        boarId: json['boarId'] as String? ?? '',
        notes: json['notes'] as String? ?? '',
        pregnancyStatus: json['pregnancyStatus'] as String? ?? statusPending,
        breedingAttempts: (json['breedingAttempts'] as List<dynamic>? ?? const [])
            .whereType<Map<String, dynamic>>()
            .map(BreedingAttempt.fromJson)
            .toList(),
        completed: json['completed'] as bool? ?? false,
        ownerId: json['ownerId'] as String? ?? '',
        farmId: json['farmId'] as String? ?? '',
        farrowingDate: json['farrowingDate'] as String?,
        totalBorn: (json['totalBorn'] as num?)?.toInt(),
        bornAlive: (json['bornAlive'] as num?)?.toInt(),
        stillborn: (json['stillborn'] as num?)?.toInt(),
        mummified: (json['mummified'] as num?)?.toInt(),
        farrowingNotes: json['farrowingNotes'] as String?,
        farrowedBy: json['farrowedBy'] is Map<String, dynamic>
            ? FarrowedBy.fromJson(json['farrowedBy'] as Map<String, dynamic>)
            : null,
        decidedBy: json['decidedBy'] is Map<String, dynamic>
            ? PregnancyDecidedBy.fromJson(json['decidedBy'] as Map<String, dynamic>)
            : null,
        farrowingCaretakerId: json['farrowingCaretakerId'] as String?,
        farrowingCaretakerName: json['farrowingCaretakerName'] as String?,
        weanedOn: json['weanedOn'] as String?,
        litterEndReason: json['litterEndReason'] as String?,
        weanedCount: (json['weanedCount'] as num?)?.toInt(),
        litterTakenTo: json['litterTakenTo'] as String?,
        litterTakenSowId: json['litterTakenSowId'] as String?,
        litterTakenSowTag: json['litterTakenSowTag'] as String?,
        litterEndWhy: json['litterEndWhy'] as String?,
        litterEndNote: json['litterEndNote'] as String?,
        penMovedTo: json['penMovedTo'] as String?,
        penMovedOn: json['penMovedOn'] as String?,
        penBeforeMove: json['penBeforeMove'] as String?,
        penBackTo: json['penBackTo'] as String?,
        penBackOn: json['penBackOn'] as String?,
        actualGestationDays: (json['actualGestationDays'] as num?)?.toInt(),
        createdAt: json['createdAt'] is String
            ? DateTime.tryParse(json['createdAt'] as String)
            : null,
      );
}
