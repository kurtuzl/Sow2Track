import 'package:flutter/material.dart';
import '../core/motion.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/date_utils.dart';
import '../i18n/t.dart';
import '../models/health_assessment.dart';
import '../shared/widgets/lucide_icons.dart';
import '../state/auth_controller.dart';
import 'action_taken.dart';
import 'widgets/assessment_common.dart';

/// Her last check was risky and nothing was written about what was done.
bool needsPreviousActionPrompt(HealthAssessment? previous) =>
    previous != null &&
    previous.riskLevel != 'low' &&
    previous.actionTaken.trim().isEmpty;

/// Before a new health check (same as Web): when her last risky check has
/// nothing written, ask what happened after it — optional, never blocks.
/// Your own check: quick picks + Skip for now / Save and continue (Save only
/// once something is picked or written). Someone else's: it just tells you.
/// Returns false only when it's closed without going on.
Future<bool> askPreviousAction(
  BuildContext context,
  HealthAssessment? previous, {
  required Future<void> Function(String id, String actionTaken) save,

  /// Who's asking (default: the signed-in account).
  String? myUid,
}) async {
  if (!needsPreviousActionPrompt(previous)) return true;
  final p = previous!;
  final mine = (myUid ?? context.read<AuthController>().uid) == p.submittedBy;
  final result = await showModalBottomSheet<bool>(
    context: context,
    sheetAnimationStyle: sheetAnimation,
    isScrollControlled: true,
    backgroundColor: AppColors.white,
    barrierColor: Colors.black.withValues(alpha: 0.5),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => _PreviousActionSheet(previous: p, mine: mine, save: save),
  );
  return result ?? false;
}

class _PreviousActionSheet extends StatefulWidget {
  const _PreviousActionSheet({
    required this.previous,
    required this.mine,
    required this.save,
  });

  final HealthAssessment previous;
  final bool mine;
  final Future<void> Function(String id, String actionTaken) save;

  @override
  State<_PreviousActionSheet> createState() => _PreviousActionSheetState();
}

class _PreviousActionSheetState extends State<_PreviousActionSheet> {
  // Owned here, so it lives until the sheet has fully closed.
  final draft = TextEditingController();
  bool saving = false;

  @override
  void dispose() {
    draft.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final text = draft.text.trim();
    if (text.isEmpty || saving) return;
    setState(() => saving = true);
    try {
      await widget.save(widget.previous.id, text);
    } catch (_) {
      // Not saved: they still go on, and can add it later.
    }
    if (mounted) Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.previous;
    final mine = widget.mine;
    final media = MediaQuery.of(context);
    final buttonShape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(12),
    );
    return Padding(
      key: const Key('previousNoAction'),
      padding: EdgeInsets.only(bottom: media.viewInsets.bottom),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: media.size.height * 0.92),
        child: SafeArea(
          top: false,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Header — the same as the health check sheet's.
              Padding(
                padding: const EdgeInsets.fromLTRB(24, 16, 8, 8),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            context.t('healthAssessmentTitle'),
                            style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w600,
                              color: AppColors.neutral900,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            p.sowNumber,
                            style: const TextStyle(
                              fontSize: 13,
                              color: AppColors.neutral500,
                            ),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      onPressed: () => Navigator.of(context).pop(false),
                      tooltip: context.t('close'),
                      icon: const LucideIcon(
                        Lucide.x,
                        size: 20,
                        color: AppColors.neutral500,
                      ),
                    ),
                  ],
                ),
              ),
              Flexible(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(24, 8, 24, 16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      // Her last check: whose, when, its result — nothing written.
                      Container(
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: AppColors.amber50,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: AppColors.amber200),
                        ),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const LucideIcon(
                              Lucide.triangleAlert,
                              size: 20,
                              color: AppColors.amber600,
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    mine
                                        ? context.t('prevNoActionYours', {
                                            'date': formatDate(
                                              p.assessmentDate,
                                            ),
                                          })
                                        : context.t('prevNoActionTheirs', {
                                            'name': p.submittedByName,
                                            'date': formatDate(
                                              p.assessmentDate,
                                            ),
                                          }),
                                    style: const TextStyle(
                                      fontSize: 15,
                                      fontWeight: FontWeight.w600,
                                      color: AppColors.amber900,
                                    ),
                                  ),
                                  const SizedBox(height: 8),
                                  RiskBadge(riskLevel: p.riskLevel),
                                  const SizedBox(height: 8),
                                  Text(
                                    context.t('prevNoActionNothing'),
                                    style: const TextStyle(
                                      fontSize: 13,
                                      height: 1.4,
                                      color: AppColors.amber800,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                      if (mine) ...[
                        const SizedBox(height: 20),
                        Text(
                          context.t('prevNoActionAsk'),
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: AppColors.neutral800,
                          ),
                        ),
                        const SizedBox(height: 10),
                        ActionPicksAndNote(controller: draft, enabled: !saving),
                      ],
                    ],
                  ),
                ),
              ),
              // Two even buttons along the bottom.
              Padding(
                padding: const EdgeInsets.fromLTRB(24, 4, 24, 16),
                child: mine
                    ? Row(
                        children: [
                          Expanded(
                            child: OutlinedButton(
                              key: const Key('previousSkip'),
                              onPressed: saving
                                  ? null
                                  : () => Navigator.of(context).pop(true),
                              style: OutlinedButton.styleFrom(
                                minimumSize: const Size.fromHeight(48),
                                shape: buttonShape,
                                foregroundColor: AppColors.neutral700,
                                side: const BorderSide(
                                  color: AppColors.neutral300,
                                ),
                              ),
                              child: Text(context.t('prevNoActionSkip')),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            // Nothing picked or written yet: nothing to save.
                            child: ValueListenableBuilder<TextEditingValue>(
                              valueListenable: draft,
                              builder: (context, value, _) => FilledButton(
                                key: const Key('previousSave'),
                                onPressed: saving || value.text.trim().isEmpty
                                    ? null
                                    : _save,
                                style: FilledButton.styleFrom(
                                  minimumSize: const Size.fromHeight(48),
                                  shape: buttonShape,
                                  backgroundColor: AppColors.emerald600,
                                  disabledBackgroundColor: AppColors.neutral200,
                                  disabledForegroundColor: AppColors.neutral500,
                                ),
                                child: Text(context.t('prevNoActionSave')),
                              ),
                            ),
                          ),
                        ],
                      )
                    : FilledButton(
                        key: const Key('previousContinue'),
                        onPressed: () => Navigator.of(context).pop(true),
                        style: FilledButton.styleFrom(
                          minimumSize: const Size.fromHeight(48),
                          shape: buttonShape,
                          backgroundColor: AppColors.emerald600,
                        ),
                        child: Text(context.t('prevNoActionContinue')),
                      ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
