import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/api_exception.dart';
import '../../core/app_colors.dart';
import '../../core/errors.dart';
import '../../core/gestation.dart';
import '../../i18n/t.dart';
import '../../models/breeding.dart';
import '../../models/sow.dart';
import '../../core/care_summary.dart';
import '../../models/vaccination_record.dart';
import '../../sow/widgets/stage_care_card.dart';
import '../../state/vaccination_controller.dart';
import '../sow_condition/caretaker_health_screen.dart';
import '../../shared/widgets/pill.dart';
import '../../sow/widgets/reproductive_history.dart';
import '../../state/caretaker_sows_controller.dart';
import '../../state/my_home_controller.dart';
import '../../state/pregnancy_check_controller.dart';
import '../home/widgets/caretaker_pregnancy_check_card.dart';
import '../sow_condition/sheets/caretaker_assessment_history_sheet.dart';
import '../../core/date_utils.dart';
import '../../core/vaccination_timeline.dart';
import '../../shared/widgets/sow_stage_chip.dart';
import '../home/widgets/caretaker_farrowing_result_sheet.dart';
import '../home/widgets/caretaker_farrowing_action.dart';
import '../../shared/widgets/lucide_icons.dart';

/// The Caretaker's own single-sow detail screen — visually and structurally
/// follows Owner's `SowDetailsScreen` (same header layout, same "Sow
/// Information" card, the same reusable [ReproductiveHistory] widget Owner
/// uses), minus every management control (no Edit/Archive/Delete/More menu)
/// and with a dedicated "Gestation" quick-glance card. READ-ONLY by
/// construction: this file contains no Owner-management call of any kind.
///
/// Deliberately does NOT duplicate Condition, Related Tasks, or Farrowing —
/// those already have their own dedicated Caretaker screens/entry points
/// (Sow Condition, Tasks, Home's gestation card / Calendar), so repeating
/// them here would just be a second, easy-to-drift copy of the same action.
/// This screen stays focused on sow information the Caretaker can't get
/// anywhere else: basic details, gestation snapshot, and reproductive
/// history.
///
/// Data: SOW INFORMATION comes from `GET /api/sows/farm-visible/:id`, which
/// (Sow Assignment responsibility flow) only ever returns a sow ASSIGNED to
/// this caretaker — an unassigned or another caretaker's sow is a 404,
/// shown as the same neutral "not available" state as a missing/archived
/// one. GESTATION / REPRODUCTIVE HISTORY come from the caretaker's own
/// `/mine` breedings.
///
/// Reached from Caretaker Sow Management (always the caretaker's own
/// assigned sow) or a sow-related notification's deep link — e.g. a stale
/// notification for a sow since unassigned, which lands on that 404 state.
class CaretakerSowDetailScreen extends StatefulWidget {
  const CaretakerSowDetailScreen({super.key, required this.sowId});

  final String sowId;

  @override
  State<CaretakerSowDetailScreen> createState() =>
      _CaretakerSowDetailScreenState();
}

enum _DetailLoad { loading, ready, error, notFound }

class _CaretakerSowDetailScreenState extends State<CaretakerSowDetailScreen> {
  _DetailLoad _status = _DetailLoad.loading;
  Sow? _sow;
  String? _error;

