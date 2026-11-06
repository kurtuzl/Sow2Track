import '../models/sow.dart';

final _chunks = RegExp(r'\d+|\D+');

/// Sow lists in pickers: by tag, A–Z, numbers counted (2 before 10, 105
/// before 106), capitals ignored ("lisa" with the L's). Same as Web.
int compareSowTags(Sow a, Sow b) => compareTags(a.tagId, b.tagId);

int compareTags(String a, String b) {
  final x = _chunks.allMatches(a.toLowerCase()).map((m) => m[0]!).toList();
  final y = _chunks.allMatches(b.toLowerCase()).map((m) => m[0]!).toList();
  for (var i = 0; i < x.length && i < y.length; i++) {
    final nx = int.tryParse(x[i]);
    final ny = int.tryParse(y[i]);
    final c = nx != null && ny != null ? nx.compareTo(ny) : x[i].compareTo(y[i]);
    if (c != 0) return c;
  }
  return x.length.compareTo(y.length);
}
