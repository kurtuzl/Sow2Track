import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../i18n/t.dart';
import '../models/health_assessment.dart';
import '../state/auth_controller.dart';
import '../shared/widgets/lucide_icons.dart';

/// What was done — tap to pick, tap again to drop (the same list for the
/// Owner and the caretaker, and on Web).
const List<String> actionPickKeys = [
  'actionPickCalledVet',
  'actionPickGaveMedication',
  'actionPickIsolatedSow',
  'actionPickIncreasedMonitoring',
  'actionPickChangedFeedWater',
  'actionPickNothingYet',
];

/// "Nothing yet" can't sit with anything that was done.
const String nothingYetPickKey = 'actionPickNothingYet';

/// Each pick's own icon, so it reads at a glance.
const Map<String, LucideGlyph> _pickIcons = {
  'actionPickCalledVet': Lucide.phone,
  'actionPickGaveMedication': Lucide.pill,
  'actionPickIsolatedSow': Lucide.house,
  'actionPickIncreasedMonitoring': Lucide.eye,
  'actionPickChangedFeedWater': Lucide.wheat,
  'actionPickNothingYet': Lucide.hourglass,
};

/// Between the picks and the free note in the saved text (same as Web).
const String _noteJoin = ' — ';

/// One saved text: "Called the vet; Gave medication — vet comes tomorrow".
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
  List<String> labels,
) {
  final value = text.trim();
  if (value.isEmpty) return (picks: <String>[], note: '');
  final known = {for (final l in labels) l.toLowerCase(): l};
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

/// Only "Nothing yet" — written down, but nothing was done (so the
/// follow-up isn't done either).
bool isNothingYetAction(BuildContext context, String text) {
  final split = splitAction(text, [for (final k in actionPickKeys) context.t(k)]);
  return split.note.isEmpty &&
      split.picks.length == 1 &&
      split.picks.first == context.t('actionPickNothingYet');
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

/// "What was done?": tap what you did (tap again to drop it), plus an
/// optional note of other details. [controller] carries the one saved text
/// ("Called the vet; Gave medication — vet comes tomorrow").
class ActionPicksAndNote extends StatefulWidget {
  const ActionPicksAndNote({
    super.key,
    required this.controller,
    this.enabled = true,
    this.compact = false,
  });

  final TextEditingController controller;
  final bool enabled;

  /// Smaller (History).
  final bool compact;

  @override
  State<ActionPicksAndNote> createState() => _ActionPicksAndNoteState();
}

class _ActionPicksAndNoteState extends State<ActionPicksAndNote> {
  final TextEditingController _note = TextEditingController();
  List<String> _picks = [];
  String _last = '';
  List<String> _labels = const [];

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _labels = [for (final k in actionPickKeys) context.t(k)];
    if (_last.isEmpty && _picks.isEmpty && _note.text.isEmpty) {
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
    _note.dispose();
    super.dispose();
  }

  void _load(String text) {
    final split = splitAction(text, _labels);
    _picks = split.picks;
    _note.text = split.note;
    _last = text;
  }

  // A reset from outside (Cancel, a fresh edit): show it.
  void _onOutside() {
    if (widget.controller.text != _last) {
      setState(() => _load(widget.controller.text));
    }
  }

  void _emit() {
    final text = composeAction(_picks, _note.text);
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

  @override
  Widget build(BuildContext context) {
    final small = widget.compact;
    return Column(
      key: const Key('actionPicksAndNote'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          context.t('actionQuickPicksLabel'),
          style: TextStyle(
            fontSize: small ? 11 : 12,
            fontWeight: FontWeight.w500,
            color: AppColors.neutral500,
          ),
        ),
        const SizedBox(height: 6),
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
                      padding: const EdgeInsets.symmetric(
                        horizontal: 11,
                        vertical: 7,
                      ),
                      decoration: BoxDecoration(
                        color: on ? AppColors.emerald50 : AppColors.white,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(
                          color: on
                              ? AppColors.emerald600
                              : AppColors.neutral300,
                        ),
                      ),
                      // Picked: green with a ✓; else its own icon.
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          LucideIcon(
                            on
                                ? Lucide.check
                                : (_pickIcons[key] ?? Lucide.check),
                            size: 14,
                            color: on
                                ? AppColors.emerald600
                                : AppColors.neutral500,
                          ),
                          const SizedBox(width: 5),
                          Flexible(
                            child: Text(
                              label,
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w500,
                                color: on
                                    ? AppColors.emerald700
                                    : AppColors.neutral700,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                },
              ),
          ],
        ),
        const SizedBox(height: 10),
        TextField(
          key: const Key('actionNote'),
          controller: _note,
          enabled: widget.enabled,
          minLines: 2,
          maxLines: 4,
          onChanged: (_) => _emit(),
          style: TextStyle(fontSize: small ? 12 : 14),
          decoration: InputDecoration(
            hintText: context.t('actionOtherDetails'),
            hintStyle: const TextStyle(color: AppColors.neutral400),
            isDense: true,
            contentPadding: const EdgeInsets.all(12),
            enabledBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(12),
              borderSide: const BorderSide(color: AppColors.neutral300),
            ),
            focusedBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(12),
              borderSide: const BorderSide(
                color: AppColors.emerald600,
                width: 1.5,
              ),
            ),
          ),
        ),
      ],
    );
  }
}

/// A saved "What was done": the picks as green tags, then the note.
class SavedActionText extends StatelessWidget {
  const SavedActionText({super.key, required this.text, this.compact = false});

  final String text;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final split = splitAction(text, [
      for (final k in actionPickKeys) context.t(k),
    ]);
    // "Nothing yet" is a to-do, not a done thing: amber, no check.
    final nothingYet = context.t('actionPickNothingYet');
    return Column(
      key: const Key('savedAction'),
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (split.picks.isNotEmpty)
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final p in split.picks)
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 9,
                    vertical: 3,
                  ),
                  decoration: BoxDecoration(
                    color: p == nothingYet ? AppColors.amber50 : AppColors.emerald50,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(
                      color: p == nothingYet ? AppColors.amber200 : AppColors.emerald200,
                    ),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      LucideIcon(
                        p == nothingYet ? Lucide.hourglass : Lucide.check,
                        size: 12,
                        color: p == nothingYet ? AppColors.amber700 : AppColors.emerald700,
                      ),
                      const SizedBox(width: 4),
                      Flexible(
                        child: Text(
                          p,
                          style: TextStyle(
                            fontSize: compact ? 11 : 12,
                            fontWeight: FontWeight.w500,
                            color: p == nothingYet ? AppColors.amber700 : AppColors.emerald700,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        if (split.picks.isNotEmpty && split.note.isNotEmpty)
          const SizedBox(height: 6),
        if (split.note.isNotEmpty)
          Text(
            split.note,
            style: TextStyle(
              fontSize: compact ? 12 : 14,
              height: 1.4,
              color: AppColors.neutral700,
            ),
          ),
      ],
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
