import '../core/api_client.dart';
import '../models/user_profile.dart';

/// Matches the Figma Make prototype's `NotificationSettings` shape
/// (AppContext.tsx) — `taskOverdueTiming`/`sowAttentionTiming` are omitted
/// because the prototype's own UI never lets the user change them (fixed
/// "Immediately").
///
/// [taskReminderDays] is frozen/legacy (Phase 2) — no longer read by current
/// Task Reminder logic, kept only so old stored values aren't destroyed. Task
/// Reminder timing is [taskReminderMinutes] (Phase 4G): one of 0/15/30/60/120,
/// defaulting to 15 ("15 minutes before") for any account that has never
/// saved this field, shared identically by Owner and Caretaker (same field,
/// same options). Requirement 20 removed the old "1 day before" (1440)
/// option — the backend normalizes a stored 1440 back to 15 on read, so this
/// client never needs to handle that value itself.
class NotificationPreferences {
  const NotificationPreferences({
    required this.farrowingReminders,
    required this.taskReminders,
    required this.sowAttentionAlerts,
    required this.caretakerActivity,
    required this.farrowingPrepDays,
    required this.taskReminderDays,
    required this.taskReminderMinutes,
    this.heatCheckReminders = true,
    this.heatCheckReminderHour = 6,
  });

  /// The hour (0–23, Philippine time) heat check reminders go out.
  final int heatCheckReminderHour;

  final bool farrowingReminders;

  /// Day 18 / Day 38 heat check reminders (on unless turned off).
  final bool heatCheckReminders;
  final bool taskReminders;
  final bool sowAttentionAlerts;
  final bool caretakerActivity;
  final int farrowingPrepDays;
  final int taskReminderDays;
  final int taskReminderMinutes;

  /// Figma Make `AppContext.tsx`'s exact defaults, plus Phase 4G's
  /// `taskReminderMinutes` default — 15 ("15 minutes before") as of
  /// Requirement 20 (was 1440/"1 day before").
  static const defaults = NotificationPreferences(
    farrowingReminders: true,
    taskReminders: true,
    sowAttentionAlerts: true,
    caretakerActivity: true,
    farrowingPrepDays: 7,
    taskReminderDays: 1,
    taskReminderMinutes: 15,
  );

  factory NotificationPreferences.fromJson(Map<String, dynamic> json) =>
      NotificationPreferences(
        farrowingReminders: json['farrowingReminders'] as bool? ?? true,
        taskReminders: json['taskReminders'] as bool? ?? true,
        sowAttentionAlerts: json['sowAttentionAlerts'] as bool? ?? true,
        caretakerActivity: json['caretakerActivity'] as bool? ?? true,
        farrowingPrepDays: (json['farrowingPrepDays'] as num?)?.toInt() ?? 7,
        taskReminderDays: (json['taskReminderDays'] as num?)?.toInt() ?? 1,
        taskReminderMinutes:
            (json['taskReminderMinutes'] as num?)?.toInt() ?? 15,
        heatCheckReminders: json['heatCheckReminders'] as bool? ?? true,
        heatCheckReminderHour:
            (json['heatCheckReminderHour'] as num?)?.toInt() ?? 6,
      );

  Map<String, dynamic> toJson() => {
    'farrowingReminders': farrowingReminders,
    'taskReminders': taskReminders,
    'sowAttentionAlerts': sowAttentionAlerts,
    'caretakerActivity': caretakerActivity,
    'farrowingPrepDays': farrowingPrepDays,
    'taskReminderDays': taskReminderDays,
    'taskReminderMinutes': taskReminderMinutes,
    'heatCheckReminders': heatCheckReminders,
    'heatCheckReminderHour': heatCheckReminderHour,
  };

