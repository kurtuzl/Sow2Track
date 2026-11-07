import 'package:flutter/material.dart';
import '../../shared/widgets/menu_select.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/primary_button.dart';
import '../../shared/widgets/snack.dart';
import '../../state/sow_controller.dart';
import '../../shared/widgets/form_notes.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../widgets/identification_fields.dart';
import '../../core/next_id.dart';
import 'register_in_a_row.dart';

/// Figma `modals/AddSowModal.tsx` → `POST /api/sows`. Register Single or
/// Register Multiple (Save & Add Another / Done, with a session chip list).
/// Returns the ids of the sows registered (however the sheet was closed), so
/// the list can show them.
Future<List<String>> openAddSowSheet(BuildContext context) async {
  final created = <String>[];
  await showAppBottomSheet<void>(
    context,
    title: context.tRead('addSow'),
    child: _AddSowForm(created: created),
  );
  return created;
}

enum _Mode { single, multiple }

// "Crossbred / Hybrid" is deliberately NOT a predefined option — a crossbred
// or hybrid animal is entered via "Other" (e.g. "Duroc × Landrace").
const _otherBreed = 'Other';
const _breeds = [
  'Landrace',
  'Large White / Yorkshire',
  'Duroc',
  'Pietrain',
  'Hampshire',
  'Berkshire',
  'Philippine Native Pig',
  _otherBreed,
];
const _minGestationDays = 105;
const _maxGestationDays = 125;
const _standardGestationDays = 114;

class _AddSowForm extends StatefulWidget {
  const _AddSowForm({required this.created});

  /// Filled with each registered sow's id.
  final List<String> created;

  @override
  State<_AddSowForm> createState() => _AddSowFormState();
}

class _AddSowFormState extends State<_AddSowForm> {
  final _formKey = GlobalKey<FormState>();
  final _sowId = TextEditingController();
  final _weight = TextEditingController();
  final _notes = TextEditingController();
  final _otherBreedText = TextEditingController();
  final _looks = TextEditingController();
  final _pen = TextEditingController();

  /// How she's identified — chosen first.
  String? _idType;

  _Mode _mode = _Mode.single;
  String _breed = _breeds.first;
  bool _saving = false;

  /// Save was pressed: what's missing shows in red.
  bool _tried = false;
  final List<String> _added = [];

  /// Register Multiple: one by one or ear tags in a row.
  RegisterWay _way = RegisterWay.oneByOne;

  /// One by one: the last one saved and what's kept from it ("Duroc · Pen 2").
  ({String id, String what})? _lastSaved;

  @override
  void dispose() {
    _sowId.dispose();
    _weight.dispose();
    _notes.dispose();
    _otherBreedText.dispose();
    _looks.dispose();
    _pen.dispose();
    super.dispose();
  }

  // Register Multiple: the next one is usually marked the same way, so the
  // way stays chosen.
  void _resetFields(String savedId, Set<String> taken) {
    // The same breed and pen as the last one — only the number is new
    // (suggested: the next free one; names: empty). Weight, looks and notes
    // clear.
    _lastSaved = (
      id: savedId,
      what: [
        _breed == _otherBreed ? _otherBreedText.text.trim() : _breed,
        _pen.text.trim(),
      ].where((x) => x.isNotEmpty).join(' · '),
    );
    final lower = savedId.toLowerCase();
    _sowId.text = _idType == idTypeName
        ? ''
        : nextFreeId(savedId, (x) => x == lower || taken.contains(x)).id;
    _weight.clear();
    _notes.clear();
    _looks.clear();
    _tried = false;
    setState(() {});
  }

