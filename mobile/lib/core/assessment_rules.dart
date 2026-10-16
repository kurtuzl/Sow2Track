import '../models/breeding.dart';
import '../models/health_assessment.dart';
import 'vaccination_timeline.dart';

/// Health Assessment v2 — the stage-aware checklist and its rules. The server
/// (backend/src/utils/assessmentRules.js) is the source of truth and also
/// applies "not improving" (her previous check); this copy drives the live
/// preview in the form. Same as Web's `lib/assessmentRules.ts` — keep the
/// three in step.
///
/// Scope: flags observable warning signs and suggests monitoring or a vet —
/// never a diagnosis or a treatment.

/// One question of the checklist. [multi]: tick all that apply (with None).
class ChecklistQuestion {
  const ChecklistQuestion(this.key, this.labelKey, this.multi, this.options);

  final String key;
  final String labelKey;
  final bool multi;
  final List<({String value, String labelKey})> options;
}

class ChecklistSection {
  const ChecklistSection(this.titleKey, this.questions);

  final String titleKey;
  final List<ChecklistQuestion> questions;
}

// Signs of a pregnancy in trouble, as a farmer sees them.
const _pregnancy = ChecklistQuestion(
  'pregnancySigns',
  'qPregnancySigns',
  true,
  [
    (value: 'pus-discharge', labelKey: 'optPusDischarge'),
    (value: 'bleeding', labelKey: 'optVulvaBleeding'),
    (value: 'early-farrowing', labelKey: 'optEarlyFarrowing'),
  ],
);

// Waiting for her check: only pus-like discharge (clear mucus after breeding
// can be normal) — kept in pregnancySigns, same as the server.
const _afterBreeding = ChecklistQuestion(
  'pregnancySigns',
  'qVulvaDischarge',
  true,
  [(value: 'pus-discharge', labelKey: 'optPusDischarge')],
);

/// The earlier pregnancy options — only on assessments saved with them.
const Map<String, String> earlierPregnancyOptionKeys = {
  'discharge': 'optDischarge',
  'bloody-discharge': 'optBloodyDischarge',
  'straining': 'optStraining',
  'abortion-signs': 'optAbortionSigns',
};
const _udder = ChecklistQuestion('udderSigns', 'qUdderSigns', true, [
  (value: 'hard-hot-red', labelKey: 'optUdderHardHotRed'),
  (value: 'refuses-nursing', labelKey: 'optRefusesNursing'),
  (value: 'piglets-hungry', labelKey: 'optPigletsHungry'),
  (value: 'bad-discharge', labelKey: 'optBadDischarge'),
]);

/// The checklist, in sections — only what the RRL supports and a caretaker
/// can see on the daily feeding round, without tools (water, manure,
/// breathing and temperature were dropped): eating & energy, walking & body,
/// the stage-only section (pregnancy signs for a confirmed pregnancy, udder &
/// nursing after farrowing; nothing when Open or waiting for her check), behavior.
/// Notes and photos follow. Same as Web.
List<ChecklistSection> checklistSectionsFor(String stage) => [
  const ChecklistSection('secEatingEnergy', [
    ChecklistQuestion('appetite', 'qAppetiteV2', false, [
      (value: 'normal', labelKey: 'optNormalV2'),
      (value: 'reduced', labelKey: 'optEatingLess'),
      (value: 'no-appetite', labelKey: 'optNotEating'),
    ]),
    ChecklistQuestion('activityLevel', 'qActivityV2', false, [
      (value: 'normal', labelKey: 'optNormalV2'),
      (value: 'less-active', labelKey: 'optLessActiveV2'),
      (value: 'very-inactive', labelKey: 'optWeakWontGetUp'),
    ]),
  ]),
  const ChecklistSection('secWalkingBody', [
    ChecklistQuestion('movement', 'qLegsWalking', false, [
      (value: 'normal', labelKey: 'optNormalV2'),
      (value: 'difficulty-walking', labelKey: 'optLimping'),
      (value: 'cannot-stand', labelKey: 'optCannotStand'),
    ]),
    ChecklistQuestion('bodyCondition', 'qBodyCondition', false, [
      (value: 'thin', labelKey: 'optThin'),
      (value: 'good', labelKey: 'optGoodBody'),
      (value: 'fat', labelKey: 'optFat'),
    ]),
    ChecklistQuestion('bodySigns', 'qBodySigns', true, [
      (value: 'swelling', labelKey: 'optSwellingLump'),
      (value: 'wound', labelKey: 'optWound'),
      (value: 'sores', labelKey: 'optSores'),
      (value: 'vulva-injury', labelKey: 'optVulvaInjury'),
      (value: 'skin-redness', labelKey: 'optSkinRedness'),
    ]),
  ]),
  if (stage == 'gestation')
    const ChecklistSection('secPregnancy', [_pregnancy]),
  if (stage == 'bred')
    const ChecklistSection('secAfterBreeding', [_afterBreeding]),
  if (stage == 'lactating') const ChecklistSection('secUdder', [_udder]),
  const ChecklistSection('secBehavior', [
    ChecklistQuestion('behavior', 'qBehaviorV2', false, [
      (value: 'normal', labelKey: 'optNormalV2'),
      (value: 'restless', labelKey: 'optRestless'),
      (value: 'isolating', labelKey: 'optIsolating'),
      (value: 'aggressive', labelKey: 'optAggressive'),
    ]),
  ]),
];

