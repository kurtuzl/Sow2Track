import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/assessment.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/assessment_history.dart';
import '../../models/assessment_recheck.dart';
import '../../models/health_assessment.dart';
import '../../shared/widgets/snack.dart';
import '../../state/auth_controller.dart';
import '../action_taken.dart';
import '../assessed_by.dart';
import '../assessment_display.dart';
import '../assessment_trend.dart';
import 'assessment_audit_info.dart';
import 'assessment_common.dart';
import 'schedule_recheck.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Figma Make `AssessmentViewModal`, shared by the Owner and Caretaker sheets
/// (they differ only in their endpoints), written for clarity: the sow with
/// her result (kept in the header), the result card (with how it compares
/// with her last check), Signs noticed, the app's Suggested next step, then
/// the Follow-up as a checklist — "What was done?" (Action Taken) and "Check
/// her again" (Schedule recheck) — notes, photos and the task it completed.
/// Same as Web.
class AssessmentViewBody extends StatefulWidget {
  const AssessmentViewBody({
    super.key,
    required this.assessment,
    required this.saveAction,
    required this.loadHistory,
    required this.viewer,
    this.loadSowHistory,
    this.footer,
    this.banner,
    this.recheck,
  });

  final HealthAssessment assessment;

  /// Saves Action Taken (Owner or Caretaker endpoint) → the updated record.
  final Future<HealthAssessment> Function(String id, String actionTaken) saveAction;

  /// Her cycle's Condition History (Owner or Caretaker endpoint): the
  /// previous assessment to compare with, and this one's task.
  final Future<List<AssessmentHistoryEntry>> Function(String breedingId) loadHistory;

  /// A never-bred sow's (Open-stage) assessments — they have no cycle.
  final Future<List<AssessmentHistoryEntry>> Function(String sowId)? loadSowHistory;
  final HistoryViewer viewer;

  /// Schedule recheck (Owner or Caretaker endpoint); null hides it.
  final RecheckActions? recheck;

  /// Shown after everything (the result screen's View History / Done).
  final Widget? footer;

  /// Shown above the result (the Caretaker's "Task Completed" banner).
  final Widget? banner;

  @override
  State<AssessmentViewBody> createState() => _AssessmentViewBodyState();
}

class _AssessmentViewBodyState extends State<AssessmentViewBody> {
  late HealthAssessment _assessment = widget.assessment;
  // Action Taken is a follow-up: shown as "Not recorded yet" + "Add Action
  // Taken" until someone records it — never an open field by default.
  bool _editingAction = false;
  // Its own scroll, always from the top — never the form's leftover
  // position (both sat on the sheet's shared scroll before, so a long form
  // scrolled to Submit could leave the result scrolled past its content).
  final ScrollController _scroll = ScrollController(keepScrollOffset: false);
  late final TextEditingController _actionDraft =
      TextEditingController(text: widget.assessment.actionTaken);
  bool _saving = false;
  List<AssessmentHistoryEntry> _history = const [];
  // "Check her again" — reported by ScheduleRecheck once it knows.
  bool _recheckAvailable = false;
  bool _recheckScheduled = false;

  @override
  void initState() {
    super.initState();
    _loadHistory();
  }

  Future<void> _loadHistory() async {
    try {
      final a = widget.assessment;
      final load = a.breedingId.isNotEmpty ? widget.loadHistory(a.breedingId) : widget.loadSowHistory?.call(a.sowId);
      if (load == null) return;
      final history = await load;
      if (mounted) setState(() => _history = history);
    } catch (_) {
      // Context only — the assessment itself still shows.
    }
  }

  @override
  void dispose() {
    _scroll.dispose();
    _actionDraft.dispose();
    super.dispose();
  }

  void _startEditAction() => setState(() => _editingAction = true);

  void _cancelEditAction() {
    setState(() {
      _actionDraft.text = _assessment.actionTaken;
      _editingAction = false;
    });
  }