  /// Creates one sow. Returns the trimmed Sow ID on success, `null` on failure
  /// (a snackbar has already been shown).
  Future<String?> _create() async {
    // Everything that needs fixing turns red at once; the sheet goes to the
    // first. (A used ID — also one added earlier here — is the ID's red.)
    setState(() => _tried = true);
    final formOk = _formKey.currentState!.validate();
    if (_idType == null || !formOk) {
      goToFirstProblem(context);
      return null;
    }
    final tagId = _sowId.text.trim();

    // Match the Figma's instant check against IDs added earlier this session
    // (the backend also rejects duplicates with a 409 + the same message).
    if (_added.any((n) => n.toLowerCase() == tagId.toLowerCase())) {
      showSnack(
        context,
        context.tRead('sowIdExists'),
        isError: true,
      );
      return null;
    }

    // "Other" saves the typed text as the actual breed — never the literal
    // word "Other".
    final breed =
        _breed == _otherBreed ? _otherBreedText.text.trim() : _breed;
    if (_breed == _otherBreed && breed.isEmpty) {
      showSnack(context, context.tRead('pleaseEnterBreed'), isError: true);
      return null;
    }

    setState(() => _saving = true);
    try {
      final sow = await context.read<SowController>().createSow(
            tagId: tagId,
            idType: _idType,
            // Looks only go with a name.
            looks: _idType == idTypeName ? _looks.text.trim() : '',
            pen: _pen.text.trim(),
            breed: breed,
            weight: _weight.text.trim().isEmpty ? null : _weight.text.trim(),
            notes: _notes.text.trim().isEmpty ? null : _notes.text.trim(),
          );
      widget.created.add(sow.id);
      return tagId;
    } catch (error) {
      if (mounted) {
        setState(() => _saving = false);
        showSnack(context, describeError(error), isError: true);
      }
      return null;
    }
  }

  Future<void> _submitSingle() async {
    final tagId = await _create();
    if (tagId == null || !mounted) return;
    Navigator.of(context).pop();
    showSnack(context, context.tRead('sowAddedSuccess'));
  }

  Future<void> _saveAndAddAnother() async {
    final tagId = await _create();
    if (tagId == null || !mounted) return;
    setState(() {
      _added.add(tagId);
      _saving = false;
    });
    _resetFields(tagId, _takenIds());
    showSnack(
      context,
      context.tRead('registeredAddNext', {
        'name': tagId,
        'type': context.tRead('sow').toLowerCase(),
      }),
    );
  }

  void _done() {
    if (_added.isNotEmpty) {
      showSnack(
        context,
        context.tRead('multipleRegisteredSuccess', {
          'count': _added.length,
          'type': _added.length > 1
              ? context.tRead('sows').toLowerCase()
              : context.tRead('sow').toLowerCase(),
        }),
      );
    }
    Navigator.of(context).pop();
  }

  Set<String> _takenIds({bool watch = false}) => {
        for (final x in watch
            ? context.watch<SowController>().sows
            : context.read<SowController>().sows)
          x.tagId.trim().toLowerCase(),
        for (final n in _added) n.trim().toLowerCase(),
      };

