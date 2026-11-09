// Guided pregnancy check — the same rules as the server
// (backend/src/utils/pregnancyCheck.js) and Web (lib/pregnancyCheck.ts).
//
// A sow that isn't pregnant usually comes back into heat about 21 days after
// breeding, so farmers check on Day 18–24 (boar near her, or pressing on her
// back) and again on Day 38–45. Ultrasound by a vet or technician is optional,
// from about Day 25. The app only suggests — the Owner decides.

/// One heat check / scan.
class PregnancyCheck {
  const PregnancyCheck({
    required this.id,
    required this.breedingId,
    required this.sowId,
    required this.attemptDate,
    required this.checkDate,
    required this.day,
    required this.method,
    required this.result,
    this.notes = '',
    this.checkedByUid,
    this.checkedByRole = 'Owner',
    this.checkedByName = '',
    this.createdAt,
  });

  final String id;
  final String breedingId;
  final String sowId;

  /// The breeding date of the attempt it belongs to (a rebreed starts fresh).
  final String attemptDate;
  final String checkDate;

  /// Days since breeding on the check date.
  final int day;

  /// 'boar' | 'back-pressure' | 'back-pressure+boar' | 'ultrasound'
  final String method;

  /// 'heat' | 'no-heat' | 'pregnant' | 'not-pregnant'
  final String result;
  final String notes;
  final String? checkedByUid;
  final String checkedByRole;
  final String checkedByName;
  final String? createdAt;

  bool get notPregnantSign => result == 'heat' || result == 'not-pregnant';

  factory PregnancyCheck.fromJson(Map<String, dynamic> json) => PregnancyCheck(
    id: json['id'] as String? ?? '',
    breedingId: json['breedingId'] as String? ?? '',
    sowId: json['sowId'] as String? ?? '',
    attemptDate: json['attemptDate'] as String? ?? '',
    checkDate: json['checkDate'] as String? ?? '',
    day: (json['day'] as num?)?.toInt() ?? 0,
    method: json['method'] as String? ?? 'boar',
    result: json['result'] as String? ?? 'no-heat',
    notes: json['notes'] as String? ?? '',
    checkedByUid: json['checkedByUid'] as String?,
    checkedByRole: json['checkedByRole'] as String? ?? 'Owner',
    checkedByName: json['checkedByName'] as String? ?? '',
    createdAt: json['createdAt'] as String?,
  );
}

const int firstWindowFrom = 18;
const int firstWindowTo = 24;
const int secondWindowFrom = 38;
const int secondWindowTo = 45;
const int ultrasoundFromDay = 25;

DateTime _utc(String date) => DateTime.parse('${date}T00:00:00Z');

/// Days since breeding (breeding day = 0).
int checkDayOf(String breedingDate, String date) =>
    _utc(date).difference(_utc(breedingDate)).inHours ~/ 24;

String addCheckDays(String date, int n) =>
    _utc(date).add(Duration(days: n)).toIso8601String().substring(0, 10);

typedef CheckWindow = ({String from, String to});

({CheckWindow first, CheckWindow second}) checkWindowsOf(String breedingDate) =>
    (
      first: (
        from: addCheckDays(breedingDate, firstWindowFrom),
        to: addCheckDays(breedingDate, firstWindowTo),
      ),
      second: (
        from: addCheckDays(breedingDate, secondWindowFrom),
        to: addCheckDays(breedingDate, secondWindowTo),
      ),
    );

/// This attempt's checks (a rebreed keeps the old ones in history only).
List<PregnancyCheck> attemptChecks(
  List<PregnancyCheck> checks,
  String breedingId,
  String breedingDate,
) => [
  for (final c in checks)
    if (c.breedingId == breedingId && c.attemptDate == breedingDate) c,
];

