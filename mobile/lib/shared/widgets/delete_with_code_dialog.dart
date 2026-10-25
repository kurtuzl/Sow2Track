import 'package:flutter/material.dart';

import '../../core/motion.dart';

import '../../core/app_colors.dart';
import '../../core/confirmation_code.dart';
import '../../i18n/t.dart';
import 'lucide_icons.dart';

/// What the Owner chose in [showDeleteWithCodeDialog].
enum DeleteChoice { cancel, delete, archiveInstead }

/// A permanent delete of something with records (a sow, a boar, a cycle):
/// says exactly what will be erased, offers Archive instead, and asks for a
/// typed code before Delete works — same as Delete Farm, and Web's
/// `DeleteWithCodeModal`.
Future<DeleteChoice> showDeleteWithCodeDialog(
  BuildContext context, {
  required String title,
  List<String> summary = const [],
  String? intro,
  List<String> items = const [],
  List<String> notes = const [],
  required String hint,
  bool canArchiveInstead = false,

  /// Another "instead" (e.g. "Pregnancy lost instead") — same amber button.
  String? insteadLabel,
  LucideGlyph insteadIcon = Lucide.archive,
}) async {
  final choice = await showDialog<DeleteChoice>(
    context: context,
    animationStyle: dialogAnimation,
    builder: (_) => _DeleteWithCodeDialog(
      title: title,
      summary: summary,
      intro: intro,
      items: items,
      notes: notes,
      hint: hint,
      canArchiveInstead: canArchiveInstead,
      insteadLabel: insteadLabel,
      insteadIcon: insteadIcon,
    ),
  );
  return choice ?? DeleteChoice.cancel;
}

class _DeleteWithCodeDialog extends StatefulWidget {
  const _DeleteWithCodeDialog({
    required this.title,
    this.summary = const [],
    required this.intro,
    required this.items,
    required this.notes,
    required this.hint,
    required this.canArchiveInstead,
    this.insteadLabel,
    this.insteadIcon = Lucide.archive,
  });

  final String title;
  final String? intro;
  final List<String> items;
  final List<String> notes;
  final String hint;
  final bool canArchiveInstead;
  final List<String> summary;
  final String? insteadLabel;
  final LucideGlyph insteadIcon;

  @override
  State<_DeleteWithCodeDialog> createState() => _DeleteWithCodeDialogState();
}

class _DeleteWithCodeDialogState extends State<_DeleteWithCodeDialog> {
  late final String _code = generateConfirmationCode();
  final _controller = TextEditingController();