/// The checklist as filled in. Single answers: '' = not answered yet. Lists:
/// null = not answered yet, [] = None.
class ChecklistForm {
  ChecklistForm({
    Map<String, String>? singles,
    Map<String, List<String>?>? lists,
  }) : singles = singles ?? {},
       lists = lists ?? {};

  final Map<String, String> singles;
  final Map<String, List<String>?> lists;

  String single(String key) => singles[key] ?? '';
  List<String>? list(String key) => lists[key];

  /// A v2 assessment as an editable form (Condition History).
  factory ChecklistForm.fromAssessment(HealthAssessment a) => ChecklistForm(
    singles: {
      'appetite': a.appetite,
      'activityLevel': a.activityLevel,
      'movement': a.movement,
      'bodyCondition': a.bodyCondition ?? '',
      'behavior': a.behavior,
    },
    lists: {
      'bodySigns': [...a.bodySigns],
      // Only the current options (an earlier one can't be sent again).
      'pregnancySigns': [
        for (final v in a.pregnancySigns)
          if (_pregnancy.options.any((o) => o.value == v)) v,
      ],
      'udderSigns': [...a.udderSigns],
    },
  );
}

/// Every question of her stage answered (lists: None counts).
bool isChecklistComplete(ChecklistForm form, String stage) =>
    checklistSectionsFor(stage)
        .expand((s) => s.questions)
        .every(
          (q) => q.multi
              ? form.list(q.key) != null
              : form.single(q.key).isNotEmpty,
        );

/// The answers to send (formVersion 2) — lists outside her stage are empty.
Map<String, dynamic> checklistBody(ChecklistForm form, String stage) {
  List<String> list(String key, bool applies) =>
      applies ? [...?form.list(key)] : const [];
  return {
    'appetite': form.single('appetite'),
    'activityLevel': form.single('activityLevel'),
    'movement': form.single('movement'),
    'bodyCondition': form.single('bodyCondition'),
    'bodySigns': list('bodySigns', true),
    'pregnancySigns': list(
      'pregnancySigns',
      stage == 'gestation' || stage == 'bred',
    ),
    'udderSigns': list('udderSigns', stage == 'lactating'),
    'behavior': form.single('behavior'),
  };
}

// ── Rules (mirror of the server) ─────────────────────────────────────────

const int _nearFarrowingDay = 110;
const int _earlyPostpartumLastDay = 1;

const Set<String> _red = {
  'appetite.none',
  'activity.weak',
  'movement.cannotStand',
  'pregnancy.bleeding',
  'pregnancy.earlyFarrowing',
  'udder.hardHotRed',
  'udder.badDischarge',
};

const Map<String, Map<String, String>> _singleCodes = {
  'appetite': {'reduced': 'appetite.reduced', 'no-appetite': 'appetite.none'},
  'activityLevel': {
    'less-active': 'activity.less',
    'very-inactive': 'activity.weak',
  },
  'movement': {
    'difficulty-walking': 'movement.limping',
    'cannot-stand': 'movement.cannotStand',
  },
  'bodyCondition': {'thin': 'body.thin', 'fat': 'body.fat'},
  'behavior': {
    'restless': 'behavior.restless',
    'isolating': 'behavior.isolating',
    'aggressive': 'behavior.aggressive',
  },
};
const Map<String, Map<String, String>> _listCodes = {
  'bodySigns': {
    'swelling': 'signs.swelling',
    'wound': 'signs.wound',
    'sores': 'signs.sores',
    'vulva-injury': 'signs.vulvaInjury',
    'skin-redness': 'signs.skinRedness',
  },
  'pregnancySigns': {
    'pus-discharge': 'pregnancy.pusDischarge',
    'bleeding': 'pregnancy.bleeding',
    'early-farrowing': 'pregnancy.earlyFarrowing',
  },
  'udderSigns': {
    'hard-hot-red': 'udder.hardHotRed',
    'refuses-nursing': 'udder.refusesNursing',
    'piglets-hungry': 'udder.pigletsHungry',
    'bad-discharge': 'udder.badDischarge',
  },
};

