import 'package:flutter/widgets.dart';
import 'package:provider/provider.dart';

import '../state/auth_controller.dart';
import 'translations.dart';

/// `context.t('someKey')` — translates a key for the current language
/// (`AuthController.language`, shared by every screen, pre- and post-auth).
/// Falls back to English, then to the raw key, so a missing translation
/// degrades to visible text instead of crashing.
extension Translate on BuildContext {
  String t(String key, [Map<String, Object>? values]) {
    final language = watch<AuthController>().language;
    final template =
        kTranslations[language]?[key] ?? kTranslations['en']?[key] ?? key;
    return values == null ? template : formatTranslation(template, values);
  }

  /// Same as [t], but reads the language without subscribing to rebuilds —
  /// use inside callbacks (e.g. inside a `showDialog`/`onPressed`) where
  /// `context.watch` would throw or where a rebuild isn't wanted.
  String tRead(String key, [Map<String, Object>? values]) {
    final language = read<AuthController>().language;
    final template =
        kTranslations[language]?[key] ?? kTranslations['en']?[key] ?? key;
    return values == null ? template : formatTranslation(template, values);
  }
}