  NotificationPreferences copyWith({
    bool? farrowingReminders,
    bool? taskReminders,
    bool? sowAttentionAlerts,
    bool? caretakerActivity,
    int? farrowingPrepDays,
    int? taskReminderDays,
    int? taskReminderMinutes,
    bool? heatCheckReminders,
    int? heatCheckReminderHour,
  }) => NotificationPreferences(
    farrowingReminders: farrowingReminders ?? this.farrowingReminders,
    taskReminders: taskReminders ?? this.taskReminders,
    sowAttentionAlerts: sowAttentionAlerts ?? this.sowAttentionAlerts,
    caretakerActivity: caretakerActivity ?? this.caretakerActivity,
    farrowingPrepDays: farrowingPrepDays ?? this.farrowingPrepDays,
    taskReminderDays: taskReminderDays ?? this.taskReminderDays,
    taskReminderMinutes: taskReminderMinutes ?? this.taskReminderMinutes,
    heatCheckReminders: heatCheckReminders ?? this.heatCheckReminders,
    heatCheckReminderHour: heatCheckReminderHour ?? this.heatCheckReminderHour,
  );
}

/// Phase 2 Preferences (`language`/`notificationSettings`), read from
/// `GET /api/users/me`. Kept separate from [UserProfile] (role/displayName/
/// email) since it's a distinct concern read at different times.
class UserPreferences {
  const UserPreferences({
    required this.language,
    required this.notificationSettings,
    this.phone,
    this.recoveryEmail,
  });

  /// `"en"` or `"tl"`.
  final String language;
  final NotificationPreferences notificationSettings;

  /// Optional, contact only (never a login).
  final String? phone;

  /// Owners only, optional: used only to confirm it's them if locked out.
  final String? recoveryEmail;

  factory UserPreferences.fromJson(Map<String, dynamic> json) =>
      UserPreferences(
        language: json['language'] as String? ?? 'en',
        phone: json['phone'] as String?,
        recoveryEmail: json['recoveryEmail'] as String?,
        notificationSettings: NotificationPreferences.fromJson(
          json['notificationSettings'] as Map<String, dynamic>? ?? const {},
        ),
      );
}

/// Auth / profile endpoints that are neither sow- nor breeding-specific.
class UserApi {
  UserApi(this._client);

  final ApiClient _client;

  /// Called after a language or notification setting is saved (the phone
  /// plans its reminders again).
  void Function()? onPreferencesSaved;

  /// `GET /api/users/me` — the authenticated user's own Firestore profile
  /// (uid, email, displayName, role). Auth required, no role required.
  /// Throws `ApiException` (404) when the profile has not been created yet.
  Future<UserProfile> fetchMe() async {
    final data = await _client.get('/api/users/me') as Map<String, dynamic>;
    return UserProfile.fromJson(data['user'] as Map<String, dynamic>);
  }

  /// Has this account finished or skipped the phone tour? (`tourSeen.phone`;
  /// a server without it counts as seen, so nothing pops up.)
  Future<bool> fetchPhoneTourSeen() async {
    final data = await _client.get('/api/users/me') as Map<String, dynamic>;
    final user = data['user'] as Map<String, dynamic>? ?? const {};
    final seen = user['tourSeen'];
    if (seen is! Map) return true;
    return seen['phone'] != null;
  }

  /// The phone tour was finished or skipped: don't show it by itself again.
  Future<void> markPhoneTourSeen() =>
      _client.post('/api/users/me/tour-seen', body: {'platform': 'phone'});

  /// `GET /api/users/me` — Phase 2 Preferences only (`language`/
  /// `notificationSettings`). Same endpoint as [fetchMe]; kept as a separate
  /// method so callers that only need Preferences don't depend on
  /// [UserProfile].
  Future<UserPreferences> fetchPreferences() async {
    final data = await _client.get('/api/users/me') as Map<String, dynamic>;
    return UserPreferences.fromJson(data['user'] as Map<String, dynamic>);
  }

  /// `POST /api/auth/register` — the backend creates the Firebase Auth user via
  /// the Admin SDK. No token required; the client signs in afterwards.
  Future<void> register({
    required String email,
    required String password,
    required String displayName,
  }) {
    return _client.post(
      '/api/auth/register',
      authenticated: false,
      body: {'email': email, 'password': password, 'displayName': displayName},
    );
  }

