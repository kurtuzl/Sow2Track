import 'package:flutter/widgets.dart';

import '../i18n/t.dart';

/// How many farrowings are recorded in the app for her, in plain words
/// (under her name on the sow card). Only what's recorded — she may have
/// farrowed before she was registered — so never "first-time mother".
/// Same as Web's `lib/parity.ts`.
String parityLabel(BuildContext context, int farrowings) {
  if (farrowings <= 0) return context.t('parityNone');
  return farrowings == 1 ? context.t('parityOne') : context.t('parityMany', {'n': farrowings});
}