/// Where she is in the check, and the suggested decision
/// ('confirm' | 'unsuccessful' | null). Phases: heat-seen, scan-pregnant,
/// no-return, before-first, first-due, first-missed, waiting-second,
/// second-due, second-missed.
({
  int day,
  String phase,
  String? suggestion,
  ({CheckWindow first, CheckWindow second}) windows,
})
checkStatusOf(
  String breedingDate,
  List<({String checkDate, String result, String? createdAt})> checks,
  String today,
) {
  final day = checkDayOf(breedingDate, today);
  final list = [...checks]
    ..sort((a, b) {
      final byDate = a.checkDate.compareTo(b.checkDate);
      return byDate != 0
          ? byDate
          : (a.createdAt ?? '').compareTo(b.createdAt ?? '');
    });
  final decisive = list.where((c) => c.result != 'no-heat').toList();
  final last = decisive.isEmpty ? null : decisive.last;
  final noHeat = list.where((c) => c.result == 'no-heat');
  final hasFirst = noHeat.any(
    (c) => checkDayOf(breedingDate, c.checkDate) >= firstWindowFrom,
  );
  final hasSecond = noHeat.any(
    (c) => checkDayOf(breedingDate, c.checkDate) >= secondWindowFrom,
  );

  final String phase;
  if (last != null &&
      (last.result == 'heat' || last.result == 'not-pregnant')) {
    phase = 'heat-seen';
  } else if (last != null && last.result == 'pregnant') {
    phase = 'scan-pregnant';
  } else if (hasSecond) {
    phase = 'no-return';
  } else if (day < firstWindowFrom) {
    phase = 'before-first';
  } else if (day <= firstWindowTo) {
    phase = hasFirst ? 'waiting-second' : 'first-due';
  } else if (day < secondWindowFrom) {
    phase = hasFirst ? 'waiting-second' : 'first-missed';
  } else if (day <= secondWindowTo) {
    phase = 'second-due';
  } else {
    phase = 'second-missed';
  }
  final suggestion = phase == 'heat-seen'
      ? 'unsuccessful'
      : (phase == 'scan-pregnant' || phase == 'no-return')
      ? 'confirm'
      : null;
  return (
    day: day,
    phase: phase,
    suggestion: suggestion,
    windows: checkWindowsOf(breedingDate),
  );
}

/// [checkStatusOf] for saved checks.
({
  int day,
  String phase,
  String? suggestion,
  ({CheckWindow first, CheckWindow second}) windows,
})
statusOfChecks(
  String breedingDate,
  List<PregnancyCheck> checks,
  String today,
) => checkStatusOf(breedingDate, [
  for (final c in checks)
    (checkDate: c.checkDate, result: c.result, createdAt: c.createdAt),
], today);

/// Why this check can't be saved (a translation key), or null — the same
/// limits the server checks.
String? checkInputError({
  required String method,
  required String checkDate,
  required String breedingDate,
  required String today,
}) {
  if (checkDate.isEmpty || checkDate.compareTo(today) > 0) {
    return 'heatCheckDateInvalid';
  }
  final day = checkDayOf(breedingDate, checkDate);
  if (method == 'ultrasound' && day < ultrasoundFromDay) {
    return 'heatCheckUltrasoundFrom';
  }
  if (day < firstWindowFrom) return 'heatCheckTooEarly';
  return null;
}

/// Status line per phase: translation key and tone.
const Map<String, ({String key, String tone})> checkPhaseDisplay = {
  'before-first': (key: 'heatPhaseBeforeFirst', tone: 'neutral'),
  'first-due': (key: 'heatPhaseFirstDue', tone: 'due'),
  'first-missed': (key: 'heatPhaseFirstMissed', tone: 'missed'),
  'waiting-second': (key: 'heatPhaseWaitingSecond', tone: 'neutral'),
  'second-due': (key: 'heatPhaseSecondDue', tone: 'due'),
  'second-missed': (key: 'heatPhaseSecondMissed', tone: 'missed'),
  'no-return': (key: 'heatPhaseNoReturn', tone: 'good'),
  'scan-pregnant': (key: 'heatPhaseScanPregnant', tone: 'good'),
  'heat-seen': (key: 'heatPhaseHeatSeen', tone: 'bad'),
};

const Map<String, String> checkMethodKeys = {
  'boar': 'heatMethodBoar',
  'back-pressure': 'heatMethodBackPressure',
  'back-pressure+boar': 'heatMethodBoth',
  'ultrasound': 'heatMethodUltrasound',
};

/// Tap a choice: pressing and the boar can go together; a scan has its own
/// answers (Pregnant / Not pregnant), so it stays on its own. Same as Web.
List<String> toggleMethodChoice(List<String> now, String choice) {
  if (choice == 'ultrasound') return now.contains(choice) ? [] : [choice];
  final rest = now.where((m) => m != 'ultrasound').toList();
  return rest.contains(choice)
      ? rest.where((m) => m != choice).toList()
      : [...rest, choice];
}

