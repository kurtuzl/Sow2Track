/// A caretaker relationship's lifecycle status. No caretaker can ever reach
/// [active] in this phase — there is no Caretaker-side accept flow yet (a
/// later, deferred phase) — so the Owner UI will realistically always show
/// every relationship as [pending]. That's expected, not a bug.
enum CaretakerStatus {
  pending('pending'),
  active('active');

  const CaretakerStatus(this.wire);

  /// The exact string persisted in Firestore / sent over the API.
  final String wire;

  /// Maps an API string back to the enum, falling back to [pending] for any
  /// unknown value (matches the backend's own default).
  static CaretakerStatus fromWire(String? value) {
    for (final status in CaretakerStatus.values) {
      if (status.wire == value) return status;
    }
    return CaretakerStatus.pending;
  }
}

/// Mirrors `caretakerController.serializeCaretaker` for
/// `GET/POST /api/caretakers` and the `/:id/resend` + `PATCH` actions.
class Caretaker {
  const Caretaker({
    required this.id,
    required this.ownerId,
    required this.email,
    required this.status,
    required this.farrowingAccess,
    required this.invitedAt,
    required this.joinedAt,
    this.farmId = '',
    this.createdAt,
  });

  final String id;
  final String ownerId;
  final String email;
  final CaretakerStatus status;
  final bool farrowingAccess;

  final DateTime? invitedAt;
  final DateTime? joinedAt;

  /// The farm this relationship belongs to (Multiple Farms).
  final String farmId;
  final DateTime? createdAt;

  factory Caretaker.fromJson(Map<String, dynamic> json) => Caretaker(
        id: json['id'] as String? ?? '',
        ownerId: json['ownerId'] as String? ?? '',
        email: json['email'] as String? ?? '',
        status: CaretakerStatus.fromWire(json['status'] as String?),
        farrowingAccess: json['farrowingAccess'] as bool? ?? false,
        invitedAt: json['invitedAt'] is String
            ? DateTime.tryParse(json['invitedAt'] as String)
            : null,
        joinedAt: json['joinedAt'] is String
            ? DateTime.tryParse(json['joinedAt'] as String)
            : null,
        farmId: json['farmId'] as String? ?? '',
        createdAt: json['createdAt'] is String
            ? DateTime.tryParse(json['createdAt'] as String)
            : null,
      );
}