  Future<void> _saveAction() async {
    final text = _actionDraft.text.trim();
    if (text.isEmpty || _saving) return;
    setState(() => _saving = true);
    try {
      final updated = await widget.saveAction(_assessment.id, text);
      if (!mounted) return;
      setState(() {
        _assessment = updated;
        _saving = false;
        _editingAction = false;
      });
      showSnack(context, context.tRead('actionRecorded'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    // The original's fields (a saved Action Taken may come back partial).
    final a = widget.assessment;
    final cfg = riskStyle(a.riskLevel);
    final comparison = compareWithPrevious(a, _history);
    final signs = assessmentSigns(context, a);
    final taskEntry = a.taskId == null
        ? null
        : _history.where((e) => e.assessment.id == a.id && e.task != null).firstOrNull;
    final at = a.createdAt?.toLocal();
    final when = [
      '${formatDate(a.assessmentDate)}${at == null ? '' : ', ${DateFormat('h:mm a').format(at)}'}',
      assessmentDayText(context, a),
    ].join(' · ');

    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: media.size.height * 0.92),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          // The sow + close, always reachable while the content scrolls.
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 12, 8, 8),
            child: Row(
              children: [
                Flexible(
                  child: Text(
                    a.sowNumber,
                    key: const Key('assessmentSow'),
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AppColors.neutral900),
                  ),
                ),
                const SizedBox(width: 8),
                // The result stays visible while the content scrolls.
                Container(
                  key: const Key('assessmentHeaderResult'),
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: cfg.bg,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: cfg.border),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      LucideIcon(cfg.icon, size: 13, color: cfg.text),
                      const SizedBox(width: 4),
                      Text(
                        context.t(cfg.labelKey),
                        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: cfg.text),
                      ),
                    ],
                  ),
                ),
                const Spacer(),
                IconButton(
                  onPressed: () => Navigator.of(context).pop(),
                  tooltip: context.t('close'),
                  visualDensity: VisualDensity.compact,
                  icon: const LucideIcon(Lucide.x, size: 20, color: AppColors.neutral500),
                ),
              ],
            ),
          ),
          Flexible(
            child: SingleChildScrollView(
              key: const Key('assessmentResultScroll'),
              controller: _scroll,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (widget.banner != null)
                    Padding(padding: const EdgeInsets.fromLTRB(20, 0, 20, 16), child: widget.banner),
                  // The result — the headline.
                  Container(
                    margin: const EdgeInsets.fromLTRB(20, 0, 20, 20),
                    padding: const EdgeInsets.all(20),
                    decoration: BoxDecoration(
                      color: cfg.headerBg,
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Container(
                              width: 44,
                              height: 44,
                              alignment: Alignment.center,
                              decoration: BoxDecoration(
                                color: AppColors.white.withValues(alpha: 0.2),
                                shape: BoxShape.circle,
                              ),
                              child: LucideIcon(cfg.icon, size: 24, color: AppColors.white),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Text(
                                context.t(cfg.labelKey),
                                style: const TextStyle(
                                  fontSize: 20,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.white,
                                ),
                              ),
                            ),
                          ],
                        ),
                        // Why this result: the answers it's based on (not advice).
                        const SizedBox(height: 8),
                        Text(
                          signs.isNotEmpty
                              ? context.t('resultBasedOn', {
                                  'signs': [for (final s in signs) signText(context, s)].join(' · '),
                                })
                              : context.t('resultBasedOnNone'),
                          key: const Key('assessmentWhy'),
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w500,
                            color: AppColors.white.withValues(alpha: 0.9),
                          ),
                        ),
                        const SizedBox(height: 12),
                        _heroMeta(const Key('assessmentWhen'), Lucide.calendar, when),
                        const SizedBox(height: 4),
                        _heroMeta(
                          const Key('assessedBy'),
                          Lucide.user,
                          '${context.t('assessedByLabel')}: ${assessedByText(context, a)}',
                        ),
                        if (a.notImproving) ...[
                          const SizedBox(height: 12),
                          Container(
                            key: const Key('assessmentNotImproving'),
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                            decoration: BoxDecoration(
                              color: AppColors.white.withValues(alpha: 0.9),
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const LucideIcon(Lucide.trendingDown, size: 14, color: AppColors.red700),
                                const SizedBox(width: 4),
                                Text(
                                  context.t('notImprovingBadge'),
                                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.red700),
                                ),
                              ],
                            ),
                          ),
                        ],
                        if (comparison != null) ...[
                          const SizedBox(height: 12),
                          _trend(comparison.trend, comparison.previous),
                        ],
                      ],
                    ),
                  ),
                  Padding(
                    padding: EdgeInsets.fromLTRB(20, 0, 20, 24 + media.padding.bottom),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        AssessmentSectionLabel(
                          signs.isEmpty
                              ? context.t('signsNoticedLabel')
                              : '${context.t('signsNoticedLabel')} (${signs.length})',
                          uppercase: true,
                        ),
                        const SizedBox(height: 8),
                        if (signs.isNotEmpty)
                          RiskIndicators(
                            riskLevel: a.riskLevel,
                            indicators: [for (final sign in signs) signText(context, sign)],
                            compact: true,
                          )
                        else
                          Row(
                            key: const Key('noRiskIndicators'),
                            children: [
                              const LucideIcon(Lucide.circleCheck, size: 16, color: AppColors.emerald700),
                              const SizedBox(width: 8),
                              Text(
                                context.t('signsNoticedNone'),
                                style: const TextStyle(fontSize: 14, color: AppColors.emerald700),
                              ),
                            ],
                          ),
                        const SizedBox(height: 20),
                        _followUpBlock(),
                        if (a.notes.trim().isNotEmpty) ...[
                          const SizedBox(height: 20),
                          AssessmentSectionLabel(context.t('notes'), uppercase: true),
                          const SizedBox(height: 8),
                          Container(
                            width: double.infinity,
                            padding: const EdgeInsets.all(16),
                            decoration: BoxDecoration(
                              color: AppColors.neutral50,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: AppColors.neutral200),
                            ),
                            child: Text(
                              a.notes.trim(),
                              style: const TextStyle(fontSize: 14, height: 1.5, color: AppColors.neutral700),
                            ),
                          ),
                        ],
                        if (a.photosTotal > 0) ...[
                          const SizedBox(height: 20),
                          AssessmentSectionLabel(
                              context.t('photosCountParen', {'n': a.photosTotal}),
                              uppercase: true),
                          const SizedBox(height: 8),
                          LazyAssessmentPhotoGrid(assessment: a),
                        ],
                        // The task it completed — background detail, last.
                        if (taskEntry != null) ...[
                          const SizedBox(height: 20),
                          AssessmentFromTaskLine(
                            entry: taskEntry,
                            viewer: widget.viewer,
                            viewerUid: context.read<AuthController?>()?.uid,
                          ),
                        ],
                        if (widget.footer != null) ...[
                          const SizedBox(height: 24),
                          widget.footer!,
                        ],
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _trend(AssessmentTrend trend, HealthAssessment previous) {
    final (icon, key) = switch (trend) {
      AssessmentTrend.better => (Lucide.trendingUp, 'trendBetter'),
      AssessmentTrend.same => (Lucide.moveRight, 'trendSame'),
      AssessmentTrend.worse => (Lucide.trendingDown, 'trendWorse'),
    };
    final prev = context.t('trendLastCheck', {
      'result': context.t(riskStyle(previous.riskLevel).labelKey),
      'date': formatDate(previous.assessmentDate),
    });
    return Container(
      key: const Key('assessmentTrend'),
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: Colors.black.withValues(alpha: 0.15),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.only(top: 1),
            child: LucideIcon(icon, size: 16, color: AppColors.white),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  context.t(key),
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.white),
                ),
                const SizedBox(height: 2),
                Text(prev, style: const TextStyle(fontSize: 12, color: AppColors.white)),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _label(String key) => Text(
        context.t(key).toUpperCase(),
        style: const TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w600,
          color: AppColors.neutral500,
          letterSpacing: 0.4,
        ),
      );

  Widget _editButton() => _smallAction(
        key: const Key('editAction'),
        icon: Lucide.pencil,
        label: context.t('edit'),
      );

  /// The follow-up's one button style (Record action / Edit).
  Widget _smallAction({required Key key, required LucideGlyph icon, required String label}) =>
      OutlinedButton.icon(
        key: key,
        onPressed: _startEditAction,
        icon: LucideIcon(icon, size: 14),
        label: Text(label),
        style: OutlinedButton.styleFrom(
          foregroundColor: AppColors.emerald700,
          backgroundColor: AppColors.white,
          side: const BorderSide(color: AppColors.emerald200),
          minimumSize: const Size(0, 32),
          padding: const EdgeInsets.symmetric(horizontal: 10),
          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
          visualDensity: VisualDensity.compact,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
          textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
        ),
      );

  /// "What was done" — the Owner can change any; a caretaker only writes
  /// it when it's empty, or changes their own (the server checks too).
  bool get _canEditAction {
    if (widget.viewer != HistoryViewer.caretaker) return true;
    final a = _assessment;
    if (a.actionTaken.trim().isEmpty) return true;
    final uid = context.read<AuthController?>()?.uid;
    return uid != null && a.actionTakenByUid == uid;
  }

  /// Action Taken + Schedule recheck. Normal with nothing recorded: just an
  /// optional "Add a note" link.
  Widget _followUpBlock() {
    final a = _assessment;
    final isNormal = widget.assessment.riskLevel == HealthAssessment.riskLow;
    final hasAction = a.actionTaken.isNotEmpty;
    final canEdit = _canEditAction;
    if (isNormal && !_editingAction && !hasAction) {
      if (!canEdit) return const SizedBox.shrink();
      return Row(
        children: [
          Expanded(child: _label('actionTaken')),
          TextButton.icon(
            key: const Key('addActionNote'),
            onPressed: _startEditAction,
            style: TextButton.styleFrom(foregroundColor: AppColors.emerald700),
            icon: const LucideIcon(Lucide.plus, size: 16),
            label: Text(
              context.t('addActionNote'),
              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
            ),
          ),
        ],
      );
    }

    // Normal with something recorded: the plain Action Taken card.
    if (isNormal) {
      return Container(
        width: double.infinity,
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: AppColors.neutral50,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.neutral200),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Expanded(child: _label('actionTaken')),
                if (!_editingAction && hasAction && canEdit) _editButton(),
              ],
            ),
            const SizedBox(height: 10),
            if (_editingAction) ..._editor() else ..._savedAction(a),
          ],
        ),
      );
    }

    // A checklist: what was done, and when she'll be checked again.
    final recheck = widget.recheck;
    final recheckAvailable = recheck != null && _recheckAvailable;
    // Owner: the next check is planned from her card — shown read-only, not
    // a to-do here.
    final readOnlyNext = recheck?.planFromCard ?? false;
    final total = recheckAvailable && !readOnlyNext ? 2 : 1;
    // "Nothing yet" is written down, but not done.
    final actionDone = hasAction && !isNothingYetAction(context, a.actionTaken);
    final done = (actionDone ? 1 : 0) + (recheckAvailable && !readOnlyNext && _recheckScheduled ? 1 : 0);
    final complete = done == total;

    return Container(
      key: const Key('assessmentFollowUp'),
      width: double.infinity,
      decoration: BoxDecoration(
        color: complete ? AppColors.white : AppColors.amber50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: complete ? AppColors.neutral200 : AppColors.amber200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
            child: Row(
              children: [
                Expanded(child: _label('followUpLabel')),
                if (total > 1)
                  Text(
                    context.t('followUpProgress', {'done': done, 'total': total}),
                    key: const Key('followUpProgress'),
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: complete ? AppColors.emerald700 : AppColors.amber700,
                    ),
                  ),
              ],
            ),
          ),
          // 1 · What was done? (Action Taken)
          Padding(
            key: const Key('followUpAction'),
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    _checkIcon(actionDone),
                    const SizedBox(width: 8),
                    Expanded(child: _itemTitle('followUpWhatWasDone')),
                    if (!_editingAction && canEdit)
                      hasAction
                          ? _editButton()
                          : _smallAction(
                              key: const Key('recordAction'),
                              icon: Lucide.plus,
                              label: context.t('recordActionButton'),
                            ),
                  ],
                ),
                const SizedBox(height: 8),
                Padding(
                  padding: const EdgeInsets.only(left: 26),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (_editingAction)
                        ..._editor()
                      else if (hasAction)
                        ..._savedAction(a)
                      else
                        // Not an error — a follow-up not done yet.
                        Text(
                          context.t('actionTakenNotRecorded'),
                          key: const Key('actionNotRecorded'),
                          style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          // 2 · Check her again (Schedule recheck) — kept mounted so it can
          // load; shown only when it applies (not an older assessment, not
          // past weaning).
          if (recheck != null)
            Offstage(
              offstage: !recheckAvailable,
              child: Container(
                key: const Key('followUpRecheck'),
                padding: const EdgeInsets.all(16),
                decoration: const BoxDecoration(
                  border: Border(top: BorderSide(color: AppColors.neutral200)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        if (!readOnlyNext) ...[
                          _checkIcon(_recheckScheduled),
                          const SizedBox(width: 8),
                        ],
                        Expanded(child: _itemTitle(readOnlyNext ? 'nextCheckLabel' : 'followUpCheckAgain')),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Padding(
                      padding: EdgeInsets.only(left: readOnlyNext ? 0 : 26),
                      child: ScheduleRecheck(
                        assessment: widget.assessment,
                        actions: recheck,
                        onStatus: (available, scheduled) {
                          if (!mounted) return;
                          setState(() {
                            _recheckAvailable = available;
                            _recheckScheduled = scheduled;
                          });
                        },
                      ),
                    ),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _checkIcon(bool done) => LucideIcon(
        done ? Lucide.circleCheck : Lucide.circle,
        size: 18,
        color: done ? AppColors.emerald600 : AppColors.neutral400,
      );

  Widget _itemTitle(String key) => Text(
        context.t(key),
        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.neutral800),
      );

  List<Widget> _editor() => [
        ActionPicksAndNote(controller: _actionDraft, enabled: !_saving),
        const SizedBox(height: 10),
        const SavedAsYouHint(),
        const SizedBox(height: 10),
        Row(
          children: [
            Expanded(
              child: OutlinedButton(
                onPressed: _saving ? null : _cancelEditAction,
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppColors.neutral700,
                  side: const BorderSide(color: AppColors.neutral300),
                  minimumSize: const Size.fromHeight(44),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                  textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
                ),
                child: Text(context.t('cancel')),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              // Nothing picked or written yet: nothing to save.
              child: ValueListenableBuilder<TextEditingValue>(
                valueListenable: _actionDraft,
                builder: (context, value, _) => ElevatedButton.icon(
                  onPressed: _saving || value.text.trim().isEmpty ? null : _saveAction,
                  icon: const LucideIcon(Lucide.save, size: 15),
                  label: Text(_saving ? context.t('savingEllipsis') : context.t('save')),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.emerald600,
                    foregroundColor: AppColors.white,
                    disabledBackgroundColor: AppColors.emerald200,
                    disabledForegroundColor: AppColors.white,
                    elevation: 0,
                    minimumSize: const Size.fromHeight(44),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
                  ),
                ),
              ),
            ),
          ],
        ),
      ];

  List<Widget> _savedAction(HealthAssessment a) {
    final meta = [
      actionRecordedByText(context, a),
      if (a.actionTakenAt != null) formatRecentDateTime(context, a.actionTakenAt!),
    ].where((p) => p.isNotEmpty).join(' · ');
    return [
      SavedActionText(text: a.actionTaken),
      if (meta.isNotEmpty) ...[
        const SizedBox(height: 6),
        Text(
          meta,
          key: const Key('actionRecordedBy'),
          style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
        ),
      ],
    ];
  }

  Widget _heroMeta(Key key, LucideGlyph icon, String text) {
    const color = AppColors.white;
    return Row(
      key: key,
      children: [
        LucideIcon(icon, size: 14, color: color),
        const SizedBox(width: 6),
        Expanded(child: Text(text, style: const TextStyle(fontSize: 13, color: color))),
      ],
    );
  }
}
