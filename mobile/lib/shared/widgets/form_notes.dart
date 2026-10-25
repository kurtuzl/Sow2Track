import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import 'lucide_icons.dart';

// Early warnings: shown on the form as soon as something is picked or typed,
// so a button never fails with a surprise. Red = not allowed (the button
// waits), amber = unusual (it still asks once), grey = good to know, soft
// blue with an ⓘ = helpful guidance. Same as Web's FormNotes.

enum NoteTone { error, warn, info, tip }

class FieldNote extends StatelessWidget {
  const FieldNote({
    super.key,
    required this.tone,
    required this.text,
    this.child,
  });

  final NoteTone tone;
  final String text;

  /// Shown under the text (e.g. a small table).
  final Widget? child;

  @override
  Widget build(BuildContext context) {
    final (bg, border, fg) = switch (tone) {
      NoteTone.error => (AppColors.red50, AppColors.red200, AppColors.red700),
      NoteTone.warn => (
        AppColors.amber50,
        AppColors.amber200,
        AppColors.amber700,
      ),
      NoteTone.info => (
        AppColors.neutral50,
        AppColors.neutral200,
        AppColors.neutral600,
      ),
      NoteTone.tip => (AppColors.blue50, AppColors.blue200, AppColors.blue700),
    };
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: border),
      ),
      child: tone == NoteTone.tip
          ? Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Padding(
                  padding: EdgeInsets.only(top: 1),
                  child: LucideIcon(
                    Lucide.info,
                    size: 16,
                    color: AppColors.blue600,
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: child == null
                      ? Text(
                          text,
                          style: TextStyle(
                            fontSize: 13,
                            color: fg,
                            height: 1.35,
                          ),
                        )
                      : Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            if (text.isNotEmpty)
                              Text(
                                text,
                                style: TextStyle(
                                  fontSize: 13,
                                  color: fg,
                                  height: 1.35,
                                ),
                              ),
                            child!,
                          ],
                        ),
                ),
              ],
            )
          : Text(text, style: TextStyle(fontSize: 13, color: fg, height: 1.35)),
    );
  }
}

/// "Still needed: Sow ID, Breed" above a Save button, until they're filled.
/// After Save was pressed ([tried]) it turns red: "Fix the fields in red".
class StillNeeded extends StatelessWidget {
  const StillNeeded({super.key, required this.items, this.tried = false});

  final List<String> items;
  final bool tried;

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Text(
        context.t(tried ? 'fixFieldsInRed' : 'stillNeeded', {
          'items': items.join(', '),
        }),
        key: const Key('stillNeeded'),
        textAlign: TextAlign.center,
        style: TextStyle(
          fontSize: 12,
          color: tried ? AppColors.red600 : AppColors.neutral500,
          fontWeight: tried ? FontWeight.w500 : FontWeight.w400,
        ),
      ),
    );
  }
}

/// The reason under a field that needs fixing (same look as a text box's
/// red message). Nothing when [error] is null.
class FieldError extends StatelessWidget {
  const FieldError(this.error, {super.key});

  final String? error;

  @override
  Widget build(BuildContext context) {
    final e = error;
    if (e == null || e.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 6),
      child: Text(
        e,
        key: const Key('fieldError'),
        style: const TextStyle(fontSize: 12, color: AppColors.red600),
      ),
    );
  }
}

/// Marks a picker (not a text box) that needs fixing, so [goToFirstProblem]
/// can find it.
class ProblemSpot extends StatelessWidget {
  const ProblemSpot({super.key, required this.on, required this.child});

  final bool on;
  final Widget child;

  @override
  Widget build(BuildContext context) => child;
}

/// After Save found something to fix: scrolls to the first red field (a
/// text box with its message, or a [ProblemSpot] that's on).
void goToFirstProblem(BuildContext formContext) {
  WidgetsBinding.instance.addPostFrameCallback((_) {
    if (!formContext.mounted) return;
    Element? found;
    void visit(Element e) {
      if (found != null) return;
      final widget = e.widget;
      if (widget is ProblemSpot && widget.on) {
        found = e;
        return;
      }
      if (e is StatefulElement &&
          e.state is FormFieldState &&
          (e.state as FormFieldState).hasError) {
        found = e;
        return;
      }
      e.visitChildren(visit);
    }

    (formContext as Element).visitChildren(visit);
    final target = found;
    if (target != null) {
      Scrollable.ensureVisible(
        target,
        duration: const Duration(milliseconds: 300),
        alignment: 0.2,
      );
    }
  });
}