  /// `POST /api/users/profile` — writes the Firestore `users/{uid}` doc so the
  /// backend role middleware can resolve the user. Requires a Bearer token.
  ///
  /// [farmName] is Owner-only and optional — the farm name entered at
  /// signup, held by the backend only until `ensureOwnerFarm`'s bootstrap
  /// consumes it when creating this Owner's very first farm.
  Future<void> createProfile({
    required String uid,
    required String email,
    required String displayName,
    required String role,
    String? farmName,
  }) {
    return _client.post(
      '/api/users/profile',
      body: {
        'uid': uid,
        'email': email,
        'displayName': displayName,
        'role': role,
        'farmName': ?farmName,
      },
    );
  }

  /// `PATCH /api/users/me` — persists the Firestore side of a profile change.
  /// `displayName` — call alongside `AuthService.updateDisplayName`'s Firebase
  /// Auth update so both stay in sync. `email` — Firestore's copy is
  /// denormalised; Firebase Auth is the actual source of truth, and
  /// `verifyBeforeUpdateEmail` doesn't change it until the user clicks the
  /// verification link in their inbox, so this is called opportunistically on
  /// every load/login (see `AuthController._resolveProfile`) rather than
  /// right when the change is requested. `language`/`notificationSettings` —
  /// Phase 2 Preferences; persisted here (instead of the prototype's
  /// localStorage) so they follow the Owner across Web and Mobile. Neither
  /// triggers any actual behavior yet (no app-wide translation, no
  /// notification delivery).
  Future<void> updateMe({
    String? displayName,
    String? email,
    String? language,
    NotificationPreferences? notificationSettings,
  }) async {
    await _client.patch(
      '/api/users/me',
      body: {
        'displayName': ?displayName,
        'email': ?email,
        'language': ?language,
        if (notificationSettings != null)
          'notificationSettings': notificationSettings.toJson(),
      },
    );
    if (language != null || notificationSettings != null)
      onPreferencesSaved?.call();
  }

  /// `POST /api/help-requests` — login help, "Request help from the team".
  /// No token: the person can't get in. Same as Web.
  Future<void> sendHelpRequest({
    required String name,
    required String farmName,
    required String oldEmail,
    required String contactEmail,
    required String message,
  }) {
    return _client.post(
      '/api/help-requests',
      authenticated: false,
      body: {
        'name': name,
        'farmName': farmName,
        'oldEmail': oldEmail,
        'contactEmail': contactEmail,
        'message': message,
      },
    );
  }

  /// `PATCH /api/users/me` — contact: phone, and the Owner's recovery email
  /// ("" clears one; null leaves it).
  Future<void> updateContact({String? phone, String? recoveryEmail}) async {
    await _client.patch(
      '/api/users/me',
      body: {'phone': ?phone, 'recoveryEmail': ?recoveryEmail},
    );
  }

  /// `POST /api/auth/reset-check` — Forgot password asks first whether the
  /// email has an account: 'ok', 'not-registered', 'caretaker' or
  /// 'disabled'. No token. A phone may check only a few times a minute
  /// (`ApiException` 429).
  Future<String> checkResetEmail(String email) async {
    final data = await _client.post(
      '/api/auth/reset-check',
      authenticated: false,
      body: {'email': email},
    ) as Map<String, dynamic>;
    return data['status'] as String? ?? 'ok';
  }

  /// `GET /api/users/me/delete-preview` — what deleting this account
  /// removes: the role, and per farm its counts (Owner) or the open work
  /// that goes back to the Owner (Caretaker).
  Future<Map<String, dynamic>> fetchDeletePreview() async =>
      await _client.get('/api/users/me/delete-preview') as Map<String, dynamic>;

  /// `DELETE /api/users/me` — deletes this account (the password must have
  /// been entered just now; see `AuthController.deleteAccount`).
  Future<void> deleteMe() => _client.delete('/api/users/me');
}
