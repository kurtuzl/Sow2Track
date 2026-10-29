import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/app_colors.dart';
import '../../core/assessment.dart';
import '../../state/my_caretaker_controller.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/assessment_recheck.dart';
import '../../models/caretaker.dart';
import '../../models/health_assessment.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/snack.dart';
import '../../shared/widgets/time_field.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../tasks/widgets/task_form_fields.dart';

/// Quick choices for when the recheck is due, in days from today.
const List<int> recheckPresetDays = [1, 3, 7];

/// `yyyy-MM-dd` plus [n] days.
String addDaysIso(String iso, int n) {
  final parts = iso.split('-').map(int.parse).toList();
  final d = DateTime.utc(parts[0], parts[1], parts[2] + n);
  return d.toIso8601String().substring(0, 10);
}

/// Needs Attention: check again tomorrow; Monitor: in 3 days — never past
/// the last allowed day (weaning). Same as Web.
String defaultRecheckDate(String riskLevel, String today, String? lastDay) {
  final date = addDaysIso(today, riskLevel == HealthAssessment.riskHigh ? 1 : 3);
  return lastDay != null && date.compareTo(lastDay) > 0 ? lastDay : date;
}

/// Schedule recheck — under Action Taken for a Monitor / Needs Attention
/// result: a follow-up Health Assessment task (the caretaker who checked her,
/// or — for the Owner — Me or any caretaker picked). Shows
/// the sow's open Health Assessment task instead, once there is one. Nothing
/// for Normal results, older assessments or a sow that can't be assessed now
/// (the server decides). The "Check her again" item of View Assessment's
/// Follow-up checklist.
class ScheduleRecheck extends StatefulWidget {
  const ScheduleRecheck({super.key, required this.assessment, required this.actions, this.onStatus});

  final HealthAssessment assessment;
  final RecheckActions actions;

  /// After every load / schedule: whether "Check her again" applies to this
  /// assessment at all, and whether a recheck is scheduled.
  final void Function(bool available, bool scheduled)? onStatus;

  @override
  State<ScheduleRecheck> createState() => _ScheduleRecheckState();
}

class _ScheduleRecheckState extends State<ScheduleRecheck> {
  AssessmentRecheckState? _state;
  bool _open = false;
  String _dueDate = '';
  String _dueTime = '08:00';

  /// Today, at a time that has already passed: not allowed.
  bool get _pastTime => _dueDate == todayString() && _dueTime.compareTo(nowTimeString()) <= 0;
  // Who does it (Owner): 'me' (default) or a caretaker id.
  String _assignTo = 'me';
  bool _saving = false;

  bool get _isNormal => widget.assessment.riskLevel == HealthAssessment.riskLow;

  @override
  void initState() {
    super.initState();
    if (!_isNormal) _load();
  }

  Future<void> _load() async {
    try {
      final next = await widget.actions.load(widget.assessment.id);
      if (!mounted) return;
      setState(() => _state = next);
      _report();
    } catch (_) {
      // Optional — the assessment still shows without it.
    }
  }

  void _report() {
    final s = _state;
    if (s == null) return;
    widget.onStatus?.call(
      s.recheck != null || s.canSchedule || s.reason == 'noCaretaker',
      s.recheck != null,
    );
  }

  void _start() {
    final s = _state;
    if (s == null) return;
    setState(() {
      _dueDate = defaultRecheckDate(widget.assessment.riskLevel, s.today, s.lastDay);
      _dueTime = '08:00';
      _assignTo = 'me';
      _open = true;
    });
  }

  Future<void> _schedule() async {
    if (_dueDate.isEmpty || _saving) return;
    final a = widget.assessment;
    setState(() => _saving = true);
    try {
      final recheck = await widget.actions.schedule(
        a.id,
        dueDate: _dueDate,
        dueTime: _dueTime,
        title: context.tRead('recheckTaskTitle', {'sow': a.sowNumber}),
        assignTo: _state?.canAssignToMe == true ? _assignTo : null,
        description: context.tRead('recheckTaskDescription', {
          'date': formatDate(a.assessmentDate),
          'result': context.tRead(riskStyle(a.riskLevel).labelKey),
        }),
      );
      if (!mounted) return;
      setState(() {
        _state = AssessmentRecheckState(
          recheck: recheck,
          canSchedule: false,
          reason: 'scheduled',
          lastDay: _state?.lastDay,
          today: _state?.today ?? '',
          caretakerName: _state?.caretakerName,
          caretakers: _state?.caretakers ?? const [],
          canAssignToMe: _state?.canAssignToMe ?? false,
        );
        _open = false;
        _saving = false;
      });
      _report();
      showSnack(context, context.tRead('recheckScheduledToast'));
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
      // Someone may have scheduled one meanwhile — show what's there now.
      _load();
    }
  }

  @override
  Widget build(BuildContext context) => _content(context) ?? const SizedBox.shrink();

  Widget? _content(BuildContext context) {
    final s = _state;
    if (_isNormal || s == null) return null;
    if (s.recheck != null) return _scheduledLine(s.recheck!);
    if (!s.canSchedule && s.reason != 'noCaretaker') return null;

    // Owner: planned from her card, not here.
    if (widget.actions.planFromCard) {
      return Text(
        context.t(widget.actions.notPlannedKey),
        key: const Key('nextCheckNotPlanned'),
        style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
      );
    }

    if (!s.canSchedule) {
      // No caretaker on this sow — nobody to do the recheck yet.
      return Column(
        key: const Key('scheduleRecheckBlocked'),
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          OutlinedButton.icon(
            onPressed: null,
            icon: const LucideIcon(Lucide.calendarClock, size: 16),
            label: Text(context.t('scheduleRecheck')),
            style: _buttonStyle(),
          ),
          const SizedBox(height: 6),
          Text(
            context.t('recheckNeedsCaretaker'),
            style: const TextStyle(fontSize: 12, color: AppColors.neutral500),
          ),
        ],
      );
    }