/// Close to farrowing / just farrowed — when eating less and restlessness can
/// be normal.
({bool nearFarrowing, bool earlyPostpartum}) stageContext(
  String stage,
  int gestationDay,
  int? daysAfterFarrowing,
) => (
  nearFarrowing: stage == 'gestation' && gestationDay >= _nearFarrowingDay,
  earlyPostpartum:
      stage == 'lactating' &&
      daysAfterFarrowing != null &&
      daysAfterFarrowing <= _earlyPostpartumLastDay,
);

/// The live preview: the result the server will give (before "not improving").
({String riskLevel, List<String> codes, List<String> softCodes})
previewChecklistRisk(
  ChecklistForm form, {
  required String stage,
  int gestationDay = 0,
  int? daysAfterFarrowing,
}) {
  final codes = <String>[];
  void push(String? c) {
    if (c != null && !codes.contains(c)) codes.add(c);
  }

  push(_singleCodes['appetite']![form.single('appetite')]);
  push(_singleCodes['activityLevel']![form.single('activityLevel')]);
  push(_singleCodes['movement']![form.single('movement')]);
  push(_singleCodes['bodyCondition']![form.single('bodyCondition')]);
  for (final v in form.list('bodySigns') ?? const <String>[]) {
    push(_listCodes['bodySigns']![v]);
  }
  if (stage == 'gestation' || stage == 'bred') {
    for (final v in form.list('pregnancySigns') ?? const <String>[]) {
      push(_listCodes['pregnancySigns']![v]);
    }
  }
  if (stage == 'lactating') {
    for (final v in form.list('udderSigns') ?? const <String>[]) {
      push(_listCodes['udderSigns']![v]);
    }
  }
  push(_singleCodes['behavior']![form.single('behavior')]);
  final ctx = stageContext(stage, gestationDay, daysAfterFarrowing);
  final soft = <String>[
    if (ctx.nearFarrowing)
      // From about day 110, straining or piglets coming is likely farrowing.
      for (final c in const [
        'appetite.reduced',
        'behavior.restless',
        'pregnancy.earlyFarrowing',
      ])
        if (codes.contains(c)) c,
    if (ctx.earlyPostpartum &&
        codes.contains('appetite.reduced') &&
        !ctx.nearFarrowing)
      'appetite.reduced',
  ];
  final counted = codes.where((c) => !soft.contains(c));
  bool isRed(String c) =>
      _red.contains(c) &&
      !(c == 'appetite.none' && (ctx.nearFarrowing || ctx.earlyPostpartum));
  final red = counted.where(isRed).length;
  final watch = counted.length - red;
  final level = red > 0 || watch >= 3
      ? HealthAssessment.riskHigh
      : watch > 0
      ? HealthAssessment.riskMedium
      : HealthAssessment.riskLow;
  return (riskLevel: level, codes: codes, softCodes: soft);
}

// ── Showing a result ─────────────────────────────────────────────────────

const Map<String, String> signLabelKeys = {
  'appetite.reduced': 'signAppetiteReduced',
  'appetite.none': 'signAppetiteNone',
  'water.less': 'signWaterLess',
  'activity.less': 'signActivityLess',
  'activity.weak': 'signActivityWeak',
  'movement.limping': 'signMovementLimping',
  'movement.cannotStand': 'signMovementCannotStand',
  'breathing.coughing': 'signBreathingCoughing',
  'breathing.heavy': 'signBreathingHeavy',
  'body.thin': 'signBodyThin',
  'body.fat': 'signBodyFat',
  'signs.swelling': 'signSwelling',
  'signs.wound': 'signWound',
  'signs.skinRedness': 'signSkinRedness',
  'signs.sores': 'signSores',
  'signs.vulvaInjury': 'signVulvaInjury',
  'pregnancy.pusDischarge': 'signPusDischarge',
  'pregnancy.bleeding': 'signVulvaBleeding',
  'pregnancy.earlyFarrowing': 'signEarlyFarrowing',
  'pregnancy.discharge': 'signPregnancyDischarge',
  'pregnancy.bloodyDischarge': 'signPregnancyBloodyDischarge',
  'pregnancy.straining': 'signPregnancyStraining',
  'pregnancy.abortion': 'signPregnancyAbortion',
  'udder.hardHotRed': 'signUdderHardHotRed',
  'udder.refusesNursing': 'signUdderRefusesNursing',
  'udder.pigletsHungry': 'signUdderPigletsHungry',
  'udder.badDischarge': 'signUdderBadDischarge',
  'manure.hard': 'signManureHard',
  'manure.watery': 'signManureWatery',
  'manure.bloody': 'signManureBloody',
  'behavior.restless': 'signBehaviorRestless',
  'behavior.isolating': 'signBehaviorIsolating',
  'behavior.aggressive': 'signBehaviorAggressive',
  'behavior.unusual': 'signBehaviorUnusual',
  'temp.raised': 'signTempRaised',
  'temp.fever': 'signTempFever',
  'other.discharge': 'signOtherDischarge',
  'other.concern': 'signOtherConcern',
};