  @override
  void initState() {
    super.initState();
    _controller.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  bool get _matches => _controller.text.trim().toUpperCase() == _code;

  @override
  Widget build(BuildContext context) {
    return Dialog(
      key: const Key('deleteWithCode'),
      backgroundColor: AppColors.white,
      insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      // The buttons at the bottom always stay in view; only the middle
      // scrolls on a short screen. Same as Web.
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Flexible(
            child: SingleChildScrollView(
              key: const Key('deleteWithCodeBody'),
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
                          color: AppColors.red100,
                          shape: BoxShape.circle,
                        ),
                        child: const LucideIcon(
                          Lucide.trash2,
                          size: 20,
                          color: AppColors.red600,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              widget.title,
                              style: const TextStyle(
                                fontSize: 16,
                                fontWeight: FontWeight.w600,
                                color: AppColors.neutral900,
                              ),
                            ),
                            if (widget.summary.isNotEmpty)
                              DeleteSummary(lines: widget.summary),
                            if (widget.intro != null) ...[
                              const SizedBox(height: 4),
                              Text(
                                widget.intro!,
                                style: const TextStyle(
                                  fontSize: 14,
                                  color: AppColors.neutral600,
                                ),
                              ),
                            ],
                            for (final line in widget.items)
                              Padding(
                                padding: const EdgeInsets.only(top: 4),
                                child: Text(
                                  '•  $line',
                                  key: const Key('deleteItem'),
                                  style: const TextStyle(
                                    fontSize: 14,
                                    fontWeight: FontWeight.w500,
                                    color: AppColors.neutral800,
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  for (final note in widget.notes) ...[
                    const SizedBox(height: 12),
                    Container(
                      // One key per note (two notes with one key crashed the list).
                      key: Key(
                        note == widget.notes.first
                            ? 'deleteNote'
                            : 'deleteNote-${widget.notes.indexOf(note)}',
                      ),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AppColors.amber50,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: AppColors.amber200),
                      ),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const LucideIcon(
                            Lucide.triangleAlert,
                            size: 16,
                            color: AppColors.amber700,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              note,
                              style: const TextStyle(
                                fontSize: 13,
                                color: AppColors.amber700,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                  const SizedBox(height: 12),
                  Text(
                    widget.hint,
                    style: const TextStyle(
                      fontSize: 13,
                      height: 1.4,
                      color: AppColors.neutral500,
                    ),
                  ),
                  const SizedBox(height: 16),
                  Container(
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: AppColors.neutral50,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          context.t('deleteTypeCodePrompt'),
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: AppColors.neutral700,
                          ),
                        ),
                        const SizedBox(height: 10),
                        Container(
                          width: double.infinity,
                          padding: const EdgeInsets.symmetric(vertical: 10),
                          decoration: BoxDecoration(
                            color: AppColors.white,
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: AppColors.neutral300),
                          ),
                          child: Text(
                            _code,
                            key: const Key('deleteCode'),
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                              fontSize: 22,
                              fontWeight: FontWeight.w700,
                              letterSpacing: 6,
                              color: AppColors.neutral900,
                            ),
                          ),
                        ),
                        const SizedBox(height: 10),
                        TextField(
                          key: const Key('deleteCodeInput'),
                          controller: _controller,
                          textAlign: TextAlign.center,
                          textCapitalization: TextCapitalization.characters,
                          autocorrect: false,
                          style: const TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w600,
                            letterSpacing: 3,
                          ),
                          decoration: InputDecoration(
                            hintText: context.t('enterCodePlaceholder'),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          Container(
            key: const Key('deleteWithCodeFooter'),
            padding: const EdgeInsets.fromLTRB(24, 12, 24, 24),
            decoration: const BoxDecoration(
              border: Border(top: BorderSide(color: AppColors.neutral100)),
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(
                        onPressed: () =>
                            Navigator.pop(context, DeleteChoice.cancel),
                        child: Text(context.t('cancel')),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: ElevatedButton(
                        key: const Key('deleteWithCodeConfirm'),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.red600,
                        ),
                        onPressed: _matches
                            ? () => Navigator.pop(context, DeleteChoice.delete)
                            : null,
                        child: Text(context.t('deleteForever')),
                      ),
                    ),
                  ],
                ),
                if (widget.canArchiveInstead) ...[
                  const SizedBox(height: 8),
                  OutlinedButton.icon(
                    key: const Key('archiveInstead'),
                    onPressed: () =>
                        Navigator.pop(context, DeleteChoice.archiveInstead),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.amber700,
                      backgroundColor: AppColors.amber50,
                      side: const BorderSide(color: AppColors.amber200),
                    ),
                    icon: LucideIcon(widget.insteadIcon, size: 16),
                    label: Text(
                      widget.insteadLabel ?? context.t('archiveInstead'),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Which one is being deleted — the same top lines on the quick "Delete?"
/// and the warning + code popups (first line bold). Same as Web.
class DeleteSummary extends StatelessWidget {
  const DeleteSummary({super.key, required this.lines});

  final List<String> lines;

  @override
  Widget build(BuildContext context) {
    return Padding(
      key: const Key('deleteSummary'),
      padding: const EdgeInsets.only(top: 4, bottom: 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (var i = 0; i < lines.length; i++)
            Text(
              lines[i],
              style: TextStyle(
                fontSize: 14,
                height: 1.4,
                fontWeight: i == 0 ? FontWeight.w600 : FontWeight.w400,
                color: i == 0 ? AppColors.neutral900 : AppColors.neutral600,
              ),
            ),
        ],
      ),
    );
  }
}