  @override
  void initState() {
    super.initState();
    // Her care (vaccines / medications / practices) — fresh, but extra: the
    // page still loads without it. After the first frame: it notifies.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final vax = context.read<MyVaccinationController?>();
      vax?.load(silent: vax.initialised).ignore();
    });
    _load();
  }

  Future<void> _load() async {
    setState(() => _status = _DetailLoad.loading);
    try {
      final sow = await context.read<CaretakerSowsController>().fetchDetail(
        widget.sowId,
      );
      if (!mounted) return;
      setState(() {
        _sow = sow;
        _status = _DetailLoad.ready;
      });
    } catch (error) {
      if (!mounted) return;
      // A 404 means the sow is gone, archived, or in a different farm — the
      // backend already refuses to distinguish those (no information leak);
      // this screen shows the same "not available" state for all of them,
      // never a different message that could hint at which case it was.
      final is404 = error is ApiException && error.statusCode == 404;
      setState(() {
        _status = is404 ? _DetailLoad.notFound : _DetailLoad.error;
        _error = describeError(error);
      });
    }
  }

  /// Manual pull-to-refresh — re-fetches both this sow and the caretaker's
  /// home data (breedings) so the screen reflects the current backend state.
  Future<void> _refresh() async {
    await context.read<MyHomeController>().load(silent: true);
    if (!mounted) return;
    await _load();
  }

  void _back() => Navigator.of(context).pop();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.neutral50,
      body: SafeArea(
        child: switch (_status) {
          _DetailLoad.loading => _Shell(
            onBack: _back,
            child: const Padding(
              padding: EdgeInsets.symmetric(vertical: 64),
              child: Center(child: CircularProgressIndicator()),
            ),
          ),
          _DetailLoad.notFound => _Shell(
            onBack: _back,
            child: _MessageBox(message: context.t('sowNotAvailableMessage')),
          ),
          _DetailLoad.error => _Shell(
            onBack: _back,
            child: _MessageBox(
              message: _error ?? context.t('couldNotLoadSow'),
              onRetry: _load,
            ),
          ),
          _DetailLoad.ready => _ReadyBody(
            sow: _sow!,
            onBack: _back,
            onRefresh: _refresh,
          ),
        },
      ),
    );
  }
}

/// White header band with just the Back button — used for the loading /
/// error / not-found states, matching Owner's `SowDetailsScreen._Shell`.
class _Shell extends StatelessWidget {
  const _Shell({required this.onBack, required this.child});

  final VoidCallback onBack;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          color: AppColors.white,
          padding: const EdgeInsets.fromLTRB(24, 12, 16, 16),
          child: Align(
            alignment: Alignment.centerLeft,
            child: _BackButton(onTap: onBack),
          ),
        ),
        const Divider(height: 1, color: AppColors.neutral200),
        Expanded(child: SingleChildScrollView(child: child)),
      ],
    );
  }
}

class _BackButton extends StatelessWidget {
  const _BackButton({required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(8),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const LucideIcon(Lucide.arrowLeft, size: 20, color: AppColors.neutral600),
            const SizedBox(width: 8),
            Text(
              context.t('back'),
              style: const TextStyle(color: AppColors.neutral600),
            ),
          ],
        ),
      ),
    );
  }
}

class _MessageBox extends StatelessWidget {
  const _MessageBox({required this.message, this.onRetry});

  final String message;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        children: [
          Text(
            message,
            textAlign: TextAlign.center,
            style: const TextStyle(color: AppColors.neutral500),
          ),
          if (onRetry != null) ...[
            const SizedBox(height: 12),
            OutlinedButton(
              onPressed: onRetry,
              child: Text(context.t('tryAgain')),
            ),
          ],
        ],
      ),
    );
  }
}

/// Header row (tagId + breed) + body — Owner's `_Header`/`_InfoCard` layout
/// minus `_Actions` (no Edit/Archive/More menu: the Caretaker cannot modify
/// or manage the sow record). A small, de-emphasized assignment badge may
/// appear next to the breed — never a dominant banner — since every
/// in-app path to this screen already implies "this is your sow"; it only
/// says something different for the rare notification-deep-link edge case.
class _ReadyBody extends StatelessWidget {
  const _ReadyBody({
    required this.sow,
    required this.onBack,
    required this.onRefresh,
  });

  final Sow sow;
  final VoidCallback onBack;
  final Future<void> Function() onRefresh;

  ({String text, Color fg, Color bg}) _assignmentChip(BuildContext context) {
    switch (sow.assignmentStatus) {
      case Sow.assignmentMine:
        return (
          text: context.t('assignedToYouChip'),
          fg: AppColors.emerald700,
          bg: AppColors.emerald50,
        );
      case Sow.assignmentOther:
        return (
          text: context.t('assignedToOtherChip', {
            'name': sow.assignedToName ?? '',
          }),
          fg: AppColors.blue700,
          bg: AppColors.blue50,
        );
      default:
        return (
          text: context.t('notAssignedChip'),
          fg: AppColors.neutral600,
          bg: AppColors.neutral100,
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final chip = _assignmentChip(context);

    return RefreshIndicator(
      onRefresh: onRefresh,
      child: ListView(
        padding: EdgeInsets.zero,
        children: [
          Container(
            width: double.infinity,
            color: AppColors.white,
            padding: const EdgeInsets.fromLTRB(24, 12, 16, 20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _BackButton(onTap: onBack),
                const SizedBox(height: 16),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            sow.tagId,
                            style: const TextStyle(
                              fontSize: 24,
                              fontWeight: FontWeight.w700,
                              color: AppColors.neutral900,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            sow.breed.isEmpty ? '—' : sow.breed,
                            style: const TextStyle(
                              fontSize: 14,
                              color: AppColors.neutral600,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    Pill(
                      text: chip.text,
                      foreground: chip.fg,
                      background: chip.bg,
                    ),
                  ],
                ),
              ],
            ),
          ),
          const Divider(height: 1, color: AppColors.neutral200),
          Padding(
            padding: const EdgeInsets.all(24),
            child: _DetailBody(sow: sow),
          ),
        ],
      ),
    );
  }
}

class _DetailBody extends StatelessWidget {
  const _DetailBody({required this.sow});

