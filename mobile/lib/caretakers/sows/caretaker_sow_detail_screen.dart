import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/live_refresh.dart';
import '../../core/api_exception.dart';
import '../../core/app_colors.dart';
import '../../core/errors.dart';
import '../../i18n/t.dart';
import '../../models/sow.dart';
import '../../core/care_summary.dart';
import '../../models/vaccination_record.dart';
import '../../sow/widgets/stage_care_card.dart';
import '../../state/vaccination_controller.dart';
import '../sow_condition/caretaker_health_screen.dart';
import '../../sow/widgets/reproductive_history.dart';
import '../../state/caretaker_sows_controller.dart';
import '../../state/my_home_controller.dart';
import '../../state/pregnancy_check_controller.dart';
import '../sow_condition/sheets/caretaker_assessment_history_sheet.dart';
import '../../core/date_utils.dart';
import '../../shared/widgets/lucide_icons.dart';
import '../../sow/sow_details_screen.dart' show SowFacts;
import '../../sow/widgets/identification_fields.dart' show IdChip;
import 'widgets/caretaker_sow_now_card.dart';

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
/// returns any non-archived sow of this caretaker's farm (every caretaker
/// works on the whole farm) — another farm's or an archived sow is a 404,
/// shown as a neutral "not available" state. GESTATION / REPRODUCTIVE
/// HISTORY come from the caretaker's own `/mine` breedings.
///
/// Reached from Caretaker Sow Management, the calendar (her Heat Check
/// task) or a sow-related notification's deep link.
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
    LiveRefresh.tick.addListener(_quietLoad);
  }

  @override
  void dispose() {
    LiveRefresh.tick.removeListener(_quietLoad);
    super.dispose();
  }

  /// The farm may have changed elsewhere: her page, re-read without the
  /// spinner (her breedings come with the app's own refresh).
  void _quietLoad() => _load(quiet: true);

  /// [quiet]: no spinner, and only "she's gone" (archived / not on this
  /// farm any more) replaces what is shown — other failures keep it.
  Future<void> _load({bool quiet = false}) async {
    if (!quiet) setState(() => _status = _DetailLoad.loading);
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
      if (quiet && !is404 && _sow != null) return;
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
    await _load(quiet: true);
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

/// The caretaker's sow page — the Owner's layout from their side: "Sow
/// details" with a "View only" tag (no Edit / ⋮), her name and ID, the Now
/// card (CaretakerSowNowCard), her facts, care and history (no edit menus).
/// Every caretaker sees every sow of the farm.
class _ReadyBody extends StatelessWidget {
  const _ReadyBody({
    required this.sow,
    required this.onBack,
    required this.onRefresh,
  });

  final Sow sow;
  final VoidCallback onBack;
  final Future<void> Function() onRefresh;

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: onRefresh,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.zero,
        children: [
          Container(
            padding: const EdgeInsets.fromLTRB(8, 6, 16, 6),
            decoration: const BoxDecoration(
              color: AppColors.white,
              border: Border(bottom: BorderSide(color: AppColors.neutral200)),
            ),
            child: Row(
              children: [
                IconButton(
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
                Container(
                  key: const Key('ctViewOnly'),
                  padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                  decoration: BoxDecoration(
                    color: AppColors.neutral100,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    context.t('ctViewOnly'),
                    style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.neutral600),
                  ),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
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
    final sowBreedings = home.breedings.where((b) => b.sowId == sow.id).toList();
    final vax = context.watch<MyVaccinationController?>();
    final care = [
      for (final r in vax?.records ?? const <VaccinationRecord>[])
        if (r.sowId == sow.id) r,
    ];
    final currentCareId = currentCareBreedingId(sowBreedings);
    final checks = watchPregnancyChecks<MyPregnancyCheckController>(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          sow.tagId,
          style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w700, color: AppColors.neutral900),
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
            IdChip(type: sow.idType, looks: sow.looks, pen: sow.pen, boar: false),
          ],
        ),
        const SizedBox(height: 14),
        // Every caretaker works on the whole farm (no sow assignment since
        // 2026-10-18): what only some may do (her farrowing, a given task, a
        // pregnancy decision) is checked in the card.
        CaretakerSowNowCard(sow: sow, history: sowBreedings, care: care),
        const SizedBox(height: 14),
        SowFacts(sow: sow, history: sowBreedings),
        const SizedBox(height: 14),
        // Her care for the stage she's in now (each item says who does it).
        if (vax != null)
          SowStageCare(
            sowBreedings: sowBreedings,
            records: care,
            controller: vax,
            dayOf: home.gestationDay,
            showAwaitingNote: false,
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