/// The saved method for what's picked, or null when nothing is.
String? methodOfChoices(List<String> choices) => choices.isEmpty
    ? null
    : choices.length > 1
    ? 'back-pressure+boar'
    : choices.first;

/// Is the "Record heat check" button off? Before Day 18 it stays on so people
/// can see inside the form (the form can't save yet); the other reasons, and
/// a breeding date still in the future, keep it off. Same as Web.
bool recordButtonOff(CheckStatus status) {
  final block = recordBlockOf(status);
  return block != null &&
      (block.key != 'recordAvailableFrom' || status.day < 0);
}

const Map<String, String> checkResultKeys = {
  'heat': 'heatResultHeatShort',
  'no-heat': 'heatResultNoHeatShort',
  'pregnant': 'scanResultPregnant',
  'not-pregnant': 'scanResultNotPregnant',
};

// ── The card: one row per check, the Record button, the next reminder ──────

typedef CheckStatus = ({
  int day,
  String phase,
  String? suggestion,
  ({CheckWindow first, CheckWindow second}) windows,
});

/// One heat check row. [kind]: done | upcoming | due | missed | not-needed;
/// a done row carries its text key, day and whether it means not pregnant.
typedef CheckRow = ({
  int round,
  CheckWindow window,
  String kind,
  String? doneKey,
  int day,
  bool bad,
});

const Set<String> _decidedPhases = {'heat-seen', 'scan-pregnant', 'no-return'};

/// The 1st / 2nd heat check rows: the window and what happened in it.
List<CheckRow> checkRowsOf(CheckStatus status, List<PregnancyCheck> checks) {
  final decided = _decidedPhases.contains(status.phase);
  CheckRow row(int round) {
    final window = round == 1 ? status.windows.first : status.windows.second;
    final from = round == 1 ? firstWindowFrom : secondWindowFrom;
    final to = round == 1 ? firstWindowTo : secondWindowTo;
    final inRound =
        [
          for (final c in checks)
            if (round == 1
                ? c.day < secondWindowFrom
                : c.day >= secondWindowFrom)
              c,
        ]..sort((a, b) {
          final byDate = a.checkDate.compareTo(b.checkDate);
          return byDate != 0
              ? byDate
              : (a.createdAt ?? '').compareTo(b.createdAt ?? '');
        });
    if (inRound.isNotEmpty) {
      final last = inRound.last;
      final key = switch (last.result) {
        'heat' => 'heatRowHeat',
        'pregnant' => 'heatRowScanPregnant',
        'not-pregnant' => 'heatRowScanNot',
        _ => 'heatRowNoHeat',
      };
      return (
        round: round,
        window: window,
        kind: 'done',
        doneKey: key,
        day: last.day,
        bad: last.notPregnantSign,
      );
    }
    final kind = decided
        ? 'not-needed'
        : status.day < from
        ? 'upcoming'
        : status.day <= to
        ? 'due'
        : 'missed';
    return (
      round: round,
      window: window,
      kind: kind,
      doneKey: null,
      day: 0,
      bad: false,
    );
  }

  return [row(1), row(2)];
}

/// Whether "Record heat check" can be used now, or why not (a key + date).
({String key, String? date})? recordBlockOf(CheckStatus status) {
  if (status.day < firstWindowFrom) {
    return (key: 'recordAvailableFrom', date: status.windows.first.from);
  }
  if (status.phase == 'heat-seen') return (key: 'recordHeatSeen', date: null);
  // After the 2nd "No heat", late heat can still be recorded until Day 45.
  if (status.phase == 'no-return' && status.day <= secondWindowTo) return null;
  if (status.phase == 'no-return' || status.phase == 'scan-pregnant') {
    return (key: 'recordChecksDone', date: null);
  }
  return null;
}

/// The next heat check reminder's date (Day 18 / Day 38, and the window's
/// last day if still not checked), or null.
String? nextReminderDate(CheckStatus status, String today) {
  final w = status.windows;
  final candidates = switch (status.phase) {
    'before-first' => [w.first.from],
    'first-due' => [w.first.to],
    'waiting-second' || 'first-missed' => [w.second.from],
    'second-due' => [w.second.to],
    _ => const <String>[],
  };
  for (final d in candidates) {
    if (d.compareTo(today) > 0) return d;
  }
  return null;
}

/// A sow's open Heat Check task (one per sow) — who and when.
class OpenHeatTask {
  const OpenHeatTask({
    required this.taskId,
    required this.sowId,
    this.assignedTo,
    this.assigneeName,
    required this.dueDate,
    this.dueTime,
    this.round = 1,
  });

