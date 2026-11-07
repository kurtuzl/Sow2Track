import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../shared/widgets/pig_icons.dart';
import '../../shared/widgets/form_notes.dart';
import '../../shared/widgets/pen_controls.dart';
import '../../core/pens.dart' show penToSave;

/// How the farm tells a sow / boar apart — same as Web and the server. The ID
/// itself is `Sow.tagId` / `Boar.boarNumber`.
const String idTypeEarTag = 'ear_tag';
const String idTypeEarNotch = 'ear_notch';
const String idTypeName = 'name';
const List<String> idTypes = [idTypeEarTag, idTypeEarNotch, idTypeName];

/// Words for each way: the choice, the short badge, the ID box's label, hint
/// and example. No fixed format — farms write numbers their own way.
({String choice, String short, String label, String hint, String example})
idTypeText(String type) => switch (type) {
  idTypeEarTag => (
    choice: 'idTypeEarTag',
    short: 'idTypeEarTag',
    label: 'idLabelEarTag',
    hint: 'idHintEarTag',
    example: '105',
  ),
  idTypeEarNotch => (
    choice: 'idTypeEarNotch',
    short: 'idTypeEarNotch',
    label: 'idLabelEarNotch',
    hint: 'idHintEarNotch',
    example: '23-4',
  ),
  _ => (
    choice: 'idTypeName',
    short: 'idTypeNameShort',
    label: 'idLabelName',
    hint: 'idHintName',
    example: '',
  ),
};

/// The icon for each way (a sow / boar head for a name).
class IdTypeIcon extends StatelessWidget {
  const IdTypeIcon(
    this.type, {
    super.key,
    required this.boar,
    this.size = 16,
    this.color,
  });

  final String type;
  final bool boar;
  final double size;
  final Color? color;

  @override
  Widget build(BuildContext context) => switch (type) {
    idTypeEarTag => LucideIcon(Lucide.tag, size: size, color: color),
    idTypeEarNotch => LucideIcon(Lucide.scissors, size: size, color: color),
    _ => PigIcon(
      boar ? PigIconKind.boar : PigIconKind.sow,
      size: size,
      color: color,
    ),
  };
}

/// "🏷 Ear tag · Pen 3" — how she's identified and where she is, beside her
/// ID on her card and details. Nothing when neither is set. Same as Web.
class IdTypeBadge extends StatelessWidget {
  const IdTypeBadge({
    super.key,
    required this.type,
    required this.pen,
    required this.boar,
  });

  final String? type;
  final String pen;
  final bool boar;

  @override
  Widget build(BuildContext context) {
    final where = pen.trim();
    if (type == null && where.isEmpty) return const SizedBox.shrink();
    const style = TextStyle(fontSize: 12, color: AppColors.neutral500);
    return Row(
      key: const Key('idTypeBadge'),
      mainAxisSize: MainAxisSize.min,
      children: [
        if (type != null) ...[
          IdTypeIcon(type!, boar: boar, size: 13, color: AppColors.neutral400),
          const SizedBox(width: 4),
          Text(context.t(idTypeText(type!).short), style: style),
        ],
        if (type != null && where.isNotEmpty) const Text(' · ', style: style),
        if (where.isNotEmpty)
          Flexible(
            child: Text(
              context.t('penShort', {'pen': where}),
              overflow: TextOverflow.ellipsis,
              style: style,
            ),
          ),
      ],
    );
  }
}

/// Add / Edit Sow and Boar: how the farm identifies her (ear tag, ear notch,
/// or name and looks), her ID — the box asks for the right thing — and where
/// she is now (pen / cage, optional: not an ID, it changes when she moves).
/// Same as Web's `IdentificationFields`.
class IdentificationFields extends StatelessWidget {
  const IdentificationFields({
    super.key,
    required this.boar,
    required this.idType,
    required this.onIdType,
    required this.id,
    required this.looks,
    required this.pen,
    required this.enabled,
    this.takenIds = const {},
    this.editing = false,
    this.idTypeError,
    this.idHint,
  });

  final bool boar;

  /// "Choose how you identify them" — red, after Save was pressed.
  final String? idTypeError;

