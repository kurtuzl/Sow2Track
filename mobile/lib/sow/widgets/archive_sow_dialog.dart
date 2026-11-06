import 'package:flutter/material.dart';

import '../../core/motion.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../models/sow.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Why a sow left the farm — in this order. Same as Web's `lib/archiveReason.ts`.
const archiveReasons = ['sold', 'culled', 'died', 'other'];

/// The translation key for an archive reason ("Sold", "Died", ...).
String archiveReasonKey(String reason) => switch (reason) {
  'sold' => 'archiveReasonSold',
  'culled' => 'archiveReasonCulled',
  'died' => 'archiveReasonDied',
  _ => 'archiveReasonOther',
};

/// "What happened?" (optional) — the choices for Died and Culled, in this
/// order. Same as the server and Web's `archiveReason.ts`.
const archiveWhys = {
  'died': ['sick', 'birth', 'injured', 'heat', 'unknown', 'other'],
  'culled': ['old', 'small-litters', 'not-pregnant', 'legs', 'sick', 'other'],
};

String archiveWhyKey(String why) => switch (why) {
  'sick' => 'archiveWhySick',
  'birth' => 'archiveWhyBirth',
  'injured' => 'archiveWhyInjured',
  'heat' => 'archiveWhyHeat',
  'unknown' => 'archiveWhyUnknown',
  'old' => 'archiveWhyOld',
  'small-litters' => 'archiveWhySmallLitters',
  'not-pregnant' => 'archiveWhyNotPregnant',
  'legs' => 'archiveWhyLegs',
  _ => 'archiveWhyOther',
};

/// "When did she die?" — the date's label for each reason.
String archiveWhenKey(String reason) => switch (reason) {
  'died' => 'archiveWhenDied',
  'sold' => 'archiveWhenSold',
  'culled' => 'archiveWhenCulled',
  _ => 'archiveWhenOther',
};

/// How an archived sow left, in one line: "Died Nov 3, 2026 · Sick" (+ the
/// note when [withNote]). [fmt] formats a `yyyy-MM-dd` day. Archived before
/// the date was asked: her archive day ("Archived Nov 7, 2026 · Died").
/// Same as Web's `archiveLine`.
String archiveLine(
  BuildContext context,
  Sow sow,
  String Function(String day) fmt, {
  bool withNote = false,
}) {
  final reason = sow.archiveReason;
  final typedWhy = sow.archiveWhy == 'other' && (sow.archiveNote ?? '').isNotEmpty;
  final parts = <String>[
    if (sow.leftOn != null && reason != null)
      '${context.t(reason == 'other' ? 'archiveLeft' : archiveReasonKey(reason))} ${fmt(sow.leftOn!)}'
    else ...[
      if (sow.archivedAt != null)
        context.t('archivedOn', {'date': fmt(dateString(nowInManila(sow.archivedAt)))}),
      if (reason != null) context.t(archiveReasonKey(reason)),
    ],
    // "Other": what was typed instead of the word "Other".
    if (typedWhy)
      sow.archiveNote!
    else if (sow.archiveWhy != null)
      context.t(archiveWhyKey(sow.archiveWhy!)),
    if (withNote && (sow.archiveNote ?? '').isNotEmpty && !typedWhy) sow.archiveNote!,
  ];
  return parts.join(' · ');
}

/// What was picked: why she's leaving, the day she left, what happened
/// (optional) and a note (required for "Other").
typedef ArchiveChoice = ({String reason, String? note, String leftOn, String? why});

/// "Archive this sow?" with "Why is she leaving?" — Archive waits until a
/// reason is picked ("Other" also needs its reason written). Returns the
/// choice, or null when cancelled. [warning]: she's pregnant / waiting for
/// her check (archiving ends it). Same as Web.
Future<ArchiveChoice?> showArchiveSowDialog(
  BuildContext context, {
  String? warning,
  String? initialReason,
  bool hasCaretaker = false,
  String? minDate,
}) {
  return showDialog<ArchiveChoice>(
    context: context,
    animationStyle: dialogAnimation,
    builder: (_) => _ArchiveSowDialog(
      warning: warning,
      initialReason: initialReason,
      hasCaretaker: hasCaretaker,
      minDate: minDate,
    ),
  );
}

class _ArchiveSowDialog extends StatefulWidget {
  const _ArchiveSowDialog({
    this.warning,
    this.initialReason,
    this.hasCaretaker = false,
    this.minDate,
  });

  final String? warning;

  /// The earliest day she can have left (she was added / she farrowed).
  final String? minDate;

  /// She has a caretaker ("What happens" says they stop seeing her).
  final bool hasCaretaker;

  /// Already picked ('died' from a card's "Sow died?").
  final String? initialReason;

  @override
  State<_ArchiveSowDialog> createState() => _ArchiveSowDialogState();
}