  final String taskId;
  final String sowId;
  final String? assignedTo;
  final String? assigneeName;
  final String dueDate;
  final String? dueTime;

  /// Which heat check it's for (1 / 2) — a sow can have one of each.
  final int round;

  factory OpenHeatTask.fromJson(Map<String, dynamic> json) => OpenHeatTask(
    taskId: json['taskId'] as String? ?? '',
    sowId: json['sowId'] as String? ?? '',
    assignedTo: json['assignedTo'] as String?,
    assigneeName: json['assigneeName'] as String?,
    dueDate: json['dueDate'] as String? ?? '',
    dueTime: json['dueTime'] as String?,
    round: json['round'] == 2 ? 2 : 1,
  );
}

/// The check window she's in or heading to: the 1st until a no-heat check
/// is in (or Day 24 passes), then the 2nd. Same as Web.
({int round, String from, String to}) nextCheckWindow(
  String breedingDate,
  List<PregnancyCheck> checks,
  String today,
) {
  final status = statusOfChecks(breedingDate, checks, today);
  final round = status.phase == 'before-first' || status.phase == 'first-due'
      ? 1
      : 2;
  final w = round == 1 ? status.windows.first : status.windows.second;
  return (round: round, from: w.from, to: w.to);
}

/// The card's reminder line (without the time): the next heat check reminder
/// — on her window's first day, then the last-day reminder. Same as Web.
({String key, String? date})? reminderLineOf(CheckStatus status, String today) {
  final w = status.windows;
  ({String key, String? date}) inWindow(CheckWindow win) => today == win.to
      ? (key: 'heatReminderLastDayToday', date: null)
      : today == win.from
      ? (key: 'heatReminderTodayAndLast', date: win.to)
      : (key: 'heatReminderLastDay', date: win.to);
  return switch (status.phase) {
    'before-first' => (key: 'heatReminderAt', date: w.first.from),
    'first-due' => inWindow(w.first),
    'waiting-second' ||
    'first-missed' => (key: 'heatReminderAt', date: w.second.from),
    'second-due' => inWindow(w.second),
    _ => null,
  };
}

/// The farm's Heat Check Time as a task time ("06:00"): heat check
/// reminders and new heat check tasks both use it. Same as Web.
String heatCheckTimeOf(int? hour) =>
    '${(hour ?? 6).toString().padLeft(2, '0')}:00';

/// "6:00 AM" for a reminder hour (0–23).
String reminderHourLabel(int hour) {
  final h = hour % 24;
  return '${h % 12 == 0 ? 12 : h % 12}:00 ${h < 12 ? 'AM' : 'PM'}';
}

// ── What the checks mean (the sheet's preview and the card's result box) ───

typedef CheckLike = ({String checkDate, String result, String? createdAt});

List<CheckLike> _sorted(List<CheckLike> checks) => [...checks]
  ..sort((a, b) {
    final byDate = a.checkDate.compareTo(b.checkDate);
    return byDate != 0 ? byDate : (a.createdAt ?? '').compareTo(b.createdAt ?? '');
  });

/// A heat (or old "not pregnant" scan) result, then a later no-heat one: the
/// checks disagree — check her again rather than trust either. Same as Web.
bool checksDisagree(List<CheckLike> checks) {
  final list = _sorted(checks);
  final firstBad = list.indexWhere((c) => c.result == 'heat' || c.result == 'not-pregnant');
  return firstBad >= 0 &&
      list.skip(firstBad + 1).any((c) => c.result == 'no-heat' || c.result == 'pregnant');
}

/// What her checks so far mean: tone ('good' / 'bad' / 'warn'), a text key,
/// and the 2nd check's window for "Next: …".
typedef CheckMeaning = ({String tone, String key, CheckWindow? next});

/// Null before any check. The app only suggests; the Owner decides.
CheckMeaning? meaningOf(String breedingDate, List<CheckLike> checks, String today) {
  if (checks.isEmpty) return null;
  if (checksDisagree(checks)) return (tone: 'warn', key: 'heatMeaningDisagree', next: null);
  final status = checkStatusOf(breedingDate, checks, today);
  return switch (status.phase) {
    'heat-seen' => (
      tone: 'bad',
      key: checks.any((c) => c.result == 'heat') ? 'heatMeaningHeat' : 'heatMeaningScanNot',
      next: null,
    ),
    'scan-pregnant' => (tone: 'good', key: 'heatMeaningScanPregnant', next: null),
    'no-return' => (tone: 'good', key: 'heatMeaningNoReturn', next: null),
    'waiting-second' || 'second-due' || 'second-missed' =>
      (tone: 'good', key: 'heatMeaningFirstNoHeat', next: status.windows.second),
    _ => null,
  };
}

