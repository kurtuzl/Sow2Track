import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/date_utils.dart';
import '../i18n/t.dart';
import '../models/health_assessment.dart';
import '../services/vaccination_record_api.dart';
import '../state/auth_controller.dart';
import '../state/vaccination_controller.dart';
import '../shared/widgets/lucide_icons.dart';

/// What was done — the most common on small farms in the Philippines; tap to
/// pick, tap again to drop (the same list for the Owner and the caretaker,
/// and on Web).
const List<String> actionPickKeys = [
  'actionPickGaveMedication',
  'actionPickGaveVitamins',
  'actionPickCalledVet',
  'actionPickIsolatedSow',
  'actionPickChangedFeedWater',
  'actionPickIncreasedMonitoring',
  'actionPickNothingYet',
];

/// "Nothing yet" can't sit with anything that was done.
const String nothingYetPickKey = 'actionPickNothingYet';

/// Picking either asks "What did you give?".
const String medicinePickKey = 'actionPickGaveMedication';
const String vitaminsPickKey = 'actionPickGaveVitamins';

/// Quick suggestions for "What did you give?" (medicine, then vitamins) —
/// general kinds, never drug names or doses (the farmer types the exact
/// product). Dewormer [54], iron [57]. A `given…` entry is a word to
/// translate. Same as Web.
const List<String> givenMedicines = ['givenAntibiotic', 'givenDewormer', 'givenIron', 'givenAntiFever'];
const List<String> givenVitamins = ['givenVitamins', 'givenElectrolytes'];

/// The older words of the same choices (saved before they were renamed), so
/// old notes still show as the choices. Same as Web.
const Map<String, String> _oldPickWords = {
  'called the vet': 'actionPickCalledVet',
  'gave medication': 'actionPickGaveMedication',
  'isolated the sow': 'actionPickIsolatedSow',
  'tinawagan ang beterinaryo': 'actionPickCalledVet',
  'binigyan ng gamot': 'actionPickGaveMedication',
  'inihiwalay ang inahin': 'actionPickIsolatedSow',
};

/// The choices' words now, plus their older words → today's.
({List<String> labels, Map<String, String> aliases}) pickWords(BuildContext context) => (
      labels: [for (final k in actionPickKeys) context.tRead(k)],
      aliases: {for (final e in _oldPickWords.entries) e.key: context.tRead(e.value)},
    );

/// Between the picks and the free note in the saved text (same as Web).
const String _noteJoin = ' — ';

/// One saved text: "Gave medicine / injection; Asked vet / technician —
/// Oxytetracycline, 5 ml".
String composeAction(List<String> picks, String note) {
  final head = picks.join('; ');
  final tail = note.trim();
  if (head.isNotEmpty && tail.isNotEmpty) return '$head$_noteJoin$tail';
  return head.isNotEmpty ? head : tail;
}

/// Back into picks (the known labels, in their order) and the free note —
/// older notes simply land in the note.
({List<String> picks, String note}) splitAction(
  String text,
  List<String> labels, [
  Map<String, String> aliases = const {},
]) {
  final value = text.trim();
  if (value.isEmpty) return (picks: <String>[], note: '');
  final known = {...aliases, for (final l in labels) l.toLowerCase(): l};
  final at = value.indexOf(_noteJoin);
  final head = at >= 0 ? value.substring(0, at) : value;
  final rest = at >= 0 ? value.substring(at + _noteJoin.length) : '';
  final picks = <String>[];
  final other = <String>[];
  for (final part
      in head.split(';').map((p) => p.trim()).where((p) => p.isNotEmpty)) {
    // A pick may have picked up a full stop; a note keeps its own.
    final label = known[part.replaceAll(RegExp(r'\.$'), '').toLowerCase()];
    if (label != null && !picks.contains(label)) {
      picks.add(label);
    } else {
      other.add(part);
    }
  }
  return (
    picks: picks,
    note: [...other, rest.trim()].where((p) => p.isNotEmpty).join('; '),
  );
}

/// The note holds "What did you give?" first, then other details.
({String given, String details}) splitGiven(String note, bool asksGiven) {
  if (!asksGiven) return (given: '', details: note);
  final at = note.indexOf(_noteJoin);
  return at >= 0
      ? (given: note.substring(0, at).trim(), details: note.substring(at + _noteJoin.length).trim())
      : (given: note.trim(), details: '');
}

String joinGiven(String given, String details) =>
    [given.trim(), details.trim()].where((p) => p.isNotEmpty).join(_noteJoin);

