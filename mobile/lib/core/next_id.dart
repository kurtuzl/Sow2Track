/// Register Multiple: the next ear tag / ear notch number, and "Numbers in a
/// row" (001 to 100). Same as Web (lib/nextId.ts).
library;

/// Adds 1 to the number at the end, keeping its zeros: S-041 → S-042,
/// 45-7 → 45-8, 099 → 100. No number at the end (a name): ''.
String plusOne(String id) {
  final m = RegExp(r'^(.*?)(\d+)$').firstMatch(id.trim());
  if (m == null) return '';
  final digits = m.group(2)!;
  return '${m.group(1)}${(int.parse(digits) + 1).toString().padLeft(digits.length, '0')}';
}

/// The next number that's free — used ones skipped (and listed, so the form
/// can say why). [used] takes a lower-cased ID.
({String id, List<String> skipped}) nextFreeId(
  String id,
  bool Function(String lowerId) used,
) {
  final skipped = <String>[];
  var next = plusOne(id);
  while (next.isNotEmpty && used(next.toLowerCase()) && skipped.length < 200) {
    skipped.add(next);
    next = plusOne(next);
  }
  return (id: next, skipped: skipped);
}

/// At most this many in one "Numbers in a row".
const maxInARow = 200;

enum RowProblem { notNumbers, backwards, tooMany }

/// "From 001 To 100" → 001, 002 … 100 (zeros kept, as long as the longer of
/// the two). Not numbers, To before From or too many: an empty list and why.
({List<String> numbers, RowProblem? problem}) numbersInRow(
  String from,
  String to,
) {
  final a = from.trim();
  final b = to.trim();
  final digits = RegExp(r'^\d+$');
  if (!digits.hasMatch(a) || !digits.hasMatch(b)) {
    return (
      numbers: const [],
      problem: a.isNotEmpty && b.isNotEmpty ? RowProblem.notNumbers : null,
    );
  }
  final lo = int.parse(a);
  final hi = int.parse(b);
  if (hi < lo) return (numbers: const [], problem: RowProblem.backwards);
  if (hi - lo + 1 > maxInARow) {
    return (numbers: const [], problem: RowProblem.tooMany);
  }
  final width = a.length > b.length ? a.length : b.length;
  return (
    numbers: [for (var n = lo; n <= hi; n++) n.toString().padLeft(width, '0')],
    problem: null,
  );
}

/// The next [count] free numbers after [last] (for "+ Add 101 and 102").
List<String> nextFreeNumbers(
  String last,
  int count,
  bool Function(String lowerId) used,
) {
  final out = <String>[];
  var n = last;
  while (out.length < count && out.length < maxInARow) {
    n = plusOne(n);
    if (n.isEmpty) break;
    if (!used(n.toLowerCase())) out.add(n);
  }
  return out;
}
