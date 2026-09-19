/// Mirrors the sow shape returned by the backend (`sowController.serializeSow`)
/// for `GET/POST/PATCH /api/sows`.
class Sow {
  const Sow({
    required this.id,
    required this.tagId,
    required this.breed,
    required this.weight,
    required this.status,
    required this.notes,
    required this.archived,
    required this.ownerId,
    this.previousGestationDays,
    this.farmId = '',
    this.assignedTo,
    this.archivedAt,
    this.createdAt,
  });

  final String id;
  final String tagId;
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
  final DateTime? createdAt;

  static const String statusOpen = 'Open';
  static const String statusInGestation = 'In Gestation';

  bool get isInGestation => status == statusInGestation;

  factory Sow.fromJson(Map<String, dynamic> json) => Sow(
        id: json['id'] as String? ?? '',
        tagId: json['tagId'] as String? ?? '',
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
        createdAt: _parseDate(json['createdAt']),
      );

  static DateTime? _parseDate(Object? value) =>
      value is String ? DateTime.tryParse(value) : null;
}
