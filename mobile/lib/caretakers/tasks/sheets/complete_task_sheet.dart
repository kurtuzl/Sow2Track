import 'package:flutter/material.dart';

import '../../../core/app_colors.dart';
import '../../../core/errors.dart';
import '../../../models/task.dart';
import '../../../shared/widgets/snack.dart';
import '../../../state/my_task_controller.dart';
import '../../../i18n/t.dart';
import '../../../shared/widgets/app_bottom_sheet.dart';
import '../../../shared/widgets/primary_button.dart';

/// "Add a note" — opened from "Task done · Add a note" after a caretaker
/// finishes a task (finishing is one tap; a note is never required). Returns
/// the trimmed note on Save, or null when cancelled.
Future<String?> openTaskNoteSheet(BuildContext context) {
  return showAppBottomSheet<String?>(
    context,
    title: context.tRead('taskNoteTitle'),
    child: const _TaskNoteForm(),
  );
}

class _TaskNoteForm extends StatefulWidget {
  const _TaskNoteForm();

  @override
  State<_TaskNoteForm> createState() => _TaskNoteFormState();
}

class _TaskNoteFormState extends State<_TaskNoteForm> {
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
          context.t('taskNotePrompt'),
          style: const TextStyle(fontSize: 14, color: AppColors.neutral600),
        ),
        const SizedBox(height: 12),
        TextField(
          key: const Key('taskNoteField'),
          controller: _notes,
          autofocus: true,
          maxLines: 4,
          maxLength: 1000,
          decoration: InputDecoration(hintText: context.t('taskNoteHint')),
        ),
        const SizedBox(height: 12),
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
              child: ValueListenableBuilder<TextEditingValue>(
                valueListenable: _notes,
                builder: (context, value, _) => PrimaryButton(
                  key: const Key('taskNoteSave'),
                  label: context.t('taskNoteSave'),
                  onPressed: value.text.trim().isEmpty
                      ? null
                      : () => Navigator.of(context).pop(_notes.text.trim()),
                ),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

/// After a caretaker finishes a task (one tap): "Task done" — or, for a
/// planned vaccine / medicine, that it's done on Vaccination & Care too —
/// with "Add a note" for a few seconds.
void showTaskDone(BuildContext context, MyTaskController c, Task task) {
  final plan = task.isVaccinationRecordTask ? task.vaccinationRecord?.name : null;
  showSnack(
    context,
    plan != null
        ? context.tRead('taskDoneAlsoPlan', {'name': plan})
        : context.tRead('taskCompletedMessage'),
    actionLabel: context.tRead('taskDoneAddNote'),
    onAction: () async {
      if (!context.mounted) return;
      final note = await openTaskNoteSheet(context);
      if (note == null || !context.mounted) return;
      try {
        await c.saveNote(task.id, note);
        if (context.mounted) showSnack(context, context.tRead('taskNoteSaved'));
      } catch (error) {
        if (context.mounted) showSnack(context, describeError(error), isError: true);
      }
    },
  );
}
