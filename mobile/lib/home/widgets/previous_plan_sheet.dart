import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../core/errors.dart';
import '../../core/vaccination_timeline.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/previous_plan.dart';
import '../../shared/widgets/app_bottom_sheet.dart';
import '../../shared/widgets/snack.dart';
import '../../state/vaccination_controller.dart';
import '../../shared/widgets/lucide_icons.dart';

// "Use last cycle's plan" — what the Owner planned for a sow's last farrowed
// cycle, offered again on her new pregnancy (right after confirming it, and
// as a button on her Sow in Gestation card until used). Same as Web's
// UsePreviousPlanModal.

/// The plan to offer on [breedingId]'s card, loading the offers once if
/// nobody has yet. Owner only — never the caretaker's controller.
PreviousPlan? previousPlanFrom(VaccinationController? vax, String breedingId) {
  if (vax == null || vax is MyVaccinationController) return null;
  if (!vax.previousPlansRequested) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!vax.previousPlansRequested) vax.loadPreviousPlans();
    });
  }
  return vax.previousPlanFor(breedingId);
}

Future<void> openUsePreviousPlanSheet(
  BuildContext context, {
  required VaccinationController vax,
  required Breeding breeding,
  required PreviousPlan plan,
}) {
  return showAppBottomSheet<void>(
    context,
    title: context.tRead('previousPlanTitle', {'sow': breeding.sowNumber}),
    child: _UsePreviousPlanForm(vax: vax, plan: plan),
  );
}

/// "Use last cycle's plan (3)" on a Sow in Gestation card.
class UsePreviousPlanButton extends StatelessWidget {
  const UsePreviousPlanButton({
    super.key,
    required this.vax,
    required this.breeding,
  });

  final VaccinationController? vax;
  final Breeding breeding;

  @override
  Widget build(BuildContext context) {
    final plan = previousPlanFrom(vax, breeding.id);
    if (vax == null || plan == null || plan.items.isEmpty) {
      return const SizedBox.shrink();
    }
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: SizedBox(
        width: double.infinity,
        child: TextButton.icon(
          key: const Key('usePreviousPlan'),
          style: TextButton.styleFrom(
            backgroundColor: AppColors.emerald50,
            foregroundColor: AppColors.emerald700,
            padding: const EdgeInsets.symmetric(vertical: 10),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
              side: const BorderSide(color: AppColors.emerald200),
            ),
            textStyle: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w500,
            ),
          ),
          onPressed: () => openUsePreviousPlanSheet(
            context,
            vax: vax!,
            breeding: breeding,
            plan: plan,
          ),
          icon: const LucideIcon(Lucide.rotateCcwClock, size: 18),
          label: Text(
            context.t('previousPlanCardButton', {'n': plan.items.length}),
          ),
        ),
      ),
    );
  }
}

/// Which group an item is listed under (a translation key).
String _groupOf(PreviousPlanItem item) {
  if (item.type == 'piglet') return 'vaxPigletViewLabel';
  final col = sowCols.where((c) => c.key == item.timingKey).firstOrNull;
  if (col == null || col.offsetDays < 0) return 'beforeFarrowingPhase';
  return col.offsetDays == 0 ? 'farrowingPhase' : 'afterFarrowingPhase';
}

const _groups = [
  'beforeFarrowingPhase',
  'farrowingPhase',
  'afterFarrowingPhase',
  'vaxPigletViewLabel',
];

class _UsePreviousPlanForm extends StatefulWidget {
  const _UsePreviousPlanForm({required this.vax, required this.plan});

  final VaccinationController vax;
  final PreviousPlan plan;

  @override
  State<_UsePreviousPlanForm> createState() => _UsePreviousPlanFormState();
}

class _UsePreviousPlanFormState extends State<_UsePreviousPlanForm> {
  // Everything ticked by default; un-ticked keys are remembered.
  final Set<String> _unticked = {};
  bool _saving = false;

  List<PreviousPlanItem> get _picked => [
    for (final i in widget.plan.items)
      if (!_unticked.contains(i.key)) i,
  ];

  String _whenOf(BuildContext context, PreviousPlanItem item) {
    final slot =
        timingLabelOf(
          item.type == 'piglet' ? pigletCols : sowCols,
          item.timingKey,
        ) ??
        '';
    final date = item.scheduledDate;
    return date != null
        ? '$slot · ${context.fmtDate(date)}'
        : '$slot · ${context.t('previousPlanDatedAtFarrowing')}';
  }

  Future<void> _apply() async {
    setState(() => _saving = true);
    try {
      final created = await widget.vax.applyPreviousPlan(
        widget.plan.breedingId,
        _picked,
      );
      if (!mounted) return;
      showSnack(
        context,
        context.tRead('previousPlanAppliedToast', {'n': created}),
      );
      Navigator.of(context).pop();
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final picked = _picked;
    return Padding(
      key: const Key('previousPlanSheet'),
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            context.t('previousPlanSubtitle'),
            style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
          ),
          for (final group in _groups)
            if (widget.plan.items.any((i) => _groupOf(i) == group)) ...[
              const SizedBox(height: 14),
              Text(
                context.t(group).toUpperCase(),
                key: Key('previousPlanGroup-$group'),
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 0.8,
                  color: AppColors.neutral400,
                ),
              ),
              const SizedBox(height: 6),
              for (final item in widget.plan.items.where(
                (i) => _groupOf(i) == group,
              ))
                Padding(
                  padding: const EdgeInsets.only(bottom: 6),
                  child: Material(
                    color: AppColors.white,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                      side: const BorderSide(color: AppColors.neutral200),
                    ),
                    clipBehavior: Clip.antiAlias,
                    child: CheckboxListTile(
                      key: Key('previousPlanItem-${item.key}'),
                      value: !_unticked.contains(item.key),
                      onChanged: (_) => setState(() {
                        if (!_unticked.remove(item.key)) {
                          _unticked.add(item.key);
                        }
                      }),
                      controlAffinity: ListTileControlAffinity.leading,
                      activeColor: AppColors.emerald600,
                      dense: true,
                      title: Text(
                        item.name,
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w500,
                          color: AppColors.neutral900,
                        ),
                      ),
                      subtitle: Text(
                        _whenOf(context, item),
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.neutral500,
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  key: const Key('previousPlanNotNow'),
                  onPressed: _saving ? null : () => Navigator.of(context).pop(),
                  child: Text(context.t('notNow')),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: ElevatedButton(
                  key: const Key('previousPlanApply'),
                  onPressed: _saving || picked.isEmpty ? null : _apply,
                  child: Text(
                    context.t('previousPlanApply', {'n': picked.length}),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