  @override
  Widget build(BuildContext context) {
    final taken = _takenIds(watch: true);
    // The next number after the last one saved (used ones skipped) — with a
    // note while the box still holds it. Names: none.
    final suggestion = _mode == _Mode.multiple && _lastSaved != null && _idType != idTypeName
        ? nextFreeId(_lastSaved!.id, taken.contains)
        : null;
    final suggested = suggestion != null && suggestion.id.isNotEmpty && _sowId.text.trim() == suggestion.id;
    final typed = _sowId.text.trim();
    final missing = [
      if (_idType == null) context.t('idTypeStillNeeded'),
      if (typed.isEmpty && _idType != null) context.t('sowIdLabel'),
      if (_breed == _otherBreed && _otherBreedText.text.trim().isEmpty) context.t('otherBreed'),
    ];
    return Form(
      key: _formKey,
      autovalidateMode: AutovalidateMode.onUserInteraction,
      onChanged: () => setState(() {}),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _ModeToggle(
            mode: _mode,
            enabled: !_saving,
            onChanged: (m) => setState(() {
              _mode = m;
              if (m == _Mode.single) {
                _added.clear();
                _lastSaved = null;
              }
            }),
          ),
          if (_mode == _Mode.multiple) ...[
            const SizedBox(height: 12),
            RegisterWayPicker(way: _way, enabled: !_saving, onWay: (w) => setState(() => _way = w)),
          ],
          const SizedBox(height: 20),
          if (_mode == _Mode.multiple && _way == RegisterWay.inARow)
            RegisterInARow(
              boar: false,
              breeds: _breeds,
              otherBreed: _otherBreed,
              onSaved: widget.created.add,
            )
          else ...[
          if (_mode == _Mode.multiple && _added.isNotEmpty) ...[
            _SessionList(added: _added),
            const SizedBox(height: 16),
          ],
          if (_mode == _Mode.multiple && _lastSaved != null) ...[
            RegisterKeptLine(prev: _lastSaved!.id, what: _lastSaved!.what),
            const SizedBox(height: 16),
          ],
          _SowFields(
            idField: IdentificationFields(
              boar: false,
              idType: _idType,
              onIdType: (v) => setState(() => _idType = v),
              id: _sowId,
              looks: _looks,
              pen: _pen,
              enabled: !_saving,
              takenIds: taken,
              idHint: suggested
                  ? (suggestion.skipped.isNotEmpty
                        ? context.t('regNextSkip', {'used': suggestion.skipped.join(', '), 'id': suggestion.id})
                        : context.t('regNextHint', {'prev': _lastSaved!.id}))
                  : null,
              idTypeError: _tried && _idType == null ? context.t('pickIdType') : null,
            ),
            sowId: _sowId,
            weight: _weight,
            notes: _notes,
            breed: _breed,
            enabled: !_saving,
            onBreedChanged: (v) => setState(() => _breed = v),
            otherBreedText: _otherBreedText,
            takenIds: taken,
          ),
          const SizedBox(height: 24),
          StillNeeded(items: missing, tried: _tried),
          if (_mode == _Mode.single)
            PrimaryButton(
              label: context.t('addSow'),
              loading: _saving,
              onPressed: _submitSingle,
            )
          else
            Row(
              children: [
                Expanded(
                  child: PrimaryButton(
                    label: context.t('saveAndAddAnother'),
                    loading: _saving,
                    onPressed: _saveAndAddAnother,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: OutlinedButton(
                    onPressed: _saving ? null : _done,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.emerald700,
                      side: const BorderSide(
                        color: AppColors.emerald600,
                        width: 1.5,
                      ),
                    ),
                    child: Text(context.t('done')),
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

class _ModeToggle extends StatelessWidget {
  const _ModeToggle({
    required this.mode,
    required this.enabled,
    required this.onChanged,
  });

  final _Mode mode;
  final bool enabled;
  final ValueChanged<_Mode> onChanged;

  @override
  Widget build(BuildContext context) {
    Widget seg(String label, _Mode value) {
      final active = mode == value;
      return Expanded(
        child: GestureDetector(
          onTap: enabled && !active ? () => onChanged(value) : null,
          child: Container(
            alignment: Alignment.center,
            padding: const EdgeInsets.symmetric(vertical: 10),
            color: active ? AppColors.emerald600 : AppColors.white,
            child: Text(
              label,
              style: TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w500,
                color: active ? AppColors.white : AppColors.neutral600,
              ),
            ),
          ),
        ),
      );
    }

    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral200),
      ),
      clipBehavior: Clip.antiAlias,
      child: Row(
        children: [
          seg(context.t('registerSingle'), _Mode.single),
          seg(context.t('registerMultiple'), _Mode.multiple),
        ],
      ),
    );
  }
}

class _SessionList extends StatelessWidget {
  const _SessionList({required this.added});

  final List<String> added;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.emerald50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.emerald200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '${context.t('registeredThisSession')} (${added.length})',
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: AppColors.emerald700,
            ),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final name in added)
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: AppColors.white,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: AppColors.emerald200),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const LucideIcon(Lucide.circleCheck,
                          size: 12, color: AppColors.emerald600),
                      const SizedBox(width: 4),
                      Text(
                        name,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.emerald700,
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

/// The shared fields — used by Add Sow (both modes) and Edit Sow.
class _SowFields extends StatelessWidget {
  const _SowFields({
    required this.sowId,
    required this.weight,
    required this.notes,
    required this.breed,
    required this.enabled,
    required this.onBreedChanged,
    required this.otherBreedText,
    this.breedOptions = _breeds,
    this.takenIds = const {},
    this.idField,
  });

  /// How she's identified + her ID + pen (`IdentificationFields`) — shown
  /// in place of the plain ID box.
  final Widget? idField;

  /// Sow IDs already used (lower-cased) — said while typing.
  final Set<String> takenIds;
  final TextEditingController sowId;
  final TextEditingController weight;
  final TextEditingController notes;
  final String breed;
  final bool enabled;
  final ValueChanged<String> onBreedChanged;
  final TextEditingController otherBreedText;
  final List<String> breedOptions;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (idField != null)
          idField!
        else ...[
          _Label('${context.t('sow')} ID'),
          const SizedBox(height: 6),
          TextFormField(
            controller: sowId,
            enabled: enabled,
            textInputAction: TextInputAction.next,
            decoration: const InputDecoration(hintText: 'SOW-001'),
            validator: (v) => (v == null || v.trim().isEmpty)
                ? context.tRead('sowIdRequired')
                : takenIds.contains(v.trim().toLowerCase())
                    ? context.tRead('idAlreadyUsed', {'id': v.trim()})
                    : null,
          ),
        ],
        const SizedBox(height: 16),
        _Label(context.t('breed')),
        const SizedBox(height: 6),
        AppDropdownField<String>(
          initialValue: breed,
          isExpanded: true,
          items: [
            for (final b in breedOptions)
              DropdownMenuItem(value: b, child: Text(b)),
          ],
          onChanged: enabled ? (v) => onBreedChanged(v ?? breed) : null,
        ),
        if (breed == _otherBreed) ...[
          const SizedBox(height: 16),
          _Label(context.t('otherBreed')),
          const SizedBox(height: 6),
          TextFormField(
            controller: otherBreedText,
            enabled: enabled,
            decoration: InputDecoration(hintText: context.t('enterBreedName')),
            validator: (v) => breed == _otherBreed &&
                    (v == null || v.trim().isEmpty)
                ? context.tRead('pleaseEnterBreed')
                : null,
          ),
        ],
        const SizedBox(height: 16),
        _Label.optional(context.t('weightKg')),
        const SizedBox(height: 6),
        TextFormField(
          controller: weight,
          enabled: enabled,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          inputFormatters: [
            FilteringTextInputFormatter.allow(RegExp(r'[0-9.]')),
          ],
          decoration: const InputDecoration(hintText: '150'),
        ),
        const SizedBox(height: 16),
        _Label.optional(context.t('notes')),
        const SizedBox(height: 6),
        TextFormField(
          controller: notes,
          enabled: enabled,
          maxLines: 3,
          decoration: InputDecoration(
            hintText: context.t('notesPlaceholder'),
          ),
        ),
      ],
    );
  }
}