/// From a saved text: whether medicine / vitamins was picked, and what was
/// given — for "Also add to her care records".
({bool medicine, bool vitamins, String given}) givenOf(BuildContext context, String text) {
  final w = pickWords(context);
  final split = splitAction(text, w.labels, w.aliases);
  final medicine = split.picks.contains(context.tRead(medicinePickKey));
  final vitamins = split.picks.contains(context.tRead(vitaminsPickKey));
  return (medicine: medicine, vitamins: vitamins, given: splitGiven(split.note, medicine || vitamins).given);
}

/// One line: "Gave medicine / injection · Asked vet / technician" and the
/// note ("Oxytetracycline, 5 ml").
({String picks, String note}) actionLine(BuildContext context, String text) {
  final w = pickWords(context);
  final split = splitAction(text, w.labels, w.aliases);
  return (picks: split.picks.join(' · '), note: split.note);
}

/// Only "Nothing yet" — written down, but nothing was done (so the
/// follow-up isn't done either).
bool isNothingYetAction(BuildContext context, String text) {
  final w = pickWords(context);
  final split = splitAction(text, w.labels, w.aliases);
  return split.note.isEmpty &&
      split.picks.length == 1 &&
      split.picks.first == context.tRead('actionPickNothingYet');
}

/// "Also add to her care records": what was given becomes a care record done
/// today (Vaccination & Care) — only for her current cycle In Gestation /
/// After Farrowing. Returns whether one was added. Same as Web.
Future<bool> addGivenToCare(
  BuildContext context,
  VaccinationRecordApi api, {
  required String actionText,
  required String sowId,
  required String breedingId,
}) async {
  final g = givenOf(context, actionText);
  if (!g.medicine && !g.vitamins) return false;
  final name = g.given.isNotEmpty
      ? g.given
      : [
          if (g.medicine) context.tRead(medicinePickKey),
          if (g.vitamins) context.tRead(vitaminsPickKey),
        ].join(', ');
  final by = context.read<AuthController?>()?.profile?.displayName;
  final note = context.tRead('givenCareNote');
  await api.create(
    sowId: sowId,
    breedingId: breedingId,
    type: 'sow',
    category: 'medication',
    name: name,
    isAdHoc: true,
    completedDate: todayString(),
    completedBy: by == null || by.isEmpty ? null : by,
    completionNotes: note,
  );
  // Her care list shows it right away.
  if (context.mounted) {
    for (final c in [context.read<VaccinationController?>(), context.read<MyVaccinationController?>()]) {
      if (c != null && identical(c.api, api)) c.load(silent: true).ignore();
    }
  }
  return true;
}

/// Who recorded Action Taken, from the viewer's point of view: "Recorded by
/// You" for their own entry, else "Recorded by Kurtaker (Caretaker)". Older
/// entries (no account saved) show their stored "Name • Role" label.
String actionRecordedByText(BuildContext context, HealthAssessment a) {
  final viewerUid = context.read<AuthController>().uid;
  if (viewerUid != null &&
      a.actionTakenByUid != null &&
      a.actionTakenByUid == viewerUid) {
    return context.t('recordedByYou');
  }
  final parts = a.actionTakenBy.split(' • ').map((p) => p.trim()).toList();
  final name = parts.isEmpty ? '' : parts.first;
  if (name.isEmpty) return '';
  final role = parts.length > 1 ? parts[1].toLowerCase() : '';
  if (role == 'owner') {
    return context.t('recordedByNameRole', {
      'name': name,
      'role': context.t('roleOwnerWord'),
    });
  }
  if (role == 'caretaker') {
    return context.t('recordedByNameRole', {
      'name': name,
      'role': context.t('roleCaretakerWord'),
    });
  }
  return context.t('recordedByName', {'name': name});
}

/// Her stage when assessed: "Gestation Day 29", "After Farrowing · Day 5",
/// "Bred · Day 12" (waiting for her pregnancy check) or "Open".
String assessmentDayText(BuildContext context, HealthAssessment a) {
  if (a.stage == 'open') return context.t('stageOpen');
  if (a.stage == 'bred') {
    return context.t('stageBredDay', {'day': a.gestationDay});
  }
  final after = a.daysAfterFarrowing;
  return after != null
      ? context.t('afterFarrowingDayInline', {'day': after})
      : context.t('gestationDayInline', {'day': a.gestationDay});
}

/// "Also add to her care records" — only while she's In Gestation or After
/// Farrowing (care records exist only then).
class CareChoice {
  const CareChoice({required this.checked, required this.onChanged});
  final bool checked;
  final ValueChanged<bool> onChanged;
}

