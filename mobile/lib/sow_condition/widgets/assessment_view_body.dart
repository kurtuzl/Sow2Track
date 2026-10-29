import '../../shared/widgets/scroll_hint.dart';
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
import '../../services/vaccination_record_api.dart';
import '../../shared/widgets/snack.dart';
import '../../state/auth_controller.dart';
import '../../state/my_caretaker_controller.dart';
import '../action_taken.dart';
import '../assessed_by.dart';
import '../assessment_display.dart';
import '../assessment_trend.dart';
import 'assessment_audit_info.dart';
import 'assessment_common.dart';
import '../../shared/widgets/lucide_icons.dart';

/// "Next check" in the window — her planned Health Assessment task (the same
/// one her card shows), with the same planner. Same as Web.
class NextCheckView {
  const NextCheckView({required this.when, required this.who, required this.caretaker, this.onPlan});

  /// "Oct 29, 2026 · 8:00 AM", or null when none is planned.
  final String? when;

  /// Who checks her: "You" or the caretaker's name.
  final String who;

  /// A caretaker checks her (green).
  final bool caretaker;

  /// "+ Plan check" / "Change"; null shows no button.
  final VoidCallback? onPlan;
}

/// The check window's status band (a soft tint), its round icon, and the
/// sign chips of the same result. Same as Web.
({Color bg, Color border, Color title, Color icon, String glyph}) checkBand(String riskLevel) =>
    switch (riskLevel) {
      HealthAssessment.riskHigh =>
        (bg: AppColors.red50, border: AppColors.red200, title: AppColors.red700, icon: AppColors.red600, glyph: '!'),
      HealthAssessment.riskMedium => (
          bg: AppColors.amber50,
          border: AppColors.amber200,
          title: AppColors.amber800,
          icon: AppColors.amber600,
          glyph: '⚠',
        ),
      _ => (
          bg: AppColors.emerald50,
          border: AppColors.emerald200,
          title: AppColors.emerald700,
          icon: AppColors.emerald600,
          glyph: '✓',
        ),
    };

/// "Oct 21" — the date without its year.
String shortCheckDate(String iso) => formatDate(iso).replaceAll(RegExp(r',? \d{4}$'), '');

/// A small rounded chip in the band's colours (signs, results).
Widget checkSignChip(String riskLevel, String text, {double size = 12.5, bool soft = false, Key? key}) {
  final b = checkBand(riskLevel);
  return Container(
    key: key,
    padding: EdgeInsets.symmetric(horizontal: size < 12 ? 8 : 10, vertical: size < 12 ? 2 : 4),
    decoration: BoxDecoration(
      color: soft ? AppColors.white : b.bg,
      borderRadius: BorderRadius.circular(999),
      border: Border.all(color: soft ? AppColors.neutral200 : b.border),
    ),
    child: Text(text, style: TextStyle(fontSize: size, color: soft ? AppColors.neutral600 : b.title)),
  );
}

/// The window's bottom: View history and Done side by side (Done alone
/// without a history to open). Same as Web.
class CheckWindowFooter extends StatelessWidget {
  const CheckWindowFooter({super.key, this.onViewHistory});

  /// Opens her history after the window closes.
  final VoidCallback? onViewHistory;

  @override
  Widget build(BuildContext context) {
    final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(11));
    const text = TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600);
    final done = FilledButton(
      key: const Key('assessmentDone'),
      onPressed: () => Navigator.of(context).pop(),
      style: FilledButton.styleFrom(
        backgroundColor: AppColors.emerald600,
        minimumSize: const Size.fromHeight(42),
        shape: shape,
        textStyle: text,
      ),
      child: Text(context.t('done')),
    );
    return Container(
      padding: EdgeInsets.fromLTRB(18, 12, 18, 16 + MediaQuery.of(context).padding.bottom),
      decoration: const BoxDecoration(border: Border(top: BorderSide(color: AppColors.neutral100))),
      child: onViewHistory == null
          ? done
          : Row(
              children: [
                Expanded(
                  flex: 10,
                  child: OutlinedButton.icon(
                    key: const Key('assessmentViewHistory'),
                    onPressed: () {
                      Navigator.of(context).pop();
                      onViewHistory!();
                    },
                    icon: const LucideIcon(Lucide.rotateCcwClock, size: 16),
                    label: Text(context.t('viewHistoryButton'), overflow: TextOverflow.ellipsis),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.neutral900,
                      side: const BorderSide(color: AppColors.neutral300),
                      minimumSize: const Size.fromHeight(42),
                      padding: const EdgeInsets.symmetric(horizontal: 8),
                      shape: shape,
                      textStyle: text,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(flex: 14, child: done),
              ],
            ),
    );
  }
}

