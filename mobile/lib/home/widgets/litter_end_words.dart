import 'package:flutter/widgets.dart';

import '../../core/vaccination_timeline.dart' show vaxAddDays;
import '../../i18n/t.dart';
import '../../models/breeding.dart';

/// "Weaned Oct 26, 2026", "All died …", "Gone early …" — the main line
/// (same as Web's `litterEndSummaryKey`).
String litterEndSummaryKey(String? reason) => switch (reason) {
  'died' => 'litterEndSummaryDied',
  'gone' => 'litterEndSummaryGone',
  'fostered' => 'litterEndSummaryFostered',
  _ => 'litterEndSummaryWeaned',
};

/// Taken from her: where the piglets went, in words (same as Web).
const litterTakenToKeys = {
  'bottle': 'litterTakenBottle',
  'sow': 'litterTakenSow',
  'farm': 'litterTakenFarm',
  'with-her': 'litterTakenWithHer',
};

/// Why, in words (same as Web): taken from her (older records, archiving),
/// all died, or gone early.
const litterEndWhyKeys = {
  'no-milk': 'litterWhyNoMilk',
  'sick': 'litterWhySick',
  'sow-died': 'litterWhySowDied',
  'crushing': 'litterWhyCrushing',
  'weak': 'litterDiedWhyWeak',
  'other': 'litterDiedWhyOther',
  'crushed': 'litterDiedWhyCrushed',
  'diarrhea': 'litterDiedWhyDiarrhea',
  'cold': 'litterDiedWhyCold',
  'sold': 'litterGoneSold',
  'to-sow': 'litterGoneToSow',
  'bottle': 'litterGoneBottle',
};

/// All died: why — one reason each; "Other" is typed (same as Web).
const litterDiedWhy = [
  ('crushed', 'litterDiedWhyCrushed'),
  ('diarrhea', 'litterDiedWhyDiarrhea'),
  ('sick', 'litterDiedWhySick'),
  ('weak', 'litterDiedWhyWeak'),
  ('cold', 'litterDiedWhyCold'),
  ('other', 'litterDiedWhyOther'),
];

/// Gone early: what happened — one each; "Other" is typed (e.g. given to
/// another sow). Older records may still say "to-sow" (shown, not offered).
/// Same as Web.
const litterGoneWhy = [
  ('sold', 'litterGoneSold'),
  ('bottle', 'litterGoneBottle'),
  ('other', 'litterDiedWhyOther'),
];

/// The typed "Other" reason / Gone early note.
const litterNoteMax = 120;

/// Her heat after her piglets are done (ended [endDate], after [nursedDays]
/// of nursing): nursed 21+ days → her first heat, 4–7 days after; less →
/// better to wait for her second heat, 25–28 days after. [short] writes a
/// date ("Nov 23"); the range reads "Nov 23–26" within a month. Same as
/// Web's `heatAfterLitter`.
({bool soon, String date}) heatAfterLitter(
  String endDate,
  int nursedDays,
  String Function(String iso) short,
) {
  final soon = nursedDays >= 21;
  final from = vaxAddDays(endDate, soon ? 4 : 25);
  final to = vaxAddDays(endDate, soon ? 7 : 28);
  final date = from.substring(0, 7) == to.substring(0, 7)
      ? '${short(from)}–${int.parse(to.substring(8))}'
      : '${short(from)}–${short(to)}';
  return (soon: soon, date: date);
}

/// The small line under it: "10 of 12 weaned", "Crushed", "Sold", the typed
/// "Other" in quotes, or (older records) where they went and why ("to Bella ·
/// No milk"). Empty when nothing more was said. Same as Web.
String litterEndDetails(BuildContext context, Breeding b) {
  final parts = <String>[];
  final note = b.litterEndNote ?? '';
  if (b.litterEndReason == 'weaned' && b.weanedCount != null) {
    parts.add(
      context.t('litterHistCount', {
        'n': b.weanedCount!,
        'total': b.bornAlive ?? 0,
      }),
    );
  }
  if (b.litterEndReason == 'died' || b.litterEndReason == 'gone') {
    // Older "gone" records kept only a typed note.
    if (note.isNotEmpty &&
        (b.litterEndWhy == 'other' || b.litterEndWhy == null)) {
      parts.add('"$note"');
    } else if (b.litterEndWhy == 'sick') {
      parts.add(context.t('litterDiedWhySick'));
    } else if (b.litterEndWhy != 'other' &&
        litterEndWhyKeys[b.litterEndWhy] != null) {
      parts.add(context.t(litterEndWhyKeys[b.litterEndWhy]!));
    }
  }
  if (b.litterEndReason == 'fostered') {
    if (b.litterTakenTo == 'sow' && (b.litterTakenSowTag ?? '').isNotEmpty) {
      parts.add(context.t('litterHistToSow', {'sow': b.litterTakenSowTag!}));
    } else if (litterTakenToKeys[b.litterTakenTo] != null) {
      parts.add(context.t(litterTakenToKeys[b.litterTakenTo]!));
    }
    if (litterEndWhyKeys[b.litterEndWhy] != null) {
      parts.add(context.t(litterEndWhyKeys[b.litterEndWhy]!));
    }
  }
  return parts.join(' · ');
}
