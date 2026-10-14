import 'dart:math';

// Excludes visually-ambiguous characters (0/O, 1/I) so the code is easy to
// read back and retype correctly.
const _codeLetters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const _codeDigits = '23456789';

/// A fresh, random mixed-alphanumeric code for each permanent delete (a farm,
/// or a sow / boar / cycle with records) — the Owner must type it back exactly
/// to enable the Delete button. Guaranteed to contain at least one letter and
/// one digit. Same as Web's `generateConfirmationCode`.
String generateConfirmationCode({int length = 6}) {
  final rnd = Random();
  final chars = <String>[
    _codeLetters[rnd.nextInt(_codeLetters.length)],
    _codeDigits[rnd.nextInt(_codeDigits.length)],
  ];
  const all = _codeLetters + _codeDigits;
  while (chars.length < length) {
    chars.add(all[rnd.nextInt(all.length)]);
  }
  chars.shuffle(rnd);
  return chars.join();
}
