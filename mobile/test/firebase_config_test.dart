import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/firebase_options.dart';

/// Guards the fix for the "Firebase is not configured" screen: `main.dart` shows
/// that screen only when `DefaultFirebaseOptions.currentPlatform` throws.
void main() {
  test('DefaultFirebaseOptions resolves for the current platform', () {
    // In `flutter test` defaultTargetPlatform is android.
    final options = DefaultFirebaseOptions.currentPlatform;
    expect(options.projectId, 'sow2track-63579');
    expect(options.messagingSenderId, '56645180939');
    expect(options.apiKey, isNotEmpty);
    expect(options.appId, isNotEmpty);
  });

  test('Android, iOS and Web options target the existing Sow2Track project', () {
    for (final options in [
      DefaultFirebaseOptions.android,
      DefaultFirebaseOptions.ios,
      DefaultFirebaseOptions.web,
    ]) {
      expect(options.projectId, 'sow2track-63579');
      expect(options.storageBucket, 'sow2track-63579.firebasestorage.app');
      expect(options.appId, startsWith('1:56645180939:'));
    }
  });

  test('Web options reuse the existing "Sow2Track Web" Firebase app', () {
    const web = DefaultFirebaseOptions.web;
    expect(web.appId, '1:56645180939:web:55e0b012d9fcb94df7f10e');
    expect(web.authDomain, 'sow2track-63579.firebaseapp.com');
    expect(web.apiKey, isNotEmpty);
  });

  test('defaultTargetPlatform is a mobile platform under test', () {
    expect(
      defaultTargetPlatform,
      anyOf(TargetPlatform.android, TargetPlatform.iOS),
    );
  });
}
