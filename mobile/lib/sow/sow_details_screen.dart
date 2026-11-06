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
import 'widgets/archive_sow_flow.dart';
import 'widgets/reproductive_history.dart';
import '../core/date_utils.dart';
import '../core/live_refresh.dart';
import '../breeding/sheets/farrowing_result_sheet.dart';
import '../shared/widgets/lucide_icons.dart';
import 'widgets/identification_fields.dart';
import 'widgets/sow_now_card.dart';
import '../shared/widgets/highlight_frame.dart';
import '../home/widgets/litter_fix_sheet.dart';
import '../home/widgets/litter_end_sheet.dart';
import '../breeding/sheets/pregnancy_lost_sheet.dart';
import '../core/vaccination_timeline.dart' show SowStage, sowLifecycleOf, sowStageOf;
import '../shared/widgets/pig_icons.dart';
import '../sow_condition/vaccination/farrowing_day_plan.dart' show readVaxController;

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

  /// ⋮ "Pregnancy lost?" (pregnant): the same sheet as her gestation card's.
  Future<void> _pregnancyLost(Breeding b) async {
    await openPregnancyLostSheet(context, b);
    if (mounted) _reload();
  }

  /// ⋮ "Record weaning" (nursing): her litter ends (weaned / all died / gone
  /// early) — the same sheet as her After farrowing card's; Undo makes her
  /// nursing again. Same as Web.
  Future<void> _recordWeaning(Sow sow, Breeding b) async {
    final picked = await openLitterEndSheet(context, breeding: b, sowTag: sow.tagId);
    if (picked == null || !mounted) return;
    final breedings = context.read<BreedingController>();
    final vax = readVaxController<VaccinationController>(context);
    final overlay = Overlay.of(context, rootOverlay: true);
    final message =
        '${context.tRead('litterSavedFor', {'sow': sow.tagId})} '
        '${context.tRead('litterHeatLine')}';
    final undoLabel = context.tRead('undoAction');
    final undone = context.tRead('weanUndone', {'sow': sow.tagId});
    try {
      await breedings.recordWeaning(
        b.id,
        picked.weanedOn,
        reason: picked.reason,
        weanedCount: picked.weanedCount,
        why: picked.why,
        note: picked.note,
        backPen: picked.backPen,
      );
      await vax?.load(silent: true);
    } catch (error) {
      if (!mounted) return;
      final text = describeError(error);
      showSnack(context, text.isEmpty ? context.tRead('couldNotRecordWeaning') : text, isError: true);
      return;
    }
    if (!mounted) return;
    _reload();
    showSnackIn(
      overlay,
      message,
      actionLabel: undoLabel,
      long: true,
      onAction: () async {
        try {
          await breedings.clearWeaning(b.id);
          await vax?.load(silent: true);
          showSnackIn(overlay, undone);
          if (mounted) _reload();
        } catch (error) {
          showSnackIn(overlay, describeError(error), tone: SnackTone.error);
        }
      },
    );
  }

  /// [preset]: the reason already picked ('died' from a card's "Sow died?").
  Future<void> _archive(Sow sow, {String? preset}) async {
    final overlay = Overlay.of(context, rootOverlay: true);
    final undo = await archiveSowFlow(context, sow, preset: preset);
    if (undo == null || !mounted) return;
    final undone = context.tRead('archiveUndone', {'tag': sow.tagId});
    final failed = context.tRead('couldNotRestoreSow');
    final router = GoRouter.of(context);
    showSnack(
      context,
      context.tRead('sowArchivedToast', {'tag': sow.tagId}),
      actionLabel: context.tRead('undoAction'),
      onAction: () async {
        try {
          await undo();
          showSnackIn(overlay, undone);
          router.push('/sow/${sow.id}');
        } catch (_) {
          showSnackIn(overlay, failed, tone: SnackTone.error);
        }
      },
    );
    context.go('/sow');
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
          // ⋮ by stage: pregnant → "Pregnancy lost?"; nursing → "Record
          // weaning" (waiting for her check: Not pregnant is on her Now card).
          final today = todayString();
          final stage = sowStageOf(history, today);
          final current = sowLifecycleOf(history, today).breeding;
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
                  child: _TopBar(
                    sow: sow,
                    isOwner: isOwner,
                    onBack: _back,
                    onEdit: () => _edit(sow),
                    onArchive: () => _archive(sow),
                    onSowDied: () => _archive(sow, preset: 'died'),
                    onDelete: () => _delete(sow, history),
                    onPregnancyLost: !sow.archived && current != null && stage == SowStage.gestation
                        ? () => _pregnancyLost(current)
                        : null,
                    onRecordWeaning: !sow.archived && current != null && stage == SowStage.lactating
                        ? () => _recordWeaning(sow, current)
                        : null,
                  ),
                ),
                SliverList(
                  delegate: SliverChildListDelegate([
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          // Name, breed, how she's identified.
                          Text(
                            sow.tagId,
                            style: const TextStyle(
                              fontSize: 24,
                              fontWeight: FontWeight.w700,
                              color: AppColors.neutral900,
                            ),
                          ),
                          const SizedBox(height: 6),
                          Wrap(
                            spacing: 8,
                            runSpacing: 6,
                            crossAxisAlignment: WrapCrossAlignment.center,
                            children: [
                              Text(
                                sow.breed.isEmpty ? '—' : sow.breed,
                                style: const TextStyle(fontSize: 14, color: AppColors.neutral600),
                              ),
                              IdChip(
                                type: sow.idType,
                                looks: sow.looks,
                                pen: sow.pen,
                                boar: false,
                                onSet: isOwner ? () => _edit(sow) : null,
                              ),
                            ],
                          ),
                          const SizedBox(height: 14),
                          // Archived: no "now" — the banner, with Restore.
                          if (sow.archived)
                            _ArchivedBanner(sow: sow, onRestore: isOwner ? () => _restore(sow) : null)
                          else
                            SowNowCard(sow: sow, history: history, care: care),
                          const SizedBox(height: 14),
                          HighlightFrame(
                            markKey: JustDone.sow(sow.id),
                            child: SowFacts(sow: sow, history: history),
                          ),
                          const SizedBox(height: 14),
                          // Her care for the stage she's in now (the Now card
                          // already says care starts once she's confirmed).
                          if (vax != null)
                            SowStageCare(
                              sowBreedings: history,
                              records: care,
                              controller: vax,
                              dayOf: c.gestationDay,
                              showAwaitingNote: false,
                              onOpenHealth: () => context.push(
                                '/care',
                                extra: HealthVaccinationLaunch(sowId: sow.id),
                              ),
                            ),
                          ReproductiveHistory(
                            onEditFarrowing: isOwner
                                ? (b) => openFarrowingResultSheet(context, b, edit: true)
                                : null,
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

/// "← Sow details", then Edit and ⋮ (Archive / Sow died? / Delete). Same as
/// Web's header, as a phone top bar.
class _TopBar extends StatelessWidget {
  const _TopBar({
    required this.sow,
    required this.isOwner,
    required this.onBack,
    required this.onEdit,
    required this.onArchive,
    required this.onSowDied,
    required this.onDelete,
    this.onPregnancyLost,
    this.onRecordWeaning,
  });

  final Sow sow;
  final bool isOwner;
  final VoidCallback onBack;
  final VoidCallback onEdit;
  final VoidCallback onArchive;
  final VoidCallback onSowDied;
  final VoidCallback onDelete;

  /// Pregnant: "Pregnancy lost?" (null = not shown).
  final VoidCallback? onPregnancyLost;

  /// Nursing: "Record weaning" (null = not shown).
  final VoidCallback? onRecordWeaning;

  @override
  Widget build(BuildContext context) {
    PopupMenuItem<String> item(String value, LucideGlyph icon, String label, {Color color = AppColors.neutral700}) =>
        PopupMenuItem<String>(
          value: value,
          child: Row(
            children: [
              LucideIcon(icon, size: 18, color: color),
              const SizedBox(width: 12),
              Text(label, style: TextStyle(color: color)),
            ],
          ),
        );
    return Container(
      color: AppColors.white,
      child: SafeArea(
        bottom: false,
        child: Container(
          padding: const EdgeInsets.fromLTRB(8, 6, 8, 6),
          decoration: const BoxDecoration(
            border: Border(bottom: BorderSide(color: AppColors.neutral200)),
          ),
          child: Row(
            children: [
              IconButton(
                key: const Key('sowBack'),
                tooltip: context.t('back'),
                onPressed: onBack,
                icon: const LucideIcon(Lucide.arrowLeft, size: 22, color: AppColors.neutral900),
              ),
              Expanded(
                child: Text(
                  context.t('sowDetailsTitle'),
                  style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600, color: AppColors.neutral900),
                ),
              ),
              if (isOwner) ...[
                _SquareButton(
                  key: const Key('sowEdit'),
                  tooltip: context.t('edit'),
                  icon: Lucide.pencil,
                  onTap: onEdit,
                ),
                const SizedBox(width: 6),
                PopupMenuButton<String>(
                  key: const Key('sowMoreMenu'),
                  tooltip: context.t('moreActions'),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                  onSelected: (value) => switch (value) {
                    'lost' => onPregnancyLost?.call(),
                    'wean' => onRecordWeaning?.call(),
                    'archive' => onArchive(),
                    'died' => onSowDied(),
                    'delete' => onDelete(),
                    _ => null,
                  },
                  itemBuilder: (_) => [
                    if (onPregnancyLost != null) item('lost', Lucide.heartCrack, context.tRead('pregnancyLostButton')),
                    if (onRecordWeaning != null)
                      item('wean', pigGlyph(PigIconKind.sowWithPiglet), context.tRead('recordWeaningButton')),
                    if (!sow.archived) item('archive', Lucide.archive, context.tRead('archive')),
                    if (!sow.archived) item('died', Lucide.circleX, context.tRead('sowDiedLink')),
                    item('delete', Lucide.trash2, context.tRead('deleteSowMenuItem'), color: AppColors.red600),
                  ],
                  child: const _SquareButton(icon: Lucide.ellipsisVertical),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// A 40×40 rounded button with a thin border (Edit, ⋮).
class _SquareButton extends StatelessWidget {
  const _SquareButton({super.key, required this.icon, this.onTap, this.tooltip});

  final LucideGlyph icon;
  final VoidCallback? onTap;
  final String? tooltip;

  @override
  Widget build(BuildContext context) {
    final box = Container(
      width: 40,
      height: 40,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral200),
      ),
      child: LucideIcon(icon, size: 18, color: AppColors.neutral700),
    );
    if (onTap == null) return box;
    return Tooltip(
      message: tooltip ?? '',
      child: InkWell(onTap: onTap, borderRadius: BorderRadius.circular(12), child: box),
    );
  }
}

/// Archived: why and when, with Restore.
class _ArchivedBanner extends StatelessWidget {
  const _ArchivedBanner({required this.sow, this.onRestore});

  final Sow sow;
  final VoidCallback? onRestore;

  @override
  Widget build(BuildContext context) {
    return Container(
      key: const Key('sowArchivedBanner'),
      padding: const EdgeInsets.fromLTRB(14, 10, 10, 10),
      decoration: BoxDecoration(
        color: AppColors.amber50,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppColors.amber200),
      ),
      child: Row(
        children: [
          const LucideIcon(Lucide.archive, size: 16, color: AppColors.amber600),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              context.t('thisSowIsArchived') +
                  (sow.leftOn != null
                      // "Died Nov 3, 2026 · Sick · Found weak in the morning"
                      ? ' · ${archiveLine(context, sow, context.fmtDate, withNote: true)}'
                      : (sow.archivedAt != null ? ' · ${context.fmtDate(sow.archivedAt!.toIso8601String())}' : '') +
                          (sow.archiveReason != null ? ' · ${context.t(archiveReasonKey(sow.archiveReason!))}' : '') +
                          (sow.archiveReason == 'other' && (sow.archiveNote ?? '').isNotEmpty
                              ? ': ${sow.archiveNote}'
                              : '')),
              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: AppColors.amber900),
            ),
          ),
          if (onRestore != null)
            TextButton(
              key: const Key('sowRestore'),
              onPressed: onRestore,
              style: TextButton.styleFrom(
                backgroundColor: AppColors.blue600,
                foregroundColor: AppColors.white,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
              ),
              child: Text(context.t('restore')),
            ),
        ],
      ),
    );
  }
}

/// Her facts, a 2×2 grid: Registered · Weight · Farrowings · Last gestation
/// (her latest farrowing, else what was typed at registration), then Notes.
class SowFacts extends StatelessWidget {
  const SowFacts({super.key, required this.sow, required this.history});

  final Sow sow;
  final List<Breeding> history;

  @override
  Widget build(BuildContext context) {
    final farrowings = history.where((b) => b.completed).length;
    final done = [
      for (final b in history)
        if (b.completed && (b.farrowingDate ?? '').isNotEmpty) b,
    ]..sort((a, b) => b.farrowingDate!.compareTo(a.farrowingDate!));
    final last = done.firstOrNull;
    final (String lastGestation, bool muted, String? note) = last?.actualGestationDays != null
        ? (context.t('daysLeftShort', {'n': last!.actualGestationDays!}), false, null)
        : sow.previousGestationDays != null
        ? (context.t('daysLeftShort', {'n': sow.previousGestationDays!}), false, context.t('factFromRegistration'))
        : (context.t('factFirstPregnancy'), true, null);
    return Container(
      key: const Key('sowFacts'),
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppColors.neutral200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: SowFact(
                  label: context.t('factRegistered'),
                  value: sow.createdAt == null ? '—' : context.fmtDate(sow.createdAt!.toIso8601String()),
                ),
              ),
              Expanded(
                child: sow.weight.isEmpty
                    ? SowFact(label: context.t('weight'), value: context.t('factNotAdded'), muted: true)
                    : SowFact(label: context.t('weight'), value: sow.weight),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(child: SowFact(label: context.t('factFarrowings'), value: '$farrowings')),
              Expanded(
                child: SowFact(
                  key: const Key('factLastGestation'),
                  label: context.t('factLastGestation'),
                  value: lastGestation,
                  muted: muted,
                  note: note,
                ),
              ),
            ],
          ),
          if (sow.notes.trim().isNotEmpty) ...[
            const SizedBox(height: 14),
            const Divider(height: 1, color: AppColors.neutral100),
            const SizedBox(height: 12),
            _Kv(label: context.t('notes'), value: sow.notes.trim()),
          ],
        ],
      ),
    );
  }
}

class SowFact extends StatelessWidget {
  const SowFact({super.key, required this.label, required this.value, this.muted = false, this.note});

  final String label;
  final String value;
  final bool muted;
  final String? note;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: const TextStyle(fontSize: 12, color: AppColors.neutral500)),
        const SizedBox(height: 4),
        Text(
          value,
          style: TextStyle(
            fontSize: 16,
            fontWeight: muted ? FontWeight.w500 : FontWeight.w600,
            color: muted ? AppColors.neutral400 : AppColors.neutral900,
          ),
        ),
        if (note != null) Text(note!, style: const TextStyle(fontSize: 11, color: AppColors.neutral500)),
      ],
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