/// "What was done?": tap what you did (tap again to drop it). Medicine or
/// vitamins also asks "What did you give?" (optional, with suggestions);
/// then an optional note of other details. [controller] carries the one
/// saved text ("Gave medicine / injection; Asked vet / technician —
/// Oxytetracycline, 5 ml — vet comes tomorrow"). Same as Web.
class ActionPicksAndNote extends StatefulWidget {
  const ActionPicksAndNote({
    super.key,
    required this.controller,
    this.enabled = true,
    this.compact = false,
    this.care,
  });

  final TextEditingController controller;
  final bool enabled;

  /// Smaller (History).
  final bool compact;
  final CareChoice? care;

  @override
  State<ActionPicksAndNote> createState() => _ActionPicksAndNoteState();
}

class _ActionPicksAndNoteState extends State<ActionPicksAndNote> {
  final TextEditingController _given = TextEditingController();
  final TextEditingController _note = TextEditingController();
  List<String> _picks = [];
  String _last = '';
  bool _loaded = false;
  List<String> _labels = const [];
  Map<String, String> _aliases = const {};

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final w = pickWords(context);
    _labels = w.labels;
    _aliases = w.aliases;
    if (!_loaded) {
      _loaded = true;
      _load(widget.controller.text);
    }
  }

  @override
  void initState() {
    super.initState();
    widget.controller.addListener(_onOutside);
  }

  @override
  void dispose() {
    widget.controller.removeListener(_onOutside);
    _given.dispose();
    _note.dispose();
    super.dispose();
  }

  bool get _medicine => _picks.contains(context.tRead(medicinePickKey));
  bool get _vitamins => _picks.contains(context.tRead(vitaminsPickKey));

  void _load(String text) {
    final split = splitAction(text, _labels, _aliases);
    _picks = split.picks;
    final g = splitGiven(split.note, _medicine || _vitamins);
    _given.text = g.given;
    _note.text = g.details;
    _last = text;
  }

  // A reset from outside (Cancel, a fresh edit): show it.
  void _onOutside() {
    if (widget.controller.text != _last) {
      setState(() => _load(widget.controller.text));
    }
  }

  void _emit() {
    final asks = _medicine || _vitamins;
    final text = composeAction(_picks, asks ? joinGiven(_given.text, _note.text) : _note.text);
    _last = text;
    if (widget.controller.text != text) widget.controller.text = text;
  }

  void _toggle(String label) {
    final nothingYet = context.tRead(nothingYetPickKey);
    setState(() {
      if (_picks.contains(label)) {
        _picks = [
          for (final p in _picks)
            if (p != label) p,
        ];
      } else if (label == nothingYet) {
        _picks = [label];
      } else {
        _picks = [
          for (final p in _picks)
            if (p != nothingYet) p,
          label,
        ];
      }
      // In the list's order, whatever order they were tapped in.
      _picks = [
        for (final l in _labels)
          if (_picks.contains(l)) l,
      ];
    });
    _emit();
  }

  void _suggest(String word) {
    final given = _given.text.trim();
    setState(() {
      _given.text = given.isEmpty ? word : '${given.replaceAll(RegExp(r',$'), '')}, $word';
    });
    _emit();
  }

  InputDecoration _field(String hint) => InputDecoration(
        hintText: hint,
        hintStyle: const TextStyle(color: AppColors.neutral400),
        isDense: true,
        filled: true,
        fillColor: AppColors.white,
        contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: AppColors.neutral300),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: AppColors.emerald600, width: 1.5),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final small = widget.compact;
    final medicine = _medicine;
    final vitamins = _vitamins;
    final suggestions = [
      if (medicine) ...givenMedicines,
      if (vitamins) ...givenVitamins,
    ].map((w) => w.startsWith('given') ? context.t(w) : w).toList();
    final care = widget.care;
    return Column(
      key: const Key('actionPicksAndNote'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Wrap(
          key: const Key('actionQuickPicks'),
          spacing: 6,
          runSpacing: 6,
          children: [
            for (final key in actionPickKeys)
              Builder(
                builder: (context) {
                  final label = context.t(key);
                  final on = _picks.contains(label);
                  return InkWell(
                    key: Key('actionPick-$key'),
                    borderRadius: BorderRadius.circular(999),
                    onTap: widget.enabled ? () => _toggle(label) : null,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                      decoration: BoxDecoration(
                        color: on ? AppColors.emerald50 : AppColors.white,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: on ? AppColors.emerald600 : AppColors.neutral200),
                      ),
                      child: Text(
                        label,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: on ? FontWeight.w600 : FontWeight.w400,
                          color: on ? AppColors.emerald800 : AppColors.neutral700,
                        ),
                      ),
                    ),
                  );
                },
              ),
          ],
        ),
        if (medicine || vitamins) ...[
          const SizedBox(height: 8),
          // "What did you give?" — a dashed green box (a light one here).
          Container(
            key: const Key('actionGiven'),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(
              color: const Color(0xFFF6FFFB),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.emerald200),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Expanded(child: checkLabelText(context.t('givenLabel'))),
                    Text(
                      context.t('optional').toLowerCase(),
                      style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                TextField(
                  key: const Key('actionGivenInput'),
                  controller: _given,
                  enabled: widget.enabled,
                  onChanged: (_) => _emit(),
                  style: TextStyle(fontSize: small ? 12 : 13),
                  decoration: _field(context.t(medicine ? 'givenPlaceholderMed' : 'givenPlaceholderVit')),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    for (final word in suggestions)
                      InkWell(
                        key: Key('actionGivenSuggestion-$word'),
                        borderRadius: BorderRadius.circular(999),
                        onTap: widget.enabled ? () => _suggest(word) : null,
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                          decoration: BoxDecoration(
                            color: AppColors.white,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: AppColors.neutral200),
                          ),
                          child: Text(
                            '+ $word',
                            style: const TextStyle(fontSize: 11.5, color: AppColors.neutral700),
                          ),
                        ),
                      ),
                  ],
                ),
                if (care != null) ...[
                  const SizedBox(height: 8),
                  InkWell(
                    key: const Key('actionAddCare'),
                    onTap: widget.enabled ? () => care.onChanged(!care.checked) : null,
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        SizedBox(
                          width: 20,
                          height: 20,
                          child: Checkbox(
                            value: care.checked,
                            onChanged: widget.enabled ? (v) => care.onChanged(v ?? false) : null,
                            activeColor: AppColors.emerald600,
                            materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                            visualDensity: VisualDensity.compact,
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                context.t('givenAddCare'),
                                style: const TextStyle(fontSize: 12.5, color: AppColors.neutral700),
                              ),
                              Text(
                                context.t('givenAddCareHint'),
                                style: const TextStyle(fontSize: 11.5, color: AppColors.neutral500),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
                if (medicine) ...[
                  const SizedBox(height: 8),
                  Text(
                    context.t('givenAntibioticNote'),
                    style: const TextStyle(fontSize: 11.5, color: AppColors.amber800),
                  ),
                ],
              ],
            ),
          ),
        ],
        const SizedBox(height: 8),
        TextField(
          key: const Key('actionNote'),
          controller: _note,
          enabled: widget.enabled,
          minLines: 2,
          maxLines: 4,
          onChanged: (_) => _emit(),
          style: TextStyle(fontSize: small ? 12 : 13),
          decoration: _field(context.t('actionOtherDetails')),
        ),
      ],
    );
  }
}