const Map<String, String> tipLabelKeys = {
  'tip.notImproving': 'tipNotImproving',
  'tip.nearFarrowing': 'tipNearFarrowing',
  'tip.earlyPostpartum': 'tipEarlyPostpartum',
  'tip.pregnancyProblem': 'tipPregnancyProblem',
  'tip.discharge': 'tipDischarge',
  'tip.udder': 'tipUdder',
  'tip.cannotStand': 'tipCannotStand',
  'tip.breathing': 'tipBreathing',
  'tip.temperature': 'tipTemperature',
  'tip.feedWater': 'tipFeedWater',
  'tip.footing': 'tipFooting',
  'tip.wounds': 'tipWounds',
  'tip.skin': 'tipSkin',
  'tip.bodyThin': 'tipBodyThin',
  'tip.bodyFat': 'tipBodyFat',
  'tip.manureHard': 'tipManureHard',
  'tip.manureWatery': 'tipManureWatery',
  'tip.bullying': 'tipBullying',
};

/// The main line of the Suggested next step: for her result, written for
/// who's reading it ([isOwner]: the farm owner, else a caretaker).
String suggestionKey(String riskLevel, {required bool isOwner}) =>
    switch (riskLevel) {
      HealthAssessment.riskHigh =>
        isOwner ? 'suggestHighOwner' : 'suggestHighCaretaker',
      HealthAssessment.riskMedium =>
        isOwner ? 'suggestMediumOwner' : 'suggestMediumCaretaker',
      _ => 'suggestLow',
    };

/// Her stage's name.
const Map<String, String> stageLabelKeys = {
  'gestation': 'stageGestation',
  'lactating': 'stageLactating',
  'open': 'stageOpen',
  'bred': 'stageBred',
};

/// Her stage now and the cycle a new assessment belongs to — the same rule
/// as the server (utils/assessmentStage.resolveAssessmentStage): her ongoing
/// breeding (In Gestation / Bred), her latest farrowing (After Farrowing), or
/// her most recent breeding when Open (null for a never-bred sow).
({String stage, Breeding? breeding}) assessmentStageOf(
  List<Breeding> sowBreedings,
  String today,
) {
  final life = sowLifecycleOf(sowBreedings, today);
  if (life.status == SowLifecycle.gestation) {
    return (stage: 'gestation', breeding: life.breeding);
  }
  if (life.status == SowLifecycle.lactating) {
    return (stage: 'lactating', breeding: life.breeding);
  }
  final active = life.breeding;
  // A check that said "not pregnant" (Needs Rebreeding) makes her Open.
  if (active != null &&
      !active.completed &&
      active.pregnancyStatus != Breeding.statusUnsuccessful) {
    return (stage: 'bred', breeding: active);
  }
  final sorted = [...sowBreedings]
    ..sort((a, b) => b.breedingDate.compareTo(a.breedingDate));
  return (stage: 'open', breeding: sorted.isEmpty ? null : sorted.first);
}

/// The part of her cycle an assessment was made in — the sections of a
/// cycle's health history: during gestation (incl. bred, waiting for her
/// check), after farrowing, and after weaning (Open). Same as Web.
String historySectionOf(HealthAssessment a) => a.stage == 'lactating'
    ? 'lactating'
    : (a.stage == 'open' ? 'open' : 'gestation');

const Map<String, String> historySectionLabelKeys = {
  'gestation': 'histSectionGestation',
  'lactating': 'histSectionAfterFarrowing',
  'open': 'histSectionOpen',
};

/// A history list laid out in sections (cycle order: gestation → after
/// farrowing → after weaning), each row keeping the order it was given in:
/// a header entry (index null) then that section's row indices. Empty
/// sections are left out.
List<({String section, int count, int? index})> historyLayout(
  List<HealthAssessment> rows,
) {
  final out = <({String section, int count, int? index})>[];
  for (final section in historySectionLabelKeys.keys) {
    final indices = [
      for (var i = 0; i < rows.length; i++)
        if (historySectionOf(rows[i]) == section) i,
    ];
    if (indices.isEmpty) continue;
    out.add((section: section, count: indices.length, index: null));
    for (final i in indices) {
      out.add((section: section, count: indices.length, index: i));
    }
  }
  return out;
}
