import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../core/errors.dart';
import '../models/user_profile.dart';
import '../services/auth_service.dart';
import '../services/user_api.dart';
import '../core/date_utils.dart';
import '../i18n/translations.dart';

/// Local persistence key for the pre-auth (Login/Signup/Forgot Password)
/// language preference — see [AuthController.language].
const _languagePrefsKey = 'sow2track_language';

enum AuthStatus { unknown, authenticated, unauthenticated }

/// Load state of the backend profile, which carries the authoritative role.
enum ProfileStatus { none, loading, ready, error }

/// App-wide auth state. Bridges [AuthService]'s Firebase stream into a
/// [ChangeNotifier] and resolves the signed-in user's real role from the
/// backend (`GET /api/users/me`), validating it against the role picked on the
/// Login screen.
class AuthController extends ChangeNotifier {
  AuthController(this._authService, this._userApi) {
    _sub = _authService.authStateChanges().listen(_onAuthStateChanged);
    unawaited(_loadStoredLanguage());
  }

  final AuthService _authService;
  final UserApi _userApi;
  late final StreamSubscription<User?> _sub;

  /// App-wide language (Phase 3) — `"en"` or `"tl"`. Pre-login screens
  /// (Login/Signup/Forgot Password) read/write this through a device-local
  /// cache (`SharedPreferences`) since there is no signed-in user yet to own
  /// a Firestore doc. Right after a successful login, the authenticated
  /// user's Firestore `language` (the existing Phase 2 field) is loaded and
  /// becomes the source of truth — it is also written back to the local
  /// cache so the pre-auth default matches next time. There is only ever one
  /// language system: the local cache is a fallback for the pre-auth state,
  /// never a second competing store.
  String _language = 'en';
  String get language => _language;