/// The check window, shared by the Owner and Caretaker sheets (they differ
/// only in their endpoints): the sow (with "Last check" when opened from 👁)
/// and "stage · when · by who"; a soft coloured band (the result, how many
/// signs, one line comparing with her last check); Signs noticed; the
/// Follow-up card ("What was done?" right here, and her next check); notes,
/// photos and the task it completed; View history and Done at the bottom.
/// Same as Web.
class AssessmentViewBody extends StatefulWidget {
  const AssessmentViewBody({
    super.key,
    required this.assessment,
    required this.saveAction,
    required this.loadHistory,
    required this.viewer,
    this.loadSowHistory,
    this.banner,
    this.recheck,
    this.next,
    this.lastBadge = false,
    this.onViewHistory,
    this.careBreedingId,
    this.careApi,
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

  /// Her next check from the server (read-only) — used when [next] isn't
  /// given (the caretaker's view).
  final RecheckActions? recheck;

  /// Her next check with "+ Plan check" / "Change" (the Owner) — built on
  /// every rebuild so it follows her task; null result hides the row.
  final NextCheckView? Function(BuildContext context)? next;

  /// Opened from 👁 on her card: a small "Last check" label.
  final bool lastBadge;

  /// "View history" at the bottom (with Done).
  final VoidCallback? onViewHistory;

  /// Her current cycle, when she's In Gestation / After Farrowing and this
  /// check is from it: "Also add to her care records" shows.
  final String? careBreedingId;
  final VaccinationRecordApi? careApi;

  /// Shown above the result (the Caretaker's "Task Completed" banner).
  final Widget? banner;

  @override
  State<AssessmentViewBody> createState() => _AssessmentViewBodyState();
}

class _AssessmentViewBodyState extends State<AssessmentViewBody> {
  late HealthAssessment _assessment = widget.assessment;
  // Nothing written yet: the choices are open right away.
  late bool _editingAction = widget.assessment.actionTaken.trim().isEmpty;
  // Its own scroll, always from the top — never the form's leftover
  // position.
  final ScrollController _scroll = ScrollController(keepScrollOffset: false);
  late final TextEditingController _actionDraft =
      TextEditingController(text: widget.assessment.actionTaken);
  bool _saving = false;
  bool _addCare = false;
  List<AssessmentHistoryEntry>? _history;
  AssessmentRecheckState? _recheck;

  @override
  void initState() {
    super.initState();
    _loadHistory();
    _loadRecheck();
  }

  Future<void> _loadHistory() async {
    try {
      final a = widget.assessment;
      final load = a.breedingId.isNotEmpty ? widget.loadHistory(a.breedingId) : widget.loadSowHistory?.call(a.sowId);
      final history = load == null ? <AssessmentHistoryEntry>[] : await load;
      if (mounted) setState(() => _history = history);
    } catch (_) {
      // Context only — the check itself still shows.
      if (mounted) setState(() => _history = const []);
    }
  }

  Future<void> _loadRecheck() async {
    final r = widget.recheck;
    if (widget.next != null || r == null || widget.assessment.riskLevel == HealthAssessment.riskLow) return;
    try {
      final state = await r.load(widget.assessment.id);
      if (mounted) setState(() => _recheck = state);
    } catch (_) {
      // Optional — the check still shows without it.
    }
  }

  @override
  void dispose() {
    _scroll.dispose();
    _actionDraft.dispose();
    super.dispose();
  }

  bool get _canCare =>
      widget.careApi != null &&
      widget.careBreedingId != null &&
      widget.careBreedingId!.isNotEmpty &&
      widget.assessment.breedingId == widget.careBreedingId;

  void _cancelEditAction() {
    setState(() {
      _actionDraft.text = _assessment.actionTaken;
      _addCare = false;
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
      var addedToCare = false;
      if (_canCare && _addCare) {
        try {
          addedToCare = await addGivenToCare(
            context,
            widget.careApi!,
            actionText: updated.actionTaken,
            sowId: _assessment.sowId,
            breedingId: widget.careBreedingId!,
          );
        } catch (_) {
          if (mounted) showSnack(context, context.tRead('givenCareFailed'), isError: true);
        }
      }
      if (!mounted) return;
      setState(() {
        _assessment = updated;
        _saving = false;
        _addCare = false;
        _editingAction = false;
      });
      showSnack(context, context.tRead(addedToCare ? 'givenSavedAlsoCare' : 'actionRecorded'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  /// "What was done" — the Owner can change any; a caretaker only writes
  /// it when it's empty, or changes their own (the server checks too).
  bool get _canEditAction {
    if (widget.viewer != HistoryViewer.caretaker) return true;
    final a = _assessment;
    if (a.actionTaken.trim().isEmpty) return true;
    final uid = context.read<AuthController?>()?.uid;
    return uid != null && a.actionTakenByUid == uid;
  }

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    // The original's fields (a saved Action Taken may come back partial).
    final a = widget.assessment;
    final signs = assessmentSigns(context, a);
    final taskEntry = a.taskId == null
        ? null
        : _history?.where((e) => e.assessment.id == a.id && e.task != null).firstOrNull;
    final next = widget.next?.call(context) ?? _serverNext();
    final isNormal = a.riskLevel == HealthAssessment.riskLow;
    // Normal: nothing to do — only an older note, if one was saved.
    final showAction = !isNormal || _assessment.actionTaken.trim().isNotEmpty;

    return Padding(
      padding: EdgeInsets.only(bottom: media.viewInsets.bottom),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: media.size.height * 0.92),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _header(a),
            Flexible(
              child: ScrollHint(
              controller: _scroll,
              child: SingleChildScrollView(
                key: const Key('assessmentResultScroll'),
                controller: _scroll,
                padding: const EdgeInsets.fromLTRB(18, 14, 18, 12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (widget.banner != null) ...[widget.banner!, const SizedBox(height: 12)],
                    _band(a, signs.length),
                    if (signs.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      _label(context.t('signsNoticedLabel'), count: '${signs.length}'),
                      const SizedBox(height: 6),
                      Wrap(
                        key: const Key('riskIndicatorList'),
                        spacing: 6,
                        runSpacing: 6,
                        children: [
                          // A soft sign can be normal for her stage.
                          for (final s in signs) checkSignChip(a.riskLevel, signText(context, s), soft: s.soft),
                        ],
                      ),
                    ],
                    if (showAction || next != null) ...[
                      const SizedBox(height: 12),
                      _label(context.t(showAction ? 'followUpLabel' : 'nextSectionLabel')),
                      const SizedBox(height: 6),
                      Container(
                        key: const Key('assessmentFollowUp'),
                        clipBehavior: Clip.antiAlias,
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: AppColors.neutral200),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            if (showAction) _actionRow(),
                            if (next != null) _nextRow(next, divider: showAction),
                          ],
                        ),
                      ),
                    ],
                    if (a.notes.trim().isNotEmpty) ...[
                      const SizedBox(height: 12),
                      _label(context.t('notes')),
                      const SizedBox(height: 6),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                        decoration: BoxDecoration(
                          color: AppColors.neutral50,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: AppColors.neutral200),
                        ),
                        child: Text(
                          a.notes.trim(),
                          style: const TextStyle(fontSize: 13, height: 1.5, color: AppColors.neutral700),
                        ),
                      ),
                    ],
                    if (a.photosTotal > 0) ...[
                      const SizedBox(height: 12),
                      _label(context.t('photosLabel'), count: '${a.photosTotal}'),
                      const SizedBox(height: 6),
                      LazyAssessmentPhotoGrid(assessment: a, columns: 4),
                    ],
                    // The task it completed — background detail, last.
                    if (taskEntry != null) ...[
                      const SizedBox(height: 12),
                      AssessmentFromTaskLine(
                        entry: taskEntry,
                        viewer: widget.viewer,
                        viewerUid: context.read<AuthController?>()?.uid,
                      ),
                    ],
                  ],
                ),
              ),
              ),
            ),
            CheckWindowFooter(onViewHistory: widget.onViewHistory),
          ],
        ),
      ),
    );
  }

  /// The caretaker's view: her planned check from the server, read-only.
  NextCheckView? _serverNext() {
    final s = _recheck;
    if (s == null) return null;
    final r = s.recheck;
    if (r != null) {
      final me = context.read<MyCaretakerController?>()?.record?.id;
      return NextCheckView(
        when: '${formatDate(r.dueDate)} · ${formatTimeString12h(r.dueTime)}',
        who: r.assignedTo == null
            ? context.t(s.canAssignToMe ? 'youLabel' : 'roleOwnerWord')
            // Their own recheck: "You", not their own name.
            : me != null && r.assignedTo == me
            ? context.t('youLabel')
            : (r.assigneeName ?? context.t('caretakerRoleWord')),
        caretaker: r.assignedTo != null,
      );
    }
    if (!s.canSchedule && s.reason != 'noCaretaker') return null;
    return const NextCheckView(when: null, who: '', caretaker: false);
  }

  Widget _header(HealthAssessment a) {
    final at = a.createdAt?.toLocal();
    final when = '${formatDate(a.assessmentDate)}${at == null ? '' : ' · ${DateFormat('h:mm a').format(at)}'}';
    return Container(
      padding: const EdgeInsets.fromLTRB(18, 14, 6, 10),
      decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: AppColors.neutral100))),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text.rich(
                  key: const Key('assessmentSow'),
                  TextSpan(
                    text: a.sowNumber,
                    style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AppColors.neutral900),
                    children: [
                      if (widget.lastBadge)
                        WidgetSpan(
                          alignment: PlaceholderAlignment.middle,
                          child: Container(
                            key: const Key('assessmentLastBadge'),
                            margin: const EdgeInsets.only(left: 6),
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                            decoration: BoxDecoration(
                              color: AppColors.neutral100,
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Text(
                              context.t('lastCheckBadge'),
                              style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w600,
                                color: AppColors.neutral600,
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  context.t('checkMetaBy', {
                    'stage': assessmentDayText(context, a),
                    'when': when,
                    'who': assessedByText(context, a),
                  }),
                  key: const Key('assessmentWhen'),
                  style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
                ),
              ],
            ),
          ),
          IconButton(
            onPressed: () => Navigator.of(context).pop(),
            tooltip: context.t('close'),
            visualDensity: VisualDensity.compact,
            icon: const LucideIcon(Lucide.x, size: 20, color: AppColors.neutral400),
          ),
        ],
      ),
    );
  }

  Widget _band(HealthAssessment a, int signCount) {
    final b = checkBand(a.riskLevel);
    final history = _history;
    final comparison = history == null ? null : compareWithPrevious(a, history);
    final (arrow, key, color) = switch (comparison?.trend) {
      AssessmentTrend.worse => ('↘', 'trendWorse', AppColors.red700),
      AssessmentTrend.same => ('→', 'trendSame', AppColors.amber700),
      AssessmentTrend.better => ('↗', 'trendBetter', AppColors.emerald700),
      null => ('★', 'trendFirst', AppColors.blue700),
    };
    final sub = comparison == null
        ? context.t('trendFirstSub')
        : '${context.t(riskStyle(comparison.previous.riskLevel).labelKey)} · '
            '${shortCheckDate(comparison.previous.assessmentDate)}'
            '${a.notImproving ? ' — ${context.t('trendNotImproving')}' : ''}';
    return Container(
      key: const Key('assessmentBand'),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: b.bg,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: b.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                width: 34,
                height: 34,
                alignment: Alignment.center,
                decoration: BoxDecoration(color: b.icon, shape: BoxShape.circle),
                child: Text(
                  b.glyph,
                  style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: AppColors.white),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      context.t(riskStyle(a.riskLevel).labelKey),
                      style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: b.title),
                    ),
                    const SizedBox(height: 1),
                    Text(
                      signCount == 0
                          ? context.t('checkNoProblems')
                          : signCount == 1
                              ? context.t('checkSignOne')
                              : context.t('checkSignsMany', {'n': signCount}),
                      key: const Key('assessmentWhy'),
                      style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
                    ),
                  ],
                ),
              ),
            ],
          ),
          if (history != null) ...[
            const SizedBox(height: 8),
            Container(
              key: const Key('assessmentTrend'),
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
              decoration: BoxDecoration(
                color: AppColors.white,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: AppColors.neutral200),
              ),
              child: Row(
                children: [
                  SizedBox(
                    width: 18,
                    child: Text(arrow, textAlign: TextAlign.center, style: TextStyle(fontSize: 14, color: color)),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text.rich(
                      TextSpan(
                        style: const TextStyle(fontSize: 12.5, color: AppColors.neutral700),
                        children: [
                          TextSpan(
                            text: context.t(key),
                            style: TextStyle(fontWeight: FontWeight.w600, color: color),
                          ),
                          TextSpan(text: ' · $sub'),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _label(String text, {String? count}) => Row(
        children: [
          Expanded(child: checkLabelText(text)),
          if (count != null)
            Text(
              count,
              style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: AppColors.neutral500),
            ),
        ],
      );

  /// The follow-up's small buttons (mockup `.mini`).
  Widget _mini({
    required Key key,
    required String label,
    required VoidCallback? onPressed,
    bool solid = false,
    bool grey = false,
  }) {
    final style = solid
        ? FilledButton.styleFrom(
            backgroundColor: AppColors.emerald600,
            disabledBackgroundColor: AppColors.emerald200,
            disabledForegroundColor: AppColors.white,
          )
        : OutlinedButton.styleFrom(
            foregroundColor: grey ? AppColors.neutral600 : AppColors.emerald700,
            backgroundColor: AppColors.white,
            side: BorderSide(color: grey ? AppColors.neutral300 : AppColors.emerald200),
          );
    final shaped = style.copyWith(
      minimumSize: const WidgetStatePropertyAll(Size(0, 30)),
      padding: const WidgetStatePropertyAll(EdgeInsets.symmetric(horizontal: 10)),
      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
      visualDensity: VisualDensity.compact,
      shape: WidgetStatePropertyAll(RoundedRectangleBorder(borderRadius: BorderRadius.circular(9))),
      textStyle: const WidgetStatePropertyAll(TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
    );
    return solid
        ? FilledButton(key: key, onPressed: onPressed, style: shaped, child: Text(label))
        : OutlinedButton(key: key, onPressed: onPressed, style: shaped, child: Text(label));
  }

  /// 1 · What was done? — with a Done / To do tag.
  Widget _actionRow() {
    final a = _assessment;
    final hasAction = a.actionTaken.trim().isNotEmpty;
    final canEdit = _canEditAction;
    // "Nothing yet" is written down, but not done.
    final done = hasAction && !isNothingYetAction(context, a.actionTaken);
    final editing = _editingAction && canEdit;
    final meta = [
      if (hasAction) actionRecordedByText(context, a),
      if (hasAction && a.actionTakenAt != null) formatRecentDateTime(context, a.actionTakenAt!),
    ].where((p) => p.isNotEmpty).join(' · ');
    return Padding(
      key: const Key('followUpAction'),
      padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 11),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  context.t('followUpWhatWasDone'),
                  style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: AppColors.neutral900),
                ),
              ),
              Container(
                key: const Key('followUpTag'),
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(
                  color: done ? AppColors.emerald100 : AppColors.amber100,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  context.t(done ? 'followUpDoneTag' : 'followUpTodoTag'),
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: done ? AppColors.emerald800 : AppColors.amber800,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          if (editing) ...[
            ActionPicksAndNote(
              controller: _actionDraft,
              enabled: !_saving,
              care: _canCare
                  ? CareChoice(checked: _addCare, onChanged: (v) => setState(() => _addCare = v))
                  : null,
            ),
            const SizedBox(height: 8),
            Row(
              mainAxisAlignment: MainAxisAlignment.end,
              children: [
                if (hasAction) ...[
                  _mini(
                    key: const Key('cancelAction'),
                    label: context.t('cancel'),
                    onPressed: _saving ? null : _cancelEditAction,
                    grey: true,
                  ),
                  const SizedBox(width: 6),
                ],
                // Nothing picked or written yet: nothing to save.
                ValueListenableBuilder<TextEditingValue>(
                  valueListenable: _actionDraft,
                  builder: (context, value, _) => _mini(
                    key: const Key('saveAction'),
                    label: _saving ? context.t('savingEllipsis') : context.t('save'),
                    onPressed: _saving || value.text.trim().isEmpty ? null : _saveAction,
                    solid: true,
                  ),
                ),
              ],
            ),
          ] else if (hasAction) ...[
            SavedActionText(text: a.actionTaken),
            if (meta.isNotEmpty) ...[
              const SizedBox(height: 2),
              Text(
                meta,
                key: const Key('actionRecordedBy'),
                style: const TextStyle(fontSize: 12.5, color: AppColors.neutral500),
              ),
            ],
            if (canEdit) ...[
              const SizedBox(height: 8),
              Align(
                alignment: Alignment.centerLeft,
                child: _mini(
                  key: const Key('editAction'),
                  label: context.t('changeLink'),
                  onPressed: () => setState(() {
                    _actionDraft.text = a.actionTaken;
                    _editingAction = true;
                  }),
                  grey: true,
                ),
              ),
            ],
          ] else
            // A caretaker who can't write it: not recorded yet.
            Text(
              context.t('actionTakenNotRecorded'),
              key: const Key('actionNotRecorded'),
              style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
            ),
        ],
      ),
    );
  }

  /// 2 · Next check — 📅 when · who, with "+ Plan check" / "Change".
  Widget _nextRow(NextCheckView next, {required bool divider}) {
    // The caretaker's read-only line says who plans it.
    final notPlanned = context.t(widget.next == null && widget.recheck != null
        ? widget.recheck!.notPlannedKey
        : 'nextNotPlanned');
    return Container(
      key: const Key('followUpNextCheck'),
      padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 11),
      decoration: BoxDecoration(
        border: divider ? const Border(top: BorderSide(color: AppColors.neutral100)) : null,
      ),
      child: Row(
        children: [
          const Text('📅', style: TextStyle(fontSize: 16)),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  context.t('nextCheckLabel'),
                  style: const TextStyle(fontSize: 12.5, color: AppColors.neutral600),
                ),
                if (next.when != null)
                  Text(
                    '${next.when} · ${next.who}',
                    key: const Key('recheckScheduled'),
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: next.caretaker ? AppColors.emerald700 : AppColors.neutral900,
                    ),
                  )
                else
                  Text(
                    notPlanned,
                    key: const Key('nextCheckNotPlanned'),
                    style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500, color: AppColors.neutral500),
                  ),
              ],
            ),
          ),
          if (next.onPlan != null) ...[
            const SizedBox(width: 8),
            _mini(
              key: const Key('nextCheckPlan'),
              label: context.t(next.when != null ? 'changeLink' : 'planCheckPlus'),
              onPressed: next.onPlan,
              grey: next.when != null,
            ),
          ],
        ],
      ),
    );
  }
}