  /// Instead of the usual hint under the ID box, in green (Register
  /// Multiple: "Next number after S-040 …").
  final String? idHint;

  /// Null: not chosen yet (a new one), or not set yet (registered before).
  final String? idType;
  final ValueChanged<String> onIdType;
  final TextEditingController id;
  final TextEditingController looks;
  final TextEditingController pen;
  final bool enabled;

  /// IDs already used (lower-cased) — said while typing.
  final Set<String> takenIds;

  /// Editing one registered before this was asked: the ID box stays open
  /// while the way is still "not set yet".
  final bool editing;

  @override
  Widget build(BuildContext context) {
    final text = idType == null ? null : idTypeText(idType!);
    final example = idType == idTypeName
        ? (boar ? 'Big Boy' : 'Bebang')
        : (text?.example ?? '');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _label(context, context.t(boar ? 'idHowBoar' : 'idHowSow')),
        const SizedBox(height: 6),
        ProblemSpot(
          on: idTypeError != null,
          child: Row(
            children: [
              for (final type in idTypes) ...[
                if (type != idTypes.first) const SizedBox(width: 8),
                Expanded(child: _choice(context, type)),
              ],
            ],
          ),
        ),
        FieldError(idTypeError),
        if (editing && idType == null && idTypeError == null) ...[
          const SizedBox(height: 6),
          Text(
            context.t('idTypeNotSetHint'),
            key: const Key('idTypeNotSet'),
            style: const TextStyle(fontSize: 12, color: AppColors.amber700),
          ),
        ],
        const SizedBox(height: 16),
        _label(
          context,
          text == null
              ? context.t(boar ? 'boarIdLabel' : 'sowIdLabel')
              : context.t(text.label),
        ),
        const SizedBox(height: 6),
        TextFormField(
          key: const Key('idValue'),
          controller: id,
          enabled: enabled && (idType != null || editing),
          textInputAction: TextInputAction.next,
          decoration: InputDecoration(
            hintText: idType != null
                ? (example.isEmpty
                      ? null
                      : context.t('exampleShort', {'example': example}))
                : editing
                ? null
                : context.t('idPickFirst'),
            helperText: idHint ?? (text == null ? null : context.t(text.hint)),
            helperStyle: idHint == null ? null : const TextStyle(fontSize: 12, color: AppColors.emerald700),
            helperMaxLines: 2,
          ),
          validator: (v) => (v == null || v.trim().isEmpty)
              ? context.tRead(boar ? 'boarIdRequired' : 'sowIdRequired')
              : takenIds.contains(v.trim().toLowerCase())
              ? context.tRead('idAlreadyUsed', {'id': v.trim()})
              : null,
        ),
        if (idType == idTypeName) ...[
          const SizedBox(height: 16),
          _label(
            context,
            context.t(boar ? 'idLooksBoar' : 'idLooksSow'),
            optional: true,
          ),
          const SizedBox(height: 6),
          TextFormField(
            key: const Key('idLooks'),
            controller: looks,
            enabled: enabled,
            decoration: InputDecoration(
              hintText: context.t('idLooksPlaceholder'),
            ),
          ),
        ],
        const SizedBox(height: 16),
        _label(context, context.t('penLabel'), optional: true),
        const SizedBox(height: 6),
        // Typed like one of the farm's pens: saved in its spelling. Same as Web.
        Focus(
          onFocusChange: (focused) {
            if (focused || pen.text.trim().isEmpty) return;
            final saved = penToSave(pen.text, farmPensOf(context));
            if (saved != pen.text) pen.text = saved;
          },
          child: TextFormField(
            key: const Key('idPen'),
            controller: pen,
            enabled: enabled,
            decoration: InputDecoration(
              hintText: context.t('penPlaceholder'),
              helperText: context.t('penHint'),
              helperMaxLines: 2,
            ),
          ),
        ),
        // The farm's pens to tap — so "pen2" and "Pen 2" stay one pen.
        if (enabled)
          ValueListenableBuilder<TextEditingValue>(
            valueListenable: pen,
            builder: (context, value, _) => PenSuggestions(
              typed: value.text,
              pens: farmPensOf(context),
              onPick: (p) => pen.text = p,
            ),
          ),
      ],
    );
  }

  Widget _choice(BuildContext context, String type) {
    final on = idType == type;
    return Material(
      color: on ? AppColors.emerald50 : AppColors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(
          color: on
              ? AppColors.emerald500
              : idTypeError != null
              ? AppColors.red500
              : AppColors.neutral200,
        ),
      ),
      child: InkWell(
        key: Key('idType-$type'),
        borderRadius: BorderRadius.circular(12),
        onTap: enabled ? () => onIdType(type) : null,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 10),
          child: Column(
            children: [
              IdTypeIcon(
                type,
                boar: boar,
                size: 18,
                color: on ? AppColors.emerald700 : AppColors.neutral500,
              ),
              const SizedBox(height: 4),
              Text(
                context.t(idTypeText(type).choice),
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w500,
                  color: on ? AppColors.emerald700 : AppColors.neutral600,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _label(BuildContext context, String text, {bool optional = false}) {
    final style = Theme.of(context).textTheme.bodyMedium
        ?.copyWith(fontSize: 14, fontWeight: FontWeight.w500);
    return Align(
      alignment: Alignment.centerLeft,
      child: RichText(
        text: TextSpan(
          style: style,
          children: [
            TextSpan(text: text),
            if (optional)
              TextSpan(
                text: ' (${context.t('optional')})',
                style: const TextStyle(
                  fontWeight: FontWeight.w400,
                  color: AppColors.neutral500,
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// Under her name on Sow / Boar Details: how she's identified, how she looks
/// (with a name) and her pen — or, registered before this was asked, a
/// "Not set yet" link that opens Edit ([onSet]; null for a caretaker).
class IdDetailsLine extends StatelessWidget {
  const IdDetailsLine({
    super.key,
    required this.type,
    required this.looks,
    required this.pen,
    required this.boar,
    this.onSet,
  });

  final String? type;
  final String looks;
  final String pen;
  final bool boar;
  final VoidCallback? onSet;

  @override
  Widget build(BuildContext context) {
    final look = type == idTypeName ? looks.trim() : '';
    return Padding(
      padding: const EdgeInsets.only(top: 4),
      child: Wrap(
        spacing: 6,
        runSpacing: 4,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          IdTypeBadge(type: type, pen: pen, boar: boar),
          if (look.isNotEmpty)
            Text(
              '· $look',
              key: const Key('idLooksLine'),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
            ),
          if (type == null && onSet != null)
            InkWell(
              key: const Key('idTypeSet'),
              onTap: onSet,
              child: Text(
                context.t('idTypeNotSetHint'),
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w500,
                  color: AppColors.amber700,
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// The header's ID chip (Sow / Boar page): how she's identified, in a
/// rounded chip — or a grey "+ Add ID type" that opens Edit. Same as Web.
class IdChip extends StatelessWidget {
  const IdChip({
    super.key,
    required this.type,
    required this.looks,
    required this.pen,
    required this.boar,
    this.onSet,
  });

  final String? type;
  final String looks;
  final String pen;
  final bool boar;
  final VoidCallback? onSet;

  @override
  Widget build(BuildContext context) {
    final look = type == idTypeName ? looks.trim() : '';
    if (type == null && pen.trim().isEmpty) {
      if (onSet == null) return const SizedBox.shrink();
      return InkWell(
        key: const Key('idTypeSet'),
        onTap: onSet,
        borderRadius: BorderRadius.circular(999),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
          decoration: BoxDecoration(
            color: AppColors.neutral100,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: AppColors.neutral400),
          ),
          child: Text(
            context.t('idTypeAddChip'),
            style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
          ),
        ),
      );
    }
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: AppColors.neutral300),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Flexible(child: IdTypeBadge(type: type, pen: pen, boar: boar)),
          if (look.isNotEmpty)
            Flexible(
              child: Text(
                ' · $look',
                key: const Key('idLooksLine'),
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
              ),
            ),
        ],
      ),
    );
  }
}
