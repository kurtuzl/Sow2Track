import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/errors.dart';
import '../i18n/t.dart';
import '../models/breeding.dart';
import '../state/breeding_controller.dart';
import '../models/notification.dart';
import '../models/vaccination_record.dart';
import '../models/sow.dart';
import '../shared/widgets/confirm_dialog.dart';
import '../shared/widgets/delete_with_code_dialog.dart';
import '../services/sow_api.dart' show SowDeleteImpact;
import '../shared/widgets/snack.dart';
import '../sow_condition/sheets/gestation_assessments_sheet.dart';
import '../state/auth_controller.dart';
import '../state/pregnancy_check_controller.dart';
import '../state/boar_controller.dart';
import '../state/farm_controller.dart';
import '../state/health_assessment_controller.dart';
import '../state/sow_controller.dart';
import '../state/vaccination_controller.dart';
import '../core/care_summary.dart';
import 'widgets/stage_care_card.dart';
import 'sheets/edit_sow_sheet.dart';
import 'widgets/archive_sow_dialog.dart';
import 'widgets/reproductive_history.dart';
import '../core/date_utils.dart';
import '../core/live_refresh.dart';
import '../core/vaccination_timeline.dart';
import '../shared/widgets/sow_stage_chip.dart';
import '../breeding/sheets/farrowing_result_sheet.dart';
import '../shared/widgets/lucide_icons.dart';
import 'widgets/identification_fields.dart';
import '../shared/widgets/highlight_frame.dart';
import '../home/widgets/litter_fix_sheet.dart';
import 'widgets/archive_piglets_sheet.dart';

/// Sow Details — Figma `pages/SowDetails.tsx`. Sow Information + Reproductive
/// History, with Edit / Archive / Restore / Delete (Owner-only).
/// Opens her page with Archive asked right away ("Sell or cull her" after
/// Mark as lost; a card's "Sow died?" with [reason] 'died' already picked).
/// Pass as the route's `extra`.
class OpenArchiveLaunch {
  const OpenArchiveLaunch({this.reason});

  final String? reason;
}

class SowDetailsScreen extends StatefulWidget {
  const SowDetailsScreen({
    super.key,
    required this.sowId,
    this.initialSow,
    this.openArchive = false,
    this.archiveReason,
  });

  final String sowId;
  final Sow? initialSow;

  /// Ask Archive as soon as she's shown (once).
  final bool openArchive;

  /// Its reason already picked ('died' from a card's "Sow died?").
  final String? archiveReason;

  @override
  State<SowDetailsScreen> createState() => _SowDetailsScreenState();
}

class _SowDetailsScreenState extends State<SowDetailsScreen> {
  bool _archiveAsked = false;
  late Future<List<Breeding>> _future;
  String? _farmId;

