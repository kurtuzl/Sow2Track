/// Mirrors the Firestore `users/{uid}` document written by
/// `POST /api/users/profile` (backend `userController.createUserProfile`).
///
/// There is no GET-profile endpoint yet; this model exists for the sign-up
/// write and for role checks once such an endpoint lands.
class UserProfile {
  const UserProfile({
    required this.uid,
    required this.email,
    required this.displayName,
    required this.role,
  });

  final String uid;
  final String email;
  final String displayName;

  /// Backend role vocabulary: `Owner`, `Caretaker`, or `Admin`.
  final String role;

  static const String roleOwner = 'Owner';
  static const String roleCaretaker = 'Caretaker';
  static const String roleAdmin = 'Admin';

  bool get isOwner => role == roleOwner;
  bool get isCaretaker => role == roleCaretaker;
  bool get isAdmin => role == roleAdmin;
  bool get hasKnownRole =>
      role == roleOwner || role == roleCaretaker || role == roleAdmin;

  /// `role` is left as `''` when absent so callers can detect a malformed
  /// profile rather than silently defaulting to Owner.
  factory UserProfile.fromJson(Map<String, dynamic> json) => UserProfile(
        uid: json['uid'] as String? ?? '',
        email: json['email'] as String? ?? '',
        displayName: json['displayName'] as String? ?? '',
        role: json['role'] as String? ?? '',
      );

  Map<String, dynamic> toJson() => {
        'uid': uid,
        'email': email,
        'displayName': displayName,
        'role': role,
      };

  UserProfile copyWith({String? displayName, String? role}) => UserProfile(
        uid: uid,
        email: email,
        displayName: displayName ?? this.displayName,
        role: role ?? this.role,
      );
}