  final Sow sow;

  @override
  Widget build(BuildContext context) {
    final home = context.watch<MyHomeController>();
    final sowBreedings = home.breedings
        .where((b) => b.sowId == sow.id)
        .toList();

    final isMine = sow.assignmentStatus == Sow.assignmentMine;
    Breeding? breeding;
    if (isMine) {
      for (final b in sowBreedings) {
        if (!b.completed) {
          breeding = b;
          break;
        }
      }
    }
    final totalFarrowings = sowBreedings.where((b) => b.completed).length;
    final vax = context.watch<MyVaccinationController?>();
    final care = [
      for (final r in vax?.records ?? const <VaccinationRecord>[])
        if (r.sowId == sow.id) r,
    ];
    final currentCareId = currentCareBreedingId(sowBreedings);
    final checks = watchPregnancyChecks<MyPregnancyCheckController>(context);
    final waiting = breeding != null && breeding.pregnancyStatus == Breeding.statusPending &&
        breeding.breedingDate.compareTo(todayString()) <= 0;
    final waitingBreeding = waiting ? breeding : null;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _SowInformationCard(
          sow: sow,
          totalFarrowings: totalFarrowings,
          stage: sowStageOf(sowBreedings, todayString()),
        ),
        const SizedBox(height: 24),
        _GestationCard(breeding: breeding, home: home, isMine: isMine),
        const SizedBox(height: 24),
        // Waiting for her pregnancy check: record what you saw — the Owner decides.
        if (isMine && waitingBreeding != null && checks != null) ...[
          _Card(
            title: context.t('pregnancyCheckTitle'),
            child: CaretakerPregnancyCheckCard(breeding: waitingBreeding, showSow: false),
          ),
          const SizedBox(height: 24),
        ],
        // Her care for the stage she's in now (her own sow only).
        if (isMine && vax != null)
          SowStageCare(
            sowBreedings: sowBreedings,
            records: care,
            controller: vax,
            dayOf: home.gestationDay,
            onOpenHealth: () => Navigator.of(context).push(
              MaterialPageRoute(
                builder: (_) => CaretakerHealthScreen(care: true, vaxSowId: sow.id),
              ),
            ),
          ),
        ReproductiveHistory(
          checksOf: (b) => checks?.forBreeding(b.id) ?? const [],
          breedings: sowBreedings,
          dayOf: home.gestationDay,
          progressOf: home.progressPercent,
          onViewAssessments: (b, _) => openCaretakerAssessmentHistorySheet(
            context,
            breedingId: b.id,
            sowNumber: sow.tagId,
          ),
          careOf: (b) => careItemsOf(
            care,
            b,
            todayString(),
            past: b.id != currentCareId,
          ),
          onViewCare: (b, n) => openCareRecordsSheet(
            context,
            cycleNumber: n,
            items: careItemsOf(
              care,
              b,
              todayString(),
              past: b.id != currentCareId,
            ),
          ),
        ),
      ],
    );
  }
}

/// Card shell matching Owner's `_InfoCard`/`ReproductiveHistory` card style
/// exactly (16 radius, neutral100 border, 16 padding, 16/w600/neutral900
/// title) — every card on this screen uses this same shell so the page
/// reads as one consistent design language.
class _Card extends StatelessWidget {
  const _Card({required this.title, required this.child});

  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral100),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 16),
          child,
        ],
      ),
    );
  }
}

class _Kv extends StatelessWidget {
  const _Kv({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
        ),
        const SizedBox(height: 4),
        Text(
          value,
          style: const TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.w500,
            color: AppColors.neutral900,
          ),
        ),
      ],
    );
  }
}

