/// A caretaker relationship's lifecycle status: [pending] until the invited
/// Caretaker accepts or declines, [active] once accepted, [declined] if
/// declined (the record is kept, not deleted — matches the Figma flow).
enum CaretakerStatus {
  pending('pending'),
  active('active'),
  declined('declined');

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

/// A caretaker's outstanding request to leave the farm (Phase 9) — present
/// only while `status == "pending"`. Cleared to null by the Owner (approve,
/// which removes the whole relationship, or decline) or by the caretaker
/// cancelling it themselves.
class LeaveRequest {
  const LeaveRequest({required this.status, required this.requestedAt});

  /// Currently always `"pending"` — the record is cleared to null rather
  /// than transitioned to an "approved"/"declined" terminal state.
  final String status;
  final DateTime? requestedAt;

  bool get isPending => status == 'pending';

  factory LeaveRequest.fromJson(Map<String, dynamic> json) => LeaveRequest(
        status: json['status'] as String? ?? '',
        requestedAt: json['requestedAt'] is String
            ? DateTime.tryParse(json['requestedAt'] as String)
            : null,
      );
}

/// Mirrors `caretakerController.serializeCaretaker` for
/// `GET/POST /api/caretakers` and the `/:id/resend` action.
class Caretaker {
  const Caretaker({
    required this.id,
    required this.ownerId,
    required this.email,
    required this.name,
    required this.status,
    required this.invitedAt,
    required this.joinedAt,
    this.farmId = '',
    this.farmName,
    this.ownerName,
    this.leaveRequest,
    this.createdAt,
    this.canRecordFarrowing = false,
  });

  final String id;
  final String ownerId;
  final String email;

  /// The caretaker's own account display name once linked — falls back to
  /// [email] server-side (`serializeCaretaker`), so this is never empty.
  /// Always equal to [email] for a still-pending invitation.
  final String name;
  final CaretakerStatus status;

  /// Phase 9 — null unless the caretaker has an outstanding leave request.
  final LeaveRequest? leaveRequest;

  final DateTime? invitedAt;
  final DateTime? joinedAt;

  /// The farm this relationship belongs to (Multiple Farms).
  final String farmId;

  /// Only present on the Caretaker self-service responses
  /// (`GET/POST /api/caretakers/me*`) — a Caretaker has no other way to see
  /// the farm's name, since `/api/farms` stays Owner-only. Null on every
  /// Owner-side response (list/invite/resend/patch), which doesn't need it.
  final String? farmName;

  /// The farm owner's display name (falls back to their email server-side —
  /// see `serializeCaretakerForSelf`), resolved for the Caretaker self-service
  /// responses only, for the same reason as [farmName]: a Caretaker has no
  /// other way to look up the Owner's name. Null on every Owner-side response.
  final String? ownerName;

  final DateTime? createdAt;

  /// Phase 3 (Caretaker Access redesign) — Owner-granted permission to
  /// record farrowing, independent of sow assignment: a Caretaker can be
  /// assigned a sow without this, or have this without currently being
  /// assigned any sow (farrowing still isn't allowed in that case —
  /// assignment is checked separately, server-side, at the moment of the
  /// action; see backend/src/utils/caretakerAccess.js's canRecordFarrowing).
  /// Exact backend field name, no renaming.
  final bool canRecordFarrowing;

  factory Caretaker.fromJson(Map<String, dynamic> json) => Caretaker(
        id: json['id'] as String? ?? '',
        ownerId: json['ownerId'] as String? ?? '',
        email: json['email'] as String? ?? '',
        name: (json['name'] as String?) ?? (json['email'] as String? ?? ''),
        status: CaretakerStatus.fromWire(json['status'] as String?),
        invitedAt: json['invitedAt'] is String
            ? DateTime.tryParse(json['invitedAt'] as String)
            : null,
        joinedAt: json['joinedAt'] is String
            ? DateTime.tryParse(json['joinedAt'] as String)
            : null,
        farmId: json['farmId'] as String? ?? '',
        farmName: json['farmName'] as String?,
        ownerName: json['ownerName'] as String?,
        leaveRequest: json['leaveRequest'] is Map<String, dynamic>
            ? LeaveRequest.fromJson(json['leaveRequest'] as Map<String, dynamic>)
            : null,
        createdAt: json['createdAt'] is String
            ? DateTime.tryParse(json['createdAt'] as String)
            : null,
        canRecordFarrowing: json['canRecordFarrowing'] as bool? ?? false,
      );
}