/// Section label (mockup `.lbl`): small caps.
Widget checkLabelText(String text) => Text(
      text.toUpperCase(),
      style: const TextStyle(
        fontSize: 11,
        fontWeight: FontWeight.w700,
        letterSpacing: 0.66,
        color: AppColors.neutral500,
      ),
    );

/// A saved "What was done": the choices in bold, then what was given / the
/// note — "Gave medicine / injection · Asked vet / technician —
/// Oxytetracycline". Same as Web.
class SavedActionText extends StatelessWidget {
  const SavedActionText({super.key, required this.text, this.compact = false});

  final String text;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final line = actionLine(context, text);
    final size = compact ? 12.0 : 12.5;
    return Text.rich(
      key: const Key('savedAction'),
      TextSpan(
        style: TextStyle(fontSize: size, height: 1.4, color: AppColors.neutral700),
        children: [
          if (line.picks.isNotEmpty)
            TextSpan(
              text: line.picks,
              style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.neutral900),
            ),
          if (line.picks.isNotEmpty && line.note.isNotEmpty) const TextSpan(text: ' — '),
          if (line.note.isNotEmpty) TextSpan(text: line.note),
        ],
      ),
    );
  }
}

/// While typing: no name yet — it's saved under the viewer's account.
class SavedAsYouHint extends StatelessWidget {
  const SavedAsYouHint({super.key});

  @override
  Widget build(BuildContext context) {
    return Row(
      key: const Key('actionSavedAsYou'),
      mainAxisSize: MainAxisSize.min,
      children: [
        const LucideIcon(Lucide.user, size: 12, color: AppColors.neutral500),
        const SizedBox(width: 4),
        Flexible(
          child: Text(
            context.t('actionSavedAsYou'),
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
        ),
      ],
    );
  }
}
