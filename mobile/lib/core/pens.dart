import 'sow_order.dart';

/// A farm's pens — typed on each sow and boar ("Pen / cage"). Same pen =
/// same letters, ignoring capitals and spaces ("pen 2" = "Pen 2"). Same as
/// Web's `lib/pens.ts`.

/// How two pens are matched: no capitals, single spaces.
String penKey(String? pen) =>
    (pen ?? '').trim().toLowerCase().replaceAll(RegExp(r'\s+'), ' ');

/// The farm's pens, each once (its first spelling), A–Z with numbers counted.
List<String> farmPens(Iterable<String?> pens) {
  final byKey = <String, String>{};
  for (final p in pens) {
    final k = penKey(p);
    if (k.isNotEmpty) byKey.putIfAbsent(k, () => p!.trim());
  }
  return byKey.values.toList()..sort(compareTags);
}

/// The farm's own spelling of [typed], when it is one of its pens.
String? samePen(String typed, List<String> pens) {
  final k = penKey(typed);
  for (final p in pens) {
    if (penKey(p) == k) return p;
  }
  return null;
}

/// A typed pen saved in the farm's own spelling ("pen 2" → "Pen 2").
String penToSave(String typed, List<String> pens) =>
    samePen(typed, pens) ?? typed.trim();

/// Pens to suggest while typing ("pen2" finds "Pen 2").
List<String> suggestPens(String typed, List<String> pens) {
  String loose(String s) => penKey(s).replaceAll(RegExp(r'[^a-z0-9]'), '');
  final q = loose(typed);
  return q.isEmpty ? pens : [for (final p in pens) if (loose(p).contains(q)) p];
}

/// The pen filter: '' = all pens, [noPen] = sows with none, else that pen.
const noPen = '__none';
bool inPen(String? pen, String filter) => filter.isEmpty ||
    (filter == noPen ? penKey(pen).isEmpty : penKey(pen) == penKey(filter));

/// Items grouped by pen, pens sorted, "no pen" (name '') last.
List<({String pen, List<T> items})> groupByPen<T>(
  List<T> items,
  String? Function(T) penOf,
) {
  final groups = <String, ({String pen, List<T> items})>{};
  for (final item in items) {
    final raw = (penOf(item) ?? '').trim();
    final k = penKey(raw);
    groups.putIfAbsent(k, () => (pen: raw, items: <T>[])).items.add(item);
  }
  final keys = groups.keys.toList()
    ..sort((a, b) => a.isEmpty ? 1 : b.isEmpty ? -1 : compareTags(a, b));
  return [for (final k in keys) groups[k]!];
}

/// "Which pen is she in now?" when she's moved to farrow: a farrowing pen if
/// the farm has one, else '' (keep her pen).
String farrowingPenOf(List<String> pens) {
  for (final p in pens) {
    if (RegExp('farrow|paanakan|panganganak', caseSensitive: false).hasMatch(p)) return p;
  }
  return '';
}