/// [meaningOf] for saved checks.
CheckMeaning? meaningOfChecks(String breedingDate, List<PregnancyCheck> checks, String today) =>
    meaningOf(breedingDate, [
      for (final c in checks) (checkDate: c.checkDate, result: c.result, createdAt: c.createdAt),
    ], today);

/// 1st or 2nd heat check, by the day she's checked.
int checkRoundOf(String breedingDate, String checkDate) =>
    checkDayOf(breedingDate, checkDate) >= secondWindowFrom ? 2 : 1;

/// Heat was recorded for this attempt — "Not pregnant" may be chosen before Day 18.
bool heatRecorded(List<PregnancyCheck> checks) =>
    checks.any((c) => c.result == 'heat' || c.result == 'not-pregnant');

/// A check that already covers a new one — the same rules as the server:
/// one record per day, one "No heat" per heat check ("Heat seen" stays
/// open — heat can show a few days after "no heat"). Same as Web.
typedef DuplicateCheck = ({
  String reason,
  ({String checkDate, String result, String checkedByName}) existing,
  int? round,
});

DuplicateCheck? duplicateCheckOf({
  required String checkDate,
  required String result,
  required List<PregnancyCheck> checks,
  required String breedingDate,
}) {
  for (final c in checks) {
    // "Heat seen" after a "No heat" the same day is fine — heat always wins
    // (it can start in the afternoon).
    if (c.checkDate == checkDate && !(result == 'heat' && c.result == 'no-heat')) {
      return (
        reason: 'heatCheckSameDay',
        existing: (checkDate: c.checkDate, result: c.result, checkedByName: c.checkedByName),
        round: null,
      );
    }
  }
  if (result == 'no-heat') {
    final round = checkRoundOf(breedingDate, checkDate);
    for (final c in checks) {
      if (c.result == 'no-heat' && checkRoundOf(breedingDate, c.checkDate) == round) {
        return (
          reason: 'heatCheckNoHeatDone',
          existing: (checkDate: c.checkDate, result: c.result, checkedByName: c.checkedByName),
          round: round,
        );
      }
    }
  }
  return null;
}

/// "Saw heat?": this heat check (by today) already has "No heat", so only
/// heat can still be recorded — until the Owner decides, and after the 2nd
/// "No heat" until Day 45 (some sows come back into heat late). Same as Web.
({PregnancyCheck check, int round, bool late})? sawHeatOf(
  String breedingDate,
  List<PregnancyCheck> checks,
  String today,
) {
  final status = statusOfChecks(breedingDate, checks, today);
  if (status.day < firstWindowFrom) return null;
  final late = status.phase == 'no-return' && status.day <= secondWindowTo;
  if (status.suggestion != null && !late) return null;
  final round = status.day >= secondWindowFrom ? 2 : 1;
  for (final c in checks) {
    if (c.result == 'no-heat' && checkRoundOf(breedingDate, c.checkDate) == round) {
      return (check: c, round: round, late: late);
    }
  }
  return null;
}

/// How many of her 2 heat checks have something recorded (not how many
/// records — two records in one check is still 1).
int checksDoneOf(String breedingDate, List<PregnancyCheck> checks) =>
    {for (final c in checks) checkRoundOf(breedingDate, c.checkDate)}.length;

/// How long the person who saved a check can take it back (the server
/// checks too). Same as Web.
const Duration undoWindow = Duration(minutes: 5);

/// Time left to undo a check saved at [createdAt] (zero = too late).
Duration undoLeft(String? createdAt, [DateTime? now]) {
  final saved = createdAt == null ? null : DateTime.tryParse(createdAt);
  if (saved == null) return Duration.zero;
  final left = undoWindow - (now ?? DateTime.now()).difference(saved);
  return left.isNegative ? Duration.zero : left;
}

/// "4:59"
String undoClock(Duration d) =>
    '${d.inMinutes}:${(d.inSeconds % 60).toString().padLeft(2, '0')}';
