import '../models/breeding.dart';

/// How a boar performs, from every breeding attempt he was used in. Same as
/// Web (lib/boarStats.ts):
///  - took: she got pregnant (confirmed, farrowed — or pregnant then lost
///    later: the boar did his part; not when the loss shows she never was —
///    [neverPregnant]);
///  - decided: took + didn't take; attempts still waiting don't count yet;
///  - a rebreed with another boar counts each attempt for its own boar;
///  - avg born alive: his litters only (the attempt that took was his).
class BoarStats {
  const BoarStats({
    required this.attempts,
    required this.sows,
    required this.took,
    required this.lostLater,
    required this.decided,
    required this.tookPct,
    required this.avgBornAlive,
    required this.lastUsed,
    required this.waiting,
  });

  final int attempts;
  final int sows;
  final int took;

  /// Of those that took, how many were lost later.
  final int lostLater;
  final int decided;

  /// Whole percent of decided attempts that took, or null when none decided.
  final int? tookPct;

  /// Average born alive per litter (one decimal), or null with no litters.
  final double? avgBornAlive;
  final ({String date, String sowNumber})? lastUsed;

  /// Sows waiting for their check with him right now.
  final List<String> waiting;
}

typedef _Attempt = ({
  String date,
  String result,
  String? lostDate,
  String? lostReason,
  String? lostNote,
});

/// A "lost" pregnancy that was never one: a scan showed she wasn't pregnant,
/// or she didn't farrow (by her due date, or her farrowing record was
/// removed). That didn't take.
bool neverPregnant({String? lostReason, String? lostNote}) =>
    lostReason == 'negative-scan' ||
    lostReason == 'not-farrowed' ||
    (lostReason == 'other' &&
        (lostNote ?? '').startsWith('Farrowing record removed'));

/// This boar's attempts in one breeding (an old record with no attempts:
/// the breeding itself, with his id on it).
List<_Attempt> _boarAttemptsOf(Breeding b, String boarId) {
  if (b.breedingAttempts.isNotEmpty) {
    return [
      for (final a in b.breedingAttempts)
        if (a.boarId == boarId)
          (
            date: a.date,
            result: a.result,
            lostDate: a.lostDate,
            lostReason: a.lostReason,
            lostNote: a.lostNote,
          ),
    ];
  }
  if (b.boarId != boarId) return const [];
  return [
    (
      date: b.breedingDate,
      result: b.completed ? 'confirmed' : b.pregnancyStatus,
      lostDate: null,
      lostReason: null,
      lostNote: null,
    ),
  ];
}

bool _took(_Attempt a) =>
    a.result == 'confirmed' ||
    (a.lostDate != null &&
        !neverPregnant(lostReason: a.lostReason, lostNote: a.lostNote));

BoarStats boarStatsOf(List<Breeding> breedings, String boarId) {
  var attempts = 0;
  var took = 0;
  var lostLater = 0;
  var decided = 0;
  var litters = 0;
  var bornAlive = 0;
  ({String date, String sowNumber})? lastUsed;
  final sows = <String>{};
  final waiting = <String>[];
  for (final b in breedings) {
    final mine = _boarAttemptsOf(b, boarId);
    if (mine.isEmpty) continue;
    sows.add(b.sowId);
    for (final a in mine) {
      attempts += 1;
      if (a.result != 'pending') decided += 1;
      if (_took(a)) took += 1;
      if (a.lostDate != null && _took(a)) lostLater += 1;
      if (lastUsed == null || a.date.compareTo(lastUsed.date) > 0) {
        lastUsed = (date: a.date, sowNumber: b.sowNumber);
      }
    }
    if (!b.completed &&
        b.pregnancyStatus == 'pending' &&
        mine.any((a) => a.result == 'pending')) {
      waiting.add(b.sowNumber);
    }
    // His litter: the breeding farrowed, and its last attempt (the one that
    // took) was his.
    final hisLitter = b.breedingAttempts.isNotEmpty
        ? b.breedingAttempts.last.boarId == boarId
        : b.boarId == boarId;
    if (b.completed && b.bornAlive != null && hisLitter) {
      litters += 1;
      bornAlive += b.bornAlive!;
    }
  }
  return BoarStats(
    attempts: attempts,
    sows: sows.length,
    took: took,
    lostLater: lostLater,
    decided: decided,
    tookPct: decided > 0 ? (took * 100 / decided).round() : null,
    avgBornAlive: litters > 0 ? (bornAlive * 10 / litters).round() / 10 : null,
    lastUsed: lastUsed,
    waiting: waiting,
  );
}