  @override
  void initState() {
    super.initState();
    // Her care (vaccines / medications / practices) — fresh, but extra: the
    // page still loads without it. After the first frame: it notifies.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final vax = context.read<VaccinationController?>();
      vax?.load(silent: vax.initialised).ignore();
    });
    _farmId = context.read<FarmController>().currentFarmId;
    _future = _load();
    LiveRefresh.tick.addListener(_quietHistory);
  }

  @override
  void dispose() {
    LiveRefresh.tick.removeListener(_quietHistory);
    super.dispose();
  }

  /// The farm may have changed elsewhere (e.g. a caretaker recorded her
  /// farrowing): her cycle history, re-read quietly. Her care and checks are
  /// refreshed with the app's own controllers. A failure keeps what is shown.
  Future<void> _quietHistory() async {
    try {
      final history = await context.read<SowController>().loadSowBreedings(widget.sowId);
      if (!mounted) return;
      setState(() => _future = SynchronousFuture(history));
    } catch (_) {}
  }

  Future<List<Breeding>> _load() async {
    final c = context.read<SowController>();
    final assessments = context.read<HealthAssessmentController>();
    final boars = context.read<BoarController>();
    await c.ensureLoaded();
    // The per-cycle "View Health Assessments" sheet reads from this controller;
    // load it here so the assessments are ready when a cycle card is tapped.
    await assessments.ensureLoaded();
    // Boars power the boarId -> boar number resolution in the attempt rows.
    await boars.ensureLoaded();
    return c.loadSowBreedings(widget.sowId);
  }

  void _reload() => setState(() => _future = _load());

  /// Pull down: everything on her page fresh, without the full-page spinner
  /// (the new history is handed over already done).
  Future<void> _pullRefresh() async {
    final c = context.read<SowController>();
    final assessments = context.read<HealthAssessmentController>();
    final vax = context.read<VaccinationController?>();
    final checks = context.read<PregnancyCheckController?>();
    await Future.wait([
      c.load(silent: true),
      assessments.load(silent: true),
      if (vax != null) vax.load(silent: true),
      if (checks != null) checks.ensureLoaded(force: true),
    ]);
    final history = await c.loadSowBreedings(widget.sowId);
    if (!mounted) return;
    setState(() => _future = SynchronousFuture(history));
  }

  void _back() {
    if (context.canPop()) {
      context.pop();
    } else {
      context.go('/sow');
    }
  }

  Future<void> _edit(Sow sow) => openEditSowSheet(context, sow);

  Future<void> _restore(Sow sow) async {
    try {
      await context.read<SowController>().restoreSow(sow.id);
      if (!mounted) return;
      showSnack(context, context.tRead('sowRestoredToast', {'tag': sow.tagId}));
    } catch (error) {
      if (!mounted) return;
      showSnack(context, describeError(error), isError: true);
    }
  }

  /// [preset]: the reason already picked ('died' from a card's "Sow died?").
  Future<void> _archive(Sow sow, {String? preset}) async {
    // Pregnant / waiting for her check: archiving ends it — say so.
    final active = context
        .read<BreedingController>()
        .breedings
        .where(
          (b) =>
              b.sowId == sow.id &&
              !b.completed &&
              b.pregnancyStatus != Breeding.statusUnsuccessful,
        )
        .firstOrNull;
    final String? warning;
    if (active == null) {
      warning = null;
    } else if (active.pregnancyStatus == Breeding.statusPending) {
      warning = context.tRead('archivePendingWarning', {'sow': sow.tagId});
    } else {
      final day = context.read<BreedingController>().gestationDay(active);
      warning = context.tRead('archivePregnantWarning', {
        'sow': sow.tagId,
        'n': day,
      });
    }
    // "Why is she leaving?" — Archive waits for an answer.
    final choice = await showArchiveSowDialog(
      context,
      warning: warning,
      initialReason: preset,
    );
    if (choice == null || !mounted) return;
    final reason = choice.reason;
    // Nursing: what happened to her piglets — her litter ends first (today).
    final nursing = context
        .read<BreedingController>()
        .breedings
        .where(
          (b) =>
              b.sowId == sow.id &&
              b.completed &&
              b.farrowingDate != null &&
              (b.weanedOn ?? '').isEmpty,
        )
        .firstOrNull;
    String? piglets;
    if (nursing != null) {
      piglets = await showArchivePigletsSheet(
        context,
        reason: reason,
        piglets: nursing.bornAlive ?? 0,
        day: vaxDaysBetween(nursing.farrowingDate!, todayString()).clamp(0, 999),
      );
      if (piglets == null || !mounted) return;
    }
    try {
      if (nursing != null && piglets != null) {
        await context.read<BreedingController>().recordWeaning(
          nursing.id,
          todayString(),
          reason: piglets == 'died' ? 'died' : 'fostered',
          takenTo: piglets == 'died' ? null : piglets,
          why: reason == 'died' ? 'sow-died' : null,
        );
        if (!mounted) return;
      }
      await context.read<SowController>().archiveSow(
        sow.id,
        reason: reason,
        note: choice.note,
      );
      if (!mounted) return;
      showSnack(context, context.tRead('sowArchivedToast', {'tag': sow.tagId}));
      context.go('/sow');
    } catch (error) {
      if (!mounted) return;
      showSnack(context, describeError(error), isError: true);
    }
  }

  /// ⋮ → Delete Sow. No records (e.g. added by mistake): a simple "Are you
  /// sure?". Records: what will be erased, Archive instead, and the code.
  Future<void> _delete(Sow sow, List<Breeding> history) async {
    SowDeleteImpact? impact;
    try {
      impact = await context.read<SowController>().deleteImpact(sow.id);
    } catch (_) {
      // Couldn't count: the simple confirm (the server still protects her).
    }
    if (!mounted) return;
    if (impact != null && !impact.isEmpty) {
      return _deleteWithRecords(sow, history, impact);
    }

    final ok = await showConfirmDialog(
      context,
      icon: Lucide.trash2,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: context.tRead('deleteSowTitle'),
      message: context.tRead('deleteSowFullPermanentWarning'),
      confirmLabel: context.tRead('delete'),
      confirmColor: AppColors.red600,
    );
    if (!ok || !mounted) return;
    try {
      await context.read<SowController>().deleteSow(sow.id);
      if (!mounted) return;
      showSnack(context, context.tRead('sowDeletedSuccess'));
      context.go('/sow');
    } catch (error) {
      if (!mounted) return;
      showSnack(context, describeError(error), isError: true);
    }
  }

  Future<void> _deleteWithRecords(
    Sow sow,
    List<Breeding> history,
    SowDeleteImpact impact,
  ) async {
    final notes = <String>[];
    final active = history
        .where(
          (b) =>
              !b.completed && b.pregnancyStatus != Breeding.statusUnsuccessful,
        )
        .firstOrNull;
    if (active?.pregnancyStatus == Breeding.statusConfirmed) {
      notes.add(
        context.tRead('deletePregnantNote', {
          'day': context.read<SowController>().gestationDay(active!),
        }),
      );
    } else if (active != null) {
      notes.add(context.tRead('deleteWaitingNote'));
    }
    if (impact.openTasks > 0) {
      notes.add(
        context.tRead('deleteCaretakerTasksNote', {'n': impact.openTasks}),
      );
    }

    final choice = await showDeleteWithCodeDialog(
      context,
      title: context.tRead('deleteSowAllTitle', {'tag': sow.tagId}),
      intro: context.tRead('deleteErasedForever'),
      items: [
        if (impact.breedings > 0)
          context.tRead('deleteLineBreedings', {
            'n': impact.breedings,
            'f': impact.farrowings,
          }),
        if (impact.heatChecks > 0)
          context.tRead('deleteLineHeatChecks', {'n': impact.heatChecks}),
        if (impact.healthChecks > 0)
          context.tRead('deleteLineHealthChecks', {'n': impact.healthChecks}),
        if (impact.careRecords > 0)
          context.tRead('deleteLineCareRecords', {'n': impact.careRecords}),
      ],
      notes: notes,
      hint: context.tRead('deleteSowAllHint'),
      canArchiveInstead: !sow.archived,
    );
    if (!mounted) return;
    if (choice == DeleteChoice.archiveInstead) return _archive(sow);
    if (choice != DeleteChoice.delete) return;
    try {
      await context.read<SowController>().deleteSowWithRecords(sow.id);
      if (!mounted) return;
      showSnack(context, context.tRead('sowDeletedSuccess'));
      context.go('/sow');
    } catch (error) {
      if (!mounted) return;
      showSnack(context, describeError(error), isError: true);
    }
  }

  /// "Delete cycle" on a Reproductive History card: what it holds, then the
  /// code. It goes with its farrowing, heat checks, health checks and care.
  Future<void> _deleteCycle(
    Breeding b,
    int cycleNumber,
    List<VaccinationRecord> care,
  ) async {
    final checks =
        context.read<PregnancyCheckController?>()?.forBreeding(b.id).length ??
        0;
    final assessments = context
        .read<HealthAssessmentController>()
        .assessmentsForBreeding(b.id)
        .length;
    final careCount = care.where((r) => r.breedingId == b.id).length;
    final choice = await showDeleteWithCodeDialog(
      context,
      title: context.tRead('deleteCycleTitle', {'n': cycleNumber}),
      intro: context.tRead('deleteCycleIntro', {
        'date': context.fmtDateRead(b.breedingDate),
      }),
      items: [
        context.tRead('deleteLineBreeding'),
        if (b.farrowingDate != null)
          context.tRead('deleteLineFarrowing', {
            'date': context.fmtDateRead(b.farrowingDate),
            'n': b.totalBorn ?? 0,
          }),
        if (checks > 0) context.tRead('deleteLineHeatChecks', {'n': checks}),
        if (assessments > 0)
          context.tRead('deleteLineHealthChecks', {'n': assessments}),
        if (careCount > 0)
          context.tRead('deleteLineCareRecords', {'n': careCount}),
      ],
      notes: [if (!b.completed) context.tRead('deleteCycleCurrentNote')],
      hint: context.tRead('deleteCycleHint'),
    );
    if (choice != DeleteChoice.delete || !mounted) return;
    try {
      await context.read<BreedingController>().deleteCycleWithRecords(b.id);
      if (!mounted) return;
      showSnack(context, context.tRead('cycleDeletedToast'));
      // Her other records changed too (checks, health, care).
      context.read<VaccinationController?>()?.load(silent: true).ignore();
      context.read<HealthAssessmentController>().load(silent: true).ignore();
      context
          .read<PregnancyCheckController?>()
          ?.ensureLoaded(force: true)
          .ignore();
      context.read<SowController>().load(silent: true).ignore();
      _reload();
    } catch (error) {
      if (!mounted) return;
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.watch<SowController>();

    // If the Owner switches farms while viewing a sow that belongs to the
    // previous farm, this screen can no longer support the selection — go back
    // to the (already farm-scoped) list.
    final farmId = context.select<FarmController, String?>(
      (fc) => fc.currentFarmId,
    );
    if (_farmId != null && farmId != null && farmId != _farmId) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && context.canPop()) context.pop();
      });
    }

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      body: FutureBuilder<List<Breeding>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return _Shell(
              onBack: _back,
              child: const Padding(
                padding: EdgeInsets.symmetric(vertical: 64),
                child: Center(child: CircularProgressIndicator()),
              ),
            );
          }

          if (snapshot.hasError) {
            return _Shell(
              onBack: _back,
              child: _ErrorState(
                message: describeError(snapshot.error!),
                onRetry: _reload,
              ),
            );
          }

          final sow = c.sowById(widget.sowId) ?? widget.initialSow;
          if (sow == null) {
            return _Shell(
              onBack: _back,
              child: _ErrorState(message: context.t('sowNotFound')),
            );
          }

          final history = snapshot.data ?? const <Breeding>[];
          final isOwner = context.watch<AuthController>().isOwner;
          // "Sell or cull her": Archive, once, as soon as she's shown.
          if (widget.openArchive && !_archiveAsked && isOwner && !sow.archived) {
            _archiveAsked = true;
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (mounted) _archive(sow, preset: widget.archiveReason);
            });
          }
          final vax = context.watch<VaccinationController?>();
          final care = [
            for (final r in vax?.records ?? const <VaccinationRecord>[])
              if (r.sowId == sow.id) r,
          ];
          final currentCareId = currentCareBreedingId(history);

          return RefreshIndicator(
            onRefresh: _pullRefresh,
            child: CustomScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            slivers: [
              SliverToBoxAdapter(
                child: _Header(
                  sow: sow,
                  isOwner: isOwner,
                  onBack: _back,
                  onEdit: () => _edit(sow),
                  onArchive: () => _archive(sow),
                  onRestore: () => _restore(sow),
                  onDelete: () => _delete(sow, history),
                ),
              ),
              SliverList(
                delegate: SliverChildListDelegate([
                  Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        HighlightFrame(
                          markKey: JustDone.sow(sow.id),
                          child: _InfoCard(
                            sow: sow,
                            totalFarrowings: history
                                .where((b) => b.completed)
                                .length,
                            stage: sowStageOf(history, todayString()),
                          ),
                        ),
                        const SizedBox(height: 24),
                        // Her care for the stage she's in now.
                        if (vax != null)
                          SowStageCare(
                            sowBreedings: history,
                            records: care,
                            controller: vax,
                            dayOf: c.gestationDay,
                            onOpenHealth: () => context.push(
                              '/care',
                              extra: HealthVaccinationLaunch(sowId: sow.id),
                            ),
                          ),
                        ReproductiveHistory(
                          onEditFarrowing: (b) =>
                              openFarrowingResultSheet(context, b, edit: true),
                          onFixLitter: isOwner && !sow.archived
                              ? (b) => openLitterFixSheet(
                                  context,
                                  breeding: b,
                                  sowTag: sow.tagId,
                                )
                              : null,
                          onDeleteCycle: isOwner
                              ? (b, n) => _deleteCycle(b, n, care)
                              : null,
                          checksOf: (b) =>
                              watchPregnancyChecks<PregnancyCheckController>(
                                context,
                              )?.forBreeding(b.id) ??
                              const [],
                          breedings: history,
                          dayOf: c.gestationDay,
                          progressOf: c.progressPercent,
                          boarLabel: context.watch<BoarController>().labelFor,
                          onViewAssessments: (breeding, cycleNumber) =>
                              openGestationAssessmentsSheet(
                                context,
                                breeding: breeding,
                                cycleNumber: cycleNumber,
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
                    ),
                  ),
                ]),
              ),
            ],
            ),
          );
        },
      ),
    );
  }
}