    if (!_open) {
      return OutlinedButton.icon(
        key: const Key('scheduleRecheck'),
        onPressed: _start,
        icon: const LucideIcon(Lucide.calendarClock, size: 16),
        label: Text(context.t('scheduleRecheck')),
        style: _buttonStyle(),
      );
    }

    final presets = [
      for (final n in recheckPresetDays)
        if (s.lastDay == null || addDaysIso(s.today, n).compareTo(s.lastDay!) <= 0) n,
    ];
    return Container(
      key: const Key('scheduleRecheckForm'),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.t('recheckWhenLabel'),
            style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.neutral700),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final n in presets) _presetChip(n, addDaysIso(s.today, n)),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: DateField(
                  label: context.t('recheckDateLabel'),
                  value: _dueDate,
                  minDate: s.today,
                  maxDate: s.lastDay,
                  enabled: !_saving,
                  onChanged: (v) => setState(() => _dueDate = v),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: TimeField(
                  label: context.t('recheckTimeLabel'),
                  value: _dueTime,
                  enabled: !_saving,
                  onChanged: (v) => setState(() => _dueTime = v),
                ),
              ),
            ],
          ),
          if (_pastTime) ...[
            const SizedBox(height: 6),
            Text(
              context.t('pickLaterTime'),
              key: const Key('recheckPastTime'),
              style: const TextStyle(fontSize: 12, color: AppColors.red600),
            ),
          ],
          if (s.lastDay != null) ...[
            const SizedBox(height: 6),
            Text(
              context.t('recheckUntilWeaning', {'date': formatDate(s.lastDay)}),
              style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
            ),
          ],
          if (s.canAssignToMe) ...[
            const SizedBox(height: 12),
            Text(
              context.t('recheckWhoLabel'),
              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.neutral700),
            ),
            const SizedBox(height: 6),
            KeyedSubtree(
              key: const Key('recheckWho'),
              child: CaretakerAssigneeDropdown(
                caretakers: [
                  for (final c in s.caretakers)
                    Caretaker.fromJson({'id': c.id, 'name': c.name, 'status': 'active'}),
                ],
                value: _assignTo == 'me' ? null : _assignTo,
                enabled: !_saving,
                onChanged: (v) => setState(() => _assignTo = v ?? 'me'),
              ),
            ),
            if (s.caretakers.isEmpty) ...[
              const SizedBox(height: 4),
              Text(
                context.t('recheckNoCaretakerMeOnly'),
                style: const TextStyle(fontSize: 11, color: AppColors.neutral500),
              ),
            ],
          ],
          const SizedBox(height: 12),
          Row(
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              OutlinedButton(
                onPressed: _saving ? null : () => setState(() => _open = false),
                // Beside Schedule: not the theme's full width.
                style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40)),
                child: Text(context.t('cancel')),
              ),
              const SizedBox(width: 8),
              FilledButton.icon(
                key: const Key('confirmScheduleRecheck'),
                onPressed: _dueDate.isEmpty || _saving || _pastTime ? null : _schedule,
                icon: const LucideIcon(Lucide.calendarCheck, size: 16),
                label: Text(_saving ? context.t('savingEllipsis') : context.t('recheckScheduleButton')),
                style: FilledButton.styleFrom(backgroundColor: AppColors.emerald600),
              ),
            ],
          ),
        ],
      ),
    );
  }

  ButtonStyle _buttonStyle() => OutlinedButton.styleFrom(
        foregroundColor: AppColors.neutral700,
        side: const BorderSide(color: AppColors.neutral300),
        minimumSize: const Size.fromHeight(40),
        textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
      );

  Widget _presetChip(int n, String date) {
    final selected = _dueDate == date;
    return InkWell(
      key: Key('recheckPreset-$n'),
      borderRadius: BorderRadius.circular(999),
      onTap: _saving ? null : () => setState(() => _dueDate = date),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          color: selected ? AppColors.emerald50 : AppColors.white,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: selected ? AppColors.emerald600 : AppColors.neutral300),
        ),
        child: Text(
          n == 1 ? context.t('recheckTomorrow') : context.t('recheckInDays', {'n': n}),
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w500,
            color: selected ? AppColors.emerald700 : AppColors.neutral600,
          ),
        ),
      ),
    );
  }

  Widget _scheduledLine(AssessmentRecheck r) {
    final when = '${formatDate(r.dueDate)}, ${formatTimeString12h(r.dueTime)}';
    return Container(
      key: const Key('recheckScheduled'),
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: AppColors.blue50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.blue200),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const LucideIcon(Lucide.calendarCheck, size: 16, color: AppColors.blue700),
          const SizedBox(width: 8),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  context.t('recheckScheduledLine', {'when': when}),
                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.blue800),
                ),
                // No assignee: the Owner's own — "You" to the Owner.
                if (r.assignedTo == null)
                  Text(
                    context.t(_state?.canAssignToMe == true ? 'recheckAssignedToYou' : 'recheckAssignedToOwner'),
                    style: const TextStyle(fontSize: 12, color: AppColors.blue700),
                  )
                else if (r.assigneeName != null && r.assigneeName!.isNotEmpty)
                  Text(
                    // A caretaker's own recheck: "You", not their own name.
                    context.t('recheckAssignedTo', {
                      'name': r.assignedTo == context.read<MyCaretakerController?>()?.record?.id
                          ? context.t('youLabel')
                          : r.assigneeName!,
                    }),
                    style: const TextStyle(fontSize: 12, color: AppColors.blue700),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