class _ArchiveSowDialogState extends State<_ArchiveSowDialog> {
  late String? _reason = widget.initialReason;
  final _note = TextEditingController();
  final _noteFocus = FocusNode();
  // The day she died / was sold / culled / left: today unless earlier.
  String _leftOn = todayString();
  // What happened (Died / Culled), optional.
  String? _why;

  @override
  void dispose() {
    _note.dispose();
    _noteFocus.dispose();
    super.dispose();
  }

  bool get _leftOnOk =>
      _leftOn.compareTo(todayString()) <= 0 &&
      (widget.minDate == null || _leftOn.compareTo(widget.minDate!) >= 0);

  bool get _ready =>
      _reason != null &&
      _leftOnOk &&
      // "Other" — why she's leaving, or what happened — needs it typed.
      ((_reason != 'other' && _why != 'other') || _note.text.trim().isNotEmpty);

  @override
  Widget build(BuildContext context) {
    return Dialog(
      key: const Key('archiveSowDialog'),
      backgroundColor: AppColors.white,
      insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      // The buttons stay in view at the bottom; only the middle scrolls on
      // a short phone.
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Flexible(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(24, 24, 24, 8),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        width: 40,
                        height: 40,
                        alignment: Alignment.center,
                        decoration: const BoxDecoration(
                          color: AppColors.amber100,
                          shape: BoxShape.circle,
                        ),
                        child: const LucideIcon(
                          Lucide.archive,
                          size: 20,
                          color: AppColors.amber600,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              context.t('archiveSowTitle'),
                              style: const TextStyle(
                                fontSize: 16,
                                fontWeight: FontWeight.w600,
                                color: AppColors.neutral900,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              context.t('archiveSowDescription'),
                              style: const TextStyle(
                                fontSize: 14,
                                height: 1.4,
                                color: AppColors.neutral500,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  if (widget.warning != null) ...[
                    const SizedBox(height: 12),
                    Container(
                      key: const Key('archivePregnantWarning'),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 8,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.amber50,
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        widget.warning!,
                        style: const TextStyle(
                          fontSize: 14,
                          height: 1.4,
                          color: AppColors.amber900,
                        ),
                      ),
                    ),
                  ],
                  const SizedBox(height: 16),
                  // Why is she leaving? — kept in her history.
                  Text(
                    context.t('archiveWhyTitle'),
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: AppColors.neutral800,
                    ),
                  ),
                  const SizedBox(height: 8),
                  GridView.count(
                    crossAxisCount: 2,
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    mainAxisSpacing: 8,
                    crossAxisSpacing: 8,
                    childAspectRatio: 3.2,
                    children: [
                      for (final reason in archiveReasons)
                        _ReasonButton(
                          key: Key('archiveReason-$reason'),
                          label: context.t(archiveReasonKey(reason)),
                          selected: _reason == reason,
                          onTap: () => setState(() {
                            _reason = reason;
                            _why = null;
                          }),
                        ),
                    ],
                  ),
                  // The day she died / was sold / culled / left.
                  if (_reason != null) ...[
                    const SizedBox(height: 16),
                    DateField(
                      key: const Key('archiveLeftOn'),
                      label: '${context.t(archiveWhenKey(_reason!))} *',
                      value: _leftOn,
                      minDate: widget.minDate,
                      maxDate: todayString(),
                      onChanged: (v) => setState(() => _leftOn = v),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      context.t('archiveWhenHint'),
                      style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
                    ),
                  ],
                  // Died / Culled: what happened (optional, one tap).
                  if (archiveWhys[_reason] case final whys?) ...[
                    const SizedBox(height: 16),
                    Text.rich(
                      TextSpan(
                        text: context.t(_reason == 'died' ? 'archiveWhyDiedTitle' : 'archiveWhyCulledTitle'),
                        children: [
                          TextSpan(
                            text: ' (${context.t('optional')})',
                            style: const TextStyle(fontWeight: FontWeight.w400, color: AppColors.neutral400),
                          ),
                        ],
                      ),
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: AppColors.neutral800,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        for (final why in whys)
                          _WhyChip(
                            key: Key('archiveWhy-$why'),
                            label: context.t(archiveWhyKey(why)),
                            selected: _why == why,
                            onTap: () {
                              setState(() => _why = _why == why ? null : why);
                              // Other: type what happened (the note below).
                              if (_why == 'other') _noteFocus.requestFocus();
                            },
                          ),
                      ],
                    ),
                  ],
                  // Sold / Culled / Died: a note (optional) — "What happened?
                  // Other": what happened, typed (required).
                  if (_reason != null && _reason != 'other') ...[
                    const SizedBox(height: 16),
                    Text.rich(
                      TextSpan(
                        text: context.t(_why == 'other' ? 'archiveWhyOtherLabel' : 'archiveNoteLabel'),
                        children: [
                          TextSpan(
                            text: _why == 'other' ? ' *' : ' (${context.t('optional')})',
                            style: TextStyle(color: _why == 'other' ? AppColors.red500 : AppColors.neutral400),
                          ),
                        ],
                      ),
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w500,
                        color: AppColors.neutral700,
                      ),
                    ),
                    const SizedBox(height: 6),
                    TextField(
                      key: const Key('archiveNote'),
                      controller: _note,
                      focusNode: _noteFocus,
                      maxLength: 120,
                      textCapitalization: TextCapitalization.sentences,
                      style: const TextStyle(fontSize: 14, color: AppColors.neutral900),
                      decoration: InputDecoration(
                        hintText: context.t(
                          _why == 'other'
                              ? 'archiveWhyOtherPlaceholder'
                              : _reason == 'sold'
                              ? 'archiveNotePlaceholderSold'
                              : 'archiveNotePlaceholder',
                        ),
                        hintStyle: const TextStyle(fontSize: 14, color: AppColors.neutral400),
                        counterText: '',
                        isDense: true,
                        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                      ),
                      onChanged: (_) => setState(() {}),
                    ),
                  ],
                  // Other: why she's leaving, in the farmer's words.
                  if (_reason == 'other') ...[
                    const SizedBox(height: 12),
                    Text(
                      '${context.t('archiveOtherLabel')} *',
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w500,
                        color: AppColors.neutral700,
                      ),
                    ),
                    const SizedBox(height: 6),
                    TextField(
                      key: const Key('archiveNote'),
                      controller: _note,
                      maxLength: 120,
                      minLines: 2,
                      maxLines: 3,
                      autofocus: true,
                      textCapitalization: TextCapitalization.sentences,
                      // Web's size: text-sm, px-3 py-2.5.
                      style: const TextStyle(
                        fontSize: 14,
                        color: AppColors.neutral900,
                      ),
                      decoration: InputDecoration(
                        hintText: context.t('archiveOtherPlaceholder'),
                        hintStyle: const TextStyle(
                          fontSize: 14,
                          color: AppColors.neutral400,
                        ),
                        counterText: '',
                        isDense: true,
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 10,
                        ),
                      ),
                      onChanged: (_) => setState(() {}),
                    ),
                  ],
                  // What happens — and that it can be taken back. Same as Web.
                  if (_reason != null) ...[
                    const SizedBox(height: 16),
                    Container(
                      key: const Key('archiveWhatHappens'),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 8,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.neutral50,
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            context.t('archiveWhatHappens'),
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: AppColors.neutral800,
                            ),
                          ),
                          const SizedBox(height: 4),
                          for (final key in [
                            'archiveWhatPlans',
                            'archiveWhatTasks',
                            if (widget.hasCaretaker) 'archiveWhatCaretaker',
                          ])
                            Text(
                              '•  ${context.t(key)}',
                              style: const TextStyle(
                                fontSize: 12,
                                height: 1.5,
                                color: AppColors.neutral700,
                              ),
                            ),
                          const SizedBox(height: 4),
                          Text(
                            context.t('archiveWhatUndo'),
                            style: const TextStyle(
                              fontSize: 12,
                              height: 1.4,
                              color: AppColors.neutral500,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(24, 12, 24, 24),
            child: Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => Navigator.pop(context),
                    child: Text(context.t('cancel')),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: ElevatedButton(
                    key: const Key('archiveConfirm'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.amber500,
                    ),
                    onPressed: !_ready
                        ? null
                        : () => Navigator.pop(context, (
                            reason: _reason!,
                            note: _note.text.trim().isEmpty ? null : _note.text.trim(),
                            leftOn: _leftOn,
                            why: (archiveWhys[_reason] ?? const []).contains(_why) ? _why : null,
                          )),
                    child: Text(context.t('archive')),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// One "What happened?" choice — a small pill (emerald when picked). Same
/// as Web.
class _WhyChip extends StatelessWidget {
  const _WhyChip({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? AppColors.emerald50 : AppColors.white,
      shape: StadiumBorder(
        side: BorderSide(color: selected ? AppColors.emerald500 : AppColors.neutral200),
      ),
      child: InkWell(
        onTap: onTap,
        customBorder: const StadiumBorder(),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
          child: Text(
            label,
            style: TextStyle(
              fontSize: 14,
              fontWeight: selected ? FontWeight.w600 : FontWeight.w400,
              color: selected ? AppColors.emerald700 : AppColors.neutral700,
            ),
          ),
        ),
      ),
    );
  }
}

class _ReasonButton extends StatelessWidget {
  const _ReasonButton({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? AppColors.amber50 : AppColors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(
          color: selected ? AppColors.amber500 : AppColors.neutral200,
        ),
      ),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Center(
          child: Text(
            label,
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w500,
              color: selected ? AppColors.amber900 : AppColors.neutral700,
            ),
          ),
        ),
      ),
    );
  }
}