/// White header band with just the Back button — used for the loading / error /
/// not-found states so the screen is always dismissible.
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
          child: SafeArea(
            bottom: false,
            child: Align(
              alignment: Alignment.centerLeft,
              child: _BackButton(onTap: onBack),
            ),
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

class _Header extends StatelessWidget {
  const _Header({
    required this.sow,
    required this.isOwner,
    required this.onBack,
    required this.onEdit,
    required this.onArchive,
    required this.onRestore,
    required this.onDelete,
  });

  final Sow sow;
  final bool isOwner;
  final VoidCallback onBack;
  final VoidCallback onEdit;
  final VoidCallback onArchive;
  final VoidCallback onRestore;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          color: AppColors.white,
          padding: const EdgeInsets.fromLTRB(24, 12, 16, 24),
          child: SafeArea(
            bottom: false,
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
                          IdDetailsLine(
                            type: sow.idType,
                            looks: sow.looks,
                            pen: sow.pen,
                            boar: false,
                            onSet: isOwner ? onEdit : null,
                          ),
                        ],
                      ),
                    ),
                    if (isOwner) ...[
                      const SizedBox(width: 8),
                      _Actions(
                        archived: sow.archived,
                        onEdit: onEdit,
                        onArchive: onArchive,
                        onRestore: onRestore,
                        onDelete: onDelete,
                      ),
                    ],
                  ],
                ),
              ],
            ),
          ),
        ),
        const Divider(height: 1, color: AppColors.neutral200),
        if (sow.archived)
          Container(
            width: double.infinity,
            color: AppColors.amber50,
            padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 12),
            child: Row(
              children: [
                const LucideIcon(
                  Lucide.archive,
                  size: 16,
                  color: AppColors.amber600,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    context.t('thisSowIsArchived') +
                        (sow.archivedAt != null
                            ? ' · ${context.fmtDate(sow.archivedAt!.toIso8601String())}'
                            : '') +
                        (sow.archiveReason != null
                            ? ' · ${context.t(archiveReasonKey(sow.archiveReason!))}'
                            : '') +
                        (sow.archiveReason == 'other' &&
                                (sow.archiveNote ?? '').isNotEmpty
                            ? ': ${sow.archiveNote}'
                            : ''),
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w500,
                      color: AppColors.amber900,
                    ),
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

class _Actions extends StatelessWidget {
  const _Actions({
    required this.archived,
    required this.onEdit,
    required this.onArchive,
    required this.onRestore,
    required this.onDelete,
  });

  final bool archived;
  final VoidCallback onEdit;
  final VoidCallback onArchive;
  final VoidCallback onRestore;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        _PillButton(
          icon: Lucide.pencil,
          label: context.t('edit'),
          color: AppColors.emerald600,
          onTap: onEdit,
        ),
        const SizedBox(width: 8),
        if (archived)
          _PillButton(
            icon: Lucide.archiveRestore,
            label: context.t('restore'),
            color: AppColors.blue600,
            onTap: onRestore,
          )
        else
          _PillButton(
            icon: Lucide.archive,
            label: context.t('archive'),
            color: AppColors.amber500,
            onTap: onArchive,
          ),
        PopupMenuButton<String>(
          icon: const LucideIcon(Lucide.ellipsisVertical, color: AppColors.neutral600),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
          ),
          onSelected: (value) {
            if (value == 'delete') onDelete();
          },
          itemBuilder: (menuContext) => [
            PopupMenuItem<String>(
              value: 'delete',
              child: Row(
                children: [
                  const LucideIcon(
                    Lucide.trash2,
                    size: 18,
                    color: AppColors.red600,
                  ),
                  const SizedBox(width: 12),
                  Text(
                    context.tRead('deleteSowMenuItem'),
                    style: const TextStyle(color: AppColors.red600),
                  ),
                ],
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _PillButton extends StatelessWidget {
  const _PillButton({
    required this.icon,
    required this.label,
    required this.color,
    required this.onTap,
  });

  final LucideGlyph icon;
  final String label;
  final Color color;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: color,
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              LucideIcon(icon, size: 16, color: AppColors.white),
              const SizedBox(width: 6),
              Text(
                label,
                style: const TextStyle(
                  color: AppColors.white,
                  fontSize: 13,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _InfoCard extends StatelessWidget {
  const _InfoCard({
    required this.sow,
    required this.totalFarrowings,
    required this.stage,
  });

  final Sow sow;
  final int totalFarrowings;
  final SowStage stage;

  @override
  Widget build(BuildContext context) {
    final registered = sow.createdAt == null
        ? '—'
        : context.fmtDate(sow.createdAt!.toIso8601String());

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
            context.t('sowInformation'),
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 16),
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

class _ErrorState extends StatelessWidget {
  const _ErrorState({required this.message, this.onRetry});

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