/// "Sow Information" — field-for-field the same as Owner's `_InfoCard`
/// (registration date, weight, status, total farrowings, gestation period),
/// VIEW-ONLY: no Edit affordance anywhere on this card.
class _SowInformationCard extends StatelessWidget {
  const _SowInformationCard({required this.sow, required this.totalFarrowings, required this.stage});

  final Sow sow;
  final int totalFarrowings;
  final SowStage stage;

  @override
  Widget build(BuildContext context) {
    final registered = sow.createdAt == null
        ? '—'
        : context.fmtDate(sow.createdAt!.toIso8601String());

    return _Card(
      title: context.t('sowInformation'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: _Kv(
                  label: context.t('registrationDate'),
                  value: registered,
                ),
              ),
              Expanded(
                child: _Kv(
                  label: context.t('weight'),
                  value: sow.weight.isEmpty ? '—' : sow.weight,
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: _Kv(
                  label: context.t('status'),
                  // Same stage words as the sow card chip.
                  value: context.t(sowStageLabelKey(stage)),
                ),
              ),
              Expanded(
                child: _Kv(
                  label: context.t('totalFarrowings'),
                  value: '$totalFarrowings',
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: _Kv(
                  label: context.t('previousGestation'),
                  value: sow.previousGestationDays != null
                      ? context.t('daysLeftShort', {
                          'n': sow.previousGestationDays!,
                        })
                      : context.t('noPreviousGestationRecord'),
                ),
              ),
              const Expanded(child: SizedBox.shrink()),
            ],
          ),
          if (sow.notes.trim().isNotEmpty) ...[
            const SizedBox(height: 16),
            const Divider(height: 1, color: AppColors.neutral100),
            const SizedBox(height: 12),
            _Kv(label: context.t('notes'), value: sow.notes.trim()),
          ],
        ],
      ),
    );
  }
}

/// "Gestation" quick-glance card — Day X / Y, Expected Farrowing, Days
/// Left, progress bar. Reproductive History (below) carries the full
/// per-cycle detail; this card exists for the at-a-glance current status.
class _GestationCard extends StatelessWidget {
  const _GestationCard({
    required this.breeding,
    required this.home,
    required this.isMine,
  });

  final Breeding? breeding;
  final MyHomeController home;
  final bool isMine;

  @override
  Widget build(BuildContext context) {
    if (breeding == null) {
      return _Card(
        title: context.t('gestationTitle'),
        child: Text(
          isMine
              ? context.t('noActiveGestationMessage')
              : context.t('gestationInfoNotAvailableMessage'),
          style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
        ),
      );
    }
    final b = breeding!;
    final day = home.gestationDay(b);
    final remaining = home.daysRemaining(b);
    final progress = home.progressPercent(b);
    return _Card(
      title: context.t('gestationTitle'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: _Kv(
                  label: context.t('dayLabel'),
                  value: '${cappedGestationDay(day, b.gestationDays)} / ${b.gestationDays}',
                ),
              ),
              Expanded(
                child: _Kv(
                  label: context.t('expectedFarrowingLabel'),
                  value: context.fmtDate(b.expectedFarrowingDate),
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          _Kv(
            label: context.t('daysLeftLabel'),
            // Already labelled "Days left", so just "71 days" here.
            value: remaining > 0
                ? context.t('daysLeftShort', {'n': remaining})
                : farrowingCountdownText(context.t, remaining),
          ),
          const SizedBox(height: 12),
          ClipRRect(
            borderRadius: BorderRadius.circular(999),
            child: LinearProgressIndicator(
              value: (progress / 100).clamp(0, 1).toDouble(),
              minHeight: 8,
              backgroundColor: AppColors.neutral200,
              valueColor: const AlwaysStoppedAnimation<Color>(
                AppColors.emerald600,
              ),
            ),
          ),
          // Her farrowing is recorded here too (same as on Home) — their own
          // sow, confirmed pregnant, and handed to them by the Owner.
          if (isMine && b.pregnancyStatus == Breeding.statusConfirmed) ...[
            const SizedBox(height: 14),
            CaretakerFarrowingAction(
              breeding: b,
              onFarrowed: () => openCaretakerFarrowingResultSheet(context, b),
            ),
          ],
        ],
      ),
    );
  }
}
