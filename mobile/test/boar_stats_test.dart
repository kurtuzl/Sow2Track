// How a boar performs — the same rules as Web (lib/boarStats.test.ts).

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/boar_stats.dart';
import 'package:mobile/models/breeding.dart';

Breeding _b(Map<String, dynamic> over) => Breeding.fromJson({
  'id': 'x',
  'sowId': 's',
  'sowNumber': 'S',
  'breed': '',
  'breedingDate': '2026-01-01',
  'gestationDays': 114,
  'expectedFarrowingDate': '2026-04-25',
  'boarId': 'lw7',
  'notes': '',
  'pregnancyStatus': 'pending',
  'breedingAttempts': const [],
  'completed': false,
  'ownerId': 'o',
  ...over,
});

Map<String, dynamic> _attempt(
  String date,
  String result, {
  String boar = 'lw7',
  String? lostDate,
  String? lostReason,
  String? lostNote,
}) => {
  'date': date,
  'boarId': boar,
  'result': result,
  'lostDate': ?lostDate,
  'lostReason': ?lostReason,
  'lostNote': ?lostNote,
};

void main() {
  test('took = got pregnant (confirmed, farrowed or lost later); waiting ones are not decided yet', () {
    final stats = boarStatsOf([
      _b({
        'id': '1',
        'sowId': 'a',
        'sowNumber': 'Bella',
        'completed': true,
        'bornAlive': 11,
        'breedingAttempts': [_attempt('2026-01-01', 'confirmed')],
      }),
      _b({
        'id': '2',
        'sowId': 'b',
        'sowNumber': '105',
        'pregnancyStatus': 'unsuccessful',
        'breedingAttempts': [_attempt('2026-09-20', 'unsuccessful')],
      }),
      _b({
        'id': '3',
        'sowId': 'c',
        'sowNumber': 'Maya',
        'pregnancyStatus': 'unsuccessful',
        'breedingAttempts': [
          _attempt(
            '2026-06-30',
            'unsuccessful',
            lostDate: '2026-10-27',
            lostReason: 'returned-to-heat',
          ),
        ],
      }),
      _b({
        'id': '4',
        'sowId': 'd',
        'sowNumber': 'Belen',
        'breedingDate': '2026-10-27',
        'breedingAttempts': [_attempt('2026-10-27', 'pending')],
      }),
    ], 'lw7');
    expect(stats.attempts, 4);
    expect(stats.sows, 4);
    expect(stats.took, 2);
    expect(stats.lostLater, 1);
    expect(stats.decided, 3);
    expect(stats.tookPct, 67);
    expect(stats.avgBornAlive, 11);
    expect(stats.waiting, ['Belen']);
    expect(stats.lastUsed, (date: '2026-10-27', sowNumber: 'Belen'));
  });

  test("rebred with another boar: each attempt counts for its own boar; the litter is the last boar's", () {
    final rebred = _b({
      'completed': true,
      'bornAlive': 12,
      'breedingAttempts': [
        _attempt('2026-01-01', 'unsuccessful'),
        _attempt('2026-01-25', 'confirmed', boar: 'other'),
      ],
    });
    final mine = boarStatsOf([rebred], 'lw7');
    expect(
      (mine.attempts, mine.took, mine.decided, mine.avgBornAlive),
      (1, 0, 1, null),
    );
    final theirs = boarStatsOf([rebred], 'other');
    expect((theirs.attempts, theirs.took, theirs.avgBornAlive), (1, 1, 12.0));
  });

  test("a loss that shows she never was pregnant (negative scan, didn't farrow, farrowing removed) did not take", () {
    Breeding lost(String id, String reason, [String? note]) => _b({
      'id': id,
      'sowId': id,
      'pregnancyStatus': 'unsuccessful',
      'breedingAttempts': [
        _attempt(
          '2026-08-01',
          'unsuccessful',
          lostDate: '2026-10-01',
          lostReason: reason,
          lostNote: note,
        ),
      ],
    });
    final stats = boarStatsOf([
      lost('a', 'negative-scan'),
      lost('b', 'not-farrowed'),
      lost('c', 'other', "Farrowing record removed — she didn't farrow"),
      lost('d', 'returned-to-heat'),
      lost('e', 'sow-archived'),
    ], 'lw7');
    expect(
      (stats.decided, stats.took, stats.lostLater, stats.tookPct),
      (5, 2, 2, 40),
    );
  });

  test('never used: nothing to say', () {
    final stats = boarStatsOf(const [], 'lw7');
    expect(
      (stats.attempts, stats.tookPct, stats.avgBornAlive, stats.lastUsed),
      (0, null, null, null),
    );
    expect(stats.waiting, isEmpty);
  });
}
