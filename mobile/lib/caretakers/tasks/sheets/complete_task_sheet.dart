import 'package:flutter/material.dart';

import '../../../core/app_colors.dart';
import '../../../i18n/t.dart';
import '../../../shared/widgets/app_bottom_sheet.dart';
import '../../../shared/widgets/primary_button.dart';

/// Caretaker completion flow — Figma `Tasks.tsx`'s "Complete Task" bottom
/// sheet: an optional multi-line notes field, then Cancel / "Mark as
/// Complete". Returns the trimmed notes (possibly empty) on confirm, or null
/// when cancelled — the caller distinguishes "confirmed with no notes" from
/// "cancelled" by null-ness.
Future<String?> openCompleteTaskSheet(BuildContext context) {
  return showAppBottomSheet<String?>(
    context,
    title: context.tRead('completeTaskTitle'),
    child: const _CompleteTaskForm(),
  );
}

class _CompleteTaskForm extends StatefulWidget {
  const _CompleteTaskForm();

  @override
  State<_CompleteTaskForm> createState() => _CompleteTaskFormState();
}

class _CompleteTaskFormState extends State<_CompleteTaskForm> {
  final _notes = TextEditingController();

  @override
  void dispose() {
    _notes.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          context.t('completionNotesPrompt'),
          style: const TextStyle(fontSize: 14, color: AppColors.neutral600),
        ),
        const SizedBox(height: 16),
        Text(
          context.t('completionNotesLabel'),
          style: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w500,
            color: AppColors.neutral700,
          ),
        ),
        const SizedBox(height: 6),
        TextField(
          controller: _notes,
          maxLines: 4,
          decoration: InputDecoration(hintText: context.t('completionNotesHint')),
        ),
        const SizedBox(height: 20),
        Row(
          children: [
            Expanded(
              child: OutlinedButton(
                onPressed: () => Navigator.of(context).pop(),
                child: Text(context.t('cancel')),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: PrimaryButton(
                label: context.t('markAsComplete'),
                onPressed: () => Navigator.of(context).pop(_notes.text.trim()),
              ),
            ),
          ],
        ),
      ],
    );
  }
}