class _Label extends StatelessWidget {
  const _Label(this.text) : optionalHint = false;
  const _Label.optional(this.text) : optionalHint = true;

  final String text;
  final bool optionalHint;

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context)
        .textTheme
        .bodyMedium
        ?.copyWith(fontSize: 14, fontWeight: FontWeight.w500);
    return Align(
      alignment: Alignment.centerLeft,
      child: optionalHint
          ? RichText(
              text: TextSpan(
                style: style,
                children: [
                  TextSpan(text: '$text '),
                  TextSpan(
                    text: '(${context.t('optional')})',
                    style: const TextStyle(
                      fontWeight: FontWeight.w400,
                      color: AppColors.neutral500,
                    ),
                  ),
                ],
              ),
            )
          : Text(text, style: style),
    );
  }
}

/// Exposed so Edit Sow reuses the exact same field block.
class SowFormFields extends StatelessWidget {
  const SowFormFields({
    super.key,
    required this.sowId,
    required this.weight,
    required this.notes,
    required this.breed,
    required this.enabled,
    required this.onBreedChanged,
    required this.otherBreedText,
    this.breedOptions = _breeds,
    this.takenIds = const {},
    this.idField,
  });

  final Set<String> takenIds;
  /// How she's identified + her ID + pen (`IdentificationFields`) — shown
  /// in place of the plain ID box.
  final Widget? idField;

  final TextEditingController sowId;
  final TextEditingController weight;
  final TextEditingController notes;
  final String breed;
  final bool enabled;
  final ValueChanged<String> onBreedChanged;
  final TextEditingController otherBreedText;
  final List<String> breedOptions;

  @override
  Widget build(BuildContext context) {
    return _SowFields(
      sowId: sowId,
      weight: weight,
      notes: notes,
      breed: breed,
      enabled: enabled,
      onBreedChanged: onBreedChanged,
      otherBreedText: otherBreedText,
      breedOptions: breedOptions,
      takenIds: takenIds,
      idField: idField,
    );
  }
}

/// Standard/min/max gestation-day bounds, exported so Edit Sow (and the
/// breeding sheets) share the exact same values.
const int standardGestationDays = _standardGestationDays;
const int minGestationDays = _minGestationDays;
const int maxGestationDays = _maxGestationDays;

/// Default breed options, exported for Edit Sow.
List<String> get sowBreedOptions => List.unmodifiable(_breeds);

/// The "Other" sentinel value, exported for Edit Sow — selecting it reveals
/// the free-text "Other Breed" field; it is never itself saved as the breed.
const String sowOtherBreedOption = _otherBreed;

