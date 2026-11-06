/// Mirrors the sow shape returned by the backend (`sowController.serializeSow`)
/// for `GET/POST/PATCH /api/sows`.
class Sow {
  const Sow({
    required this.id,
    required this.tagId,
    required this.breed,
    this.idType,
    this.looks = '',
    this.pen = '',
    required this.weight,
    required this.status,
    required this.notes,
    required this.archived,
    required this.ownerId,
    this.previousGestationDays,
    this.farmId = '',
    this.assignedTo,
    this.archivedAt,
    this.archiveReason,
    this.archiveNote,
    this.leftOn,
    this.archiveWhy,
    this.createdAt,
    this.assignmentStatus,
    this.assignedToName,
  });

  final String id;
  final String tagId;

  /// How she's identified — 'ear_tag' / 'ear_notch' / 'name'; null = not set
  /// yet (registered before this was asked).
  final String? idType;

  /// How she looks (with a name).
  final String looks;

  /// Where she is now (not an ID — it changes when she moves).
  final String pen;
  final String breed;
  final String weight;

  /// Backend only emits `Open` or `In Gestation`.
  final String status;
  final String notes;

  /// This sow's own previously-recorded gestation length in days, if any —
  /// offered as a second Gestation Days option (alongside the 114-day
  /// standard) when creating a breeding for this specific sow. `null` when
  /// the sow has no previous record.
  final int? previousGestationDays;
  final bool archived;
  final String ownerId;

  /// The farm this record belongs to (Multiple Farms).
  final String farmId;

  /// A `Caretaker.id` this sow is assigned to, or null when unassigned.
  /// Mirrors `Task.assignedTo`. Only an active caretaker may hold this.
  final String? assignedTo;

  final DateTime? archivedAt;

  /// Why she left the farm: sold / culled / died / other — null when not
  /// archived, or archived before this was asked.
  final String? archiveReason;

  /// Archived: a note in the farmer's words (required for "Other"). Same
  /// as Web.
  final String? archiveNote;

  /// The day she died / was sold / culled / left (`yyyy-MM-dd`) — null when
  /// archived before this was asked (then [archivedAt] is that day).
  final String? leftOn;

  /// What happened (Died / Culled), optional — see [archiveWhys].
  final String? archiveWhy;
  final DateTime? createdAt;

  /// Phase 4 (Caretaker Access redesign) — present only on responses from the
  /// farm-wide Caretaker visibility endpoints (`GET /api/sows/farm-visible`
  /// and `.../farm-visible/:id`), backend-derived there so the client never
  /// has to infer it from a raw [assignedTo] id: `"mine" | "other" |
  /// "unassigned"`. Null on every Owner-side response (list/get/create/
  /// update) and on `GET /api/sows/mine` (always "mine" there anyway, by
  /// construction — not worth sending).
  final String? assignmentStatus;

  /// Set only when [assignmentStatus] is `"other"` — the other caretaker's
  /// display name (falling back to the local part of their email
  /// server-side), never their email or any other identity detail. Null
  /// otherwise.
  final String? assignedToName;

  static const String statusOpen = 'Open';
  static const String statusInGestation = 'In Gestation';
  static const String assignmentMine = 'mine';
  static const String assignmentOther = 'other';
  static const String assignmentUnassigned = 'unassigned';

  bool get isInGestation => status == statusInGestation;

  factory Sow.fromJson(Map<String, dynamic> json) => Sow(
        id: json['id'] as String? ?? '',
        tagId: json['tagId'] as String? ?? '',
        idType: json['idType'] as String?,
        looks: json['looks'] as String? ?? '',
        pen: json['pen'] as String? ?? '',
        breed: json['breed'] as String? ?? '',
        weight: json['weight'] as String? ?? '',
        status: json['status'] as String? ?? statusOpen,
        notes: json['notes'] as String? ?? '',
        previousGestationDays: (json['previousGestationDays'] as num?)?.toInt(),
        archived: json['archived'] as bool? ?? false,
        ownerId: json['ownerId'] as String? ?? '',
        farmId: json['farmId'] as String? ?? '',
        assignedTo: json['assignedTo'] as String?,
        archivedAt: _parseDate(json['archivedAt']),
        archiveReason: json['archiveReason'] as String?,
        archiveNote: json['archiveNote'] as String?,
        leftOn: json['leftOn'] as String?,
        archiveWhy: json['archiveWhy'] as String?,
        createdAt: _parseDate(json['createdAt']),
        assignmentStatus: json['assignmentStatus'] as String?,
        assignedToName: json['assignedToName'] as String?,
      );

  static DateTime? _parseDate(Object? value) =>
      value is String ? DateTime.tryParse(value) : null;
}
