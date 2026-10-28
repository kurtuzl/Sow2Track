import 'package:flutter/material.dart';

import '../../core/motion.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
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

/// What was picked: why she's leaving, and — for "Other" — why, typed.
typedef ArchiveChoice = ({String reason, String? note});

/// "Archive this sow?" with "Why is she leaving?" — Archive waits until a
/// reason is picked ("Other" also needs its reason written). Returns the
/// choice, or null when cancelled. [warning]: she's pregnant / waiting for
/// her check (archiving ends it). Same as Web.
Future<ArchiveChoice?> showArchiveSowDialog(
  BuildContext context, {
  String? warning,
  String? initialReason,
  bool hasCaretaker = false,
}) {
  return showDialog<ArchiveChoice>(
    context: context,
    animationStyle: dialogAnimation,
    builder: (_) => _ArchiveSowDialog(
      warning: warning,
      initialReason: initialReason,
      hasCaretaker: hasCaretaker,
    ),
  );
}

class _ArchiveSowDialog extends StatefulWidget {
  const _ArchiveSowDialog({
    this.warning,
    this.initialReason,
    this.hasCaretaker = false,
  });

  final String? warning;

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

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  bool get _ready =>
      _reason != null && (_reason != 'other' || _note.text.trim().isNotEmpty);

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
                          onTap: () => setState(() => _reason = reason),
                        ),
                    ],
                  ),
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
                            note: _reason == 'other' ? _note.text.trim() : null,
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