  Future<void> _loadStoredLanguage() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final stored = prefs.getString(_languagePrefsKey);
      if (stored == 'tl' || stored == 'en') {
        _language = dateDisplayLanguage = stored!;
        notifyListeners();
      }
    } catch (_) {
      // Best-effort — keep the "en" default.
    }
  }

  Future<void> _persistLanguageLocally(String code) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_languagePrefsKey, code);
    } catch (_) {
      // Best-effort only.
    }
  }

  /// Updates the language immediately in the UI, always persists it to the
  /// local cache, and — when signed in — also persists it to Firestore via
  /// the existing Phase 2 contract (`PATCH /api/users/me`).
  Future<void> setLanguage(String code) async {
    _language = dateDisplayLanguage = code;
    notifyListeners();
    unawaited(_persistLanguageLocally(code));
    if (isAuthenticated) {
      await _userApi.updateMe(language: code);
    }
  }

  AuthStatus _status = AuthStatus.unknown;
  AuthStatus get status => _status;

  User? _user;
  User? get user => _user;

  /// The signed-in account's uid (null when signed out).
  String? get uid => _user?.uid;

  UserProfile? _profile;
  UserProfile? get profile => _profile;

  ProfileStatus _profileStatus = ProfileStatus.none;
  ProfileStatus get profileStatus => _profileStatus;

  /// Only the most recent profile resolution is allowed to apply its result.
  int _resolveSeq = 0;

  /// Role the Login screen selected, set just before sign-in so the resolved
  /// profile can be validated against it. Null outside an explicit login.
  String? _expectedRole;

  /// Set when the last login was rejected for a role mismatch (or the role
  /// could not be verified) — the Login screen shows this.
  String? _roleError;
  String? get roleError => _roleError;

  /// Set when the profile could not be loaded and no login is waiting on it.
  String? _profileError;
  String? get profileError => _profileError;

  bool get isAuthenticated => _status == AuthStatus.authenticated;

  /// A login-time role check is in progress: the router holds the user on
  /// `/login` and the Sign In button keeps spinning until this clears.
  bool get pendingRoleCheck => _expectedRole != null;

  String? get role => _profile?.role;
  bool get isOwner => _profile?.isOwner ?? false;
  bool get isCaretaker => _profile?.isCaretaker ?? false;

  /// The Sow2Track team account (its account help desk is on the Web).
  bool get isAdmin => _profile?.isAdmin ?? false;
  bool get roleLoading => _profileStatus == ProfileStatus.loading;

  // ---- Login / register / reset ----

  /// Signs in and validates the account's actual role against [expectedRole].
  /// On a Firebase sign-in error this rethrows. On a role mismatch the profile
  /// resolution (async, via the auth-state stream) signs the user back out and
  /// sets [roleError]; the user never reaches Home.
  Future<void> signInWithRole({
    required String email,
    required String password,
    required String expectedRole,
  }) async {
    _expectedRole = expectedRole;
    _roleError = null;
    _keepLanguageOnLogin = true;
    notifyListeners();
    try {
      await _authService.signIn(email: email, password: password);
    } catch (error) {
      _expectedRole = null; // sign-in failed — nothing to validate
      _keepLanguageOnLogin = false;
      notifyListeners();
      rethrow;
    }
  }

  /// Signing in (or up) from the login screen: the EN/TL picked there stays
  /// and is saved to the account, instead of the account's old language
  /// replacing it. Opening the app while still signed in uses the account's.
  bool _keepLanguageOnLogin = false;

  /// Just signed up on this phone: the first-time screens (Verify email,
  /// then the Owner's "Your farm is ready") show before the app. Set before
  /// the sign-up call, so the app never flashes Home first.
  bool _welcomePending = false;
  bool get welcomePending => _welcomePending;

  /// The first-time screens are done.
  void finishWelcome() {
    if (!_welcomePending) return;
    _welcomePending = false;
    notifyListeners();
  }

  Future<void> register({
    required String email,
    required String password,
    required String displayName,
    String role = UserProfile.roleOwner,
    String? farmName,
    String? phone,
  }) async {
    _welcomePending = true;
    _keepLanguageOnLogin = true;
    try {
      await _authService.register(
        email: email,
        password: password,
        displayName: displayName,
        role: role,
        farmName: farmName,
        phone: phone,
      );
    } catch (_) {
      _welcomePending = false;
      _keepLanguageOnLogin = false;
      rethrow;
    }
    // AuthService writes the Firestore profile *after* sign-in, so the load
    // kicked off by the auth-state change 404'd. Re-resolve now that it exists.
    final uid = _user?.uid;
    if (uid != null) {
      final seq = ++_resolveSeq;
      _profileStatus = ProfileStatus.loading;
      _profileError = null;
      notifyListeners();
      await _resolveProfile(uid, seq);
    }
  }

  Future<void> sendPasswordResetEmail(String email) =>
      _authService.sendPasswordResetEmail(email);

  /// Runs just before signing out, while still signed in (the app uses it
  /// to stop push pop-ups on this phone).
  Future<void> Function()? beforeSignOut;

  Future<void> signOut() async {
    try {
      // Never let it hold up logging out (e.g. no connection).
      await beforeSignOut?.call().timeout(const Duration(seconds: 4));
    } catch (_) {}
    await _authService.signOut();
  }

  /// Updates the display name (Firebase Auth + Firestore, kept in sync by
  /// [AuthService]) and refreshes the cached profile so the UI (e.g. the
  /// drawer header) reflects it immediately.
  Future<void> updateDisplayName(String displayName) async {
    await _authService.updateDisplayName(displayName);
    if (_profile != null) {
      _profile = _profile!.copyWith(displayName: displayName);
      notifyListeners();
    }
  }

  Future<void> changePassword({
    required String currentPassword,
    required String newPassword,
  }) =>
      _authService.changePassword(
        currentPassword: currentPassword,
        newPassword: newPassword,
      );

  /// Reauthenticates and sends a verification link to [newEmail]. Does NOT
  /// change [user]'s email — Firebase only applies it once the link is
  /// clicked, so nothing here needs to touch the cached profile.
  Future<void> updateEmail({
    required String currentPassword,
    required String newEmail,
  }) =>
      _authService.updateEmail(
        currentPassword: currentPassword,
        newEmail: newEmail,
      );

  /// Settings → Delete account: the password again, then the server erases
  /// the account (and, for an Owner, every farm and its records) and its
  /// sign-in; this phone signs out after.
  Future<void> deleteAccount(String password) async {
    await _authService.confirmPasswordForDelete(password);
    await _userApi.deleteMe();
    try {
      await beforeSignOut?.call();
    } catch (_) {}
    await _authService.signOut().catchError((_) {});
  }

  /// Re-fetches both the Firebase Auth user (for `displayName`/`email`, which
  /// may have changed on another device/platform) and the Firestore-backed
  /// profile (for `role`). Called when the Settings screen opens — not on a
  /// timer or on every screen — so a cross-platform name change becomes
  /// visible without requiring a full sign-out/sign-in.
  Future<void> refreshProfile() async {
    if (_user == null) return;
    try {
      await _authService.reloadCurrentUser();
      _user = _authService.currentUser;
    } catch (_) {
      // Best-effort — keep whatever we already had.
    }
    try {
      _profile = await _userApi.fetchMe();
    } catch (_) {
      // Best-effort — keep the existing cached profile on failure.
    }
    notifyListeners();
  }

  void clearRoleError() {
    if (_roleError == null) return;
    _roleError = null;
    notifyListeners();
  }

  // ---- internals ----

  void _onAuthStateChanged(User? user) {
    final previousUid = _user?.uid;
    _user = user;

    if (user == null) {
      _resolveSeq++; // invalidate any in-flight resolution
      _status = AuthStatus.unauthenticated;
      _welcomePending = false;
      _keepLanguageOnLogin = false;
      _profile = null;
      _profileStatus = ProfileStatus.none;
      _profileError = null;
      _expectedRole = null;
      // NOTE: `_roleError` is intentionally kept so the Login screen can show a
      // mismatch message after the automatic sign-out.
      notifyListeners();
      return;
    }

    _status = AuthStatus.authenticated;

    // A different account signed in — drop any stale profile/role immediately.
    if (user.uid != previousUid) {
      _profile = null;
      _profileError = null;
    }

    final seq = ++_resolveSeq;
    _profileStatus = ProfileStatus.loading;
    notifyListeners();

    unawaited(_resolveProfile(user.uid, seq));
  }

  Future<void> _resolveProfile(String uid, int seq) async {
    UserProfile profile;
    try {
      profile = await _userApi.fetchMe();
    } catch (error) {
      if (seq != _resolveSeq || _user?.uid != uid) return;
      final message = describeError(error);
      if (_expectedRole != null) {
        // A login is waiting on this — don't strand it. Reject and let the user
        // retry rather than entering the app half-verified.
        _roleError = _say('roleCouldNotVerify', {'message': message});
        _expectedRole = null;
        notifyListeners();
        await _authService.signOut();
        return;
      }
      _profileStatus = ProfileStatus.error;
      _profileError = message;
      notifyListeners();
      return;
    }

    if (seq != _resolveSeq || _user?.uid != uid) return;

    if (!profile.hasKnownRole) {
      if (_expectedRole != null) {
        _roleError = _say('roleUnknown');
        _expectedRole = null;
        notifyListeners();
        await _authService.signOut();
        return;
      }
      _profile = profile;
      _profileStatus = ProfileStatus.error;
      _profileError = 'Your account role is missing.';
      notifyListeners();
      return;
    }

    final expected = _expectedRole;
    if (expected != null && profile.role != expected) {
      _roleError = _mismatchMessage(profile.role);
      _expectedRole = null;
      notifyListeners();
      await _authService.signOut(); // -> _onAuthStateChanged(null) resets state
      return;
    }

    _profile = profile;
    _profileStatus = ProfileStatus.ready;
    _profileError = null;
    _roleError = null;
    _expectedRole = null;
    notifyListeners();

    // Best-effort: verifyBeforeUpdateEmail doesn't change the Auth email
    // until the user clicks the link in their inbox, and this project has no
    // server-side webhook to catch that moment — resync Firestore's
    // denormalised copy here, on every successful load/login.
    final currentEmail = _authService.currentUser?.email;
    if (currentEmail != null) {
      unawaited(_userApi.updateMe(email: currentEmail).catchError((_) {}));
    }

    // Just signed in from the login screen: its EN/TL is saved to the
    // account. Otherwise the account's language is the source of truth —
    // load it and sync the local cache so the pre-auth default matches.
    unawaited(_syncLanguageFromProfile());
  }

  Future<void> _syncLanguageFromProfile() async {
    if (_keepLanguageOnLogin) {
      _keepLanguageOnLogin = false;
      try {
        await _userApi.updateMe(language: _language);
      } catch (_) {
        // Best-effort — it still shows; Settings → Language saves it later.
      }
      return;
    }
    try {
      final prefs = await _userApi.fetchPreferences();
      _language = dateDisplayLanguage = prefs.language;
      notifyListeners();
      unawaited(_persistLanguageLocally(prefs.language));
    } catch (_) {
      // Best-effort — keep whatever language is already showing.
    }
  }

  /// "This account is registered as an Owner account. Select "Owner" …",
  /// in the app's language.
  String _mismatchMessage(String actualRole) => _say(
        actualRole == UserProfile.roleOwner
            ? 'roleMismatchOwner'
            : actualRole == UserProfile.roleCaretaker
                ? 'roleMismatchCaretaker'
                : 'roleMismatchOther',
      );

  /// [key] in the app's language, falling back to English.
  String _say(String key, [Map<String, Object>? values]) {
    final template = kTranslations[_language]?[key] ?? kTranslations['en']?[key] ?? key;
    return values == null ? template : formatTranslation(template, values);
  }

  @override
  void dispose() {
    _sub.cancel();
    super.dispose();
  }
}
