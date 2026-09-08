import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/date_utils.dart';
import '../core/errors.dart';
import '../models/boar.dart';
import '../models/breeding.dart';
import '../shared/widgets/app_scaffold.dart';
import '../shared/widgets/confirm_dialog.dart';
import '../shared/widgets/snack.dart';
import '../state/auth_controller.dart';
import '../state/boar_controller.dart';
import '../state/sow_controller.dart';
import 'sheets/add_boar_sheet.dart';
import 'sheets/add_sow_sheet.dart';
import 'sheets/edit_boar_sheet.dart';
import 'widgets/boar_list_card.dart';
import 'widgets/sow_list_card.dart';
import 'widgets/sow_stat_card.dart';

/// Sow & Boar Management — Figma `pages/SowProfile.tsx`. A Sows / Boars tab
/// switch; each tab lists its herd from real data (`GET /api/sows`,
/// `GET /api/boars`, both owner-scoped, Owner-only on the backend). Tapping a
/// boar opens an in-page Boar Details view (matching the mobile Figma).
class SowManagementScreen extends StatefulWidget {
  const SowManagementScreen({super.key});

  @override
  State<SowManagementScreen> createState() => _SowManagementScreenState();
}

enum _Tab { sows, boars }

class _SowManagementScreenState extends State<SowManagementScreen> {
  final _search = TextEditingController();
  String _query = '';
  _Tab _tab = _Tab.sows;
  String? _boarDetailId;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final sows = context.read<SowController>();
      if (!sows.initialised) sows.load();
      final boars = context.read<BoarController>();
      if (!boars.initialised) boars.load();
    });
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  void _switchTab(_Tab tab) {
    if (_tab == tab) return;
    setState(() {
      _tab = tab;
      _query = '';
      _search.clear();
    });
  }

  Future<void> _refresh() async {
    await Future.wait([
      context.read<SowController>().load(silent: true),
      context.read<BoarController>().load(silent: true),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    if (_boarDetailId != null) {
      return _BoarDetailView(
        boarId: _boarDetailId!,
        onBack: () => setState(() => _boarDetailId = null),
      );
    }

    final sows = context.watch<SowController>();
    final boars = context.watch<BoarController>();

    return AppScaffold(
      currentRoute: '/sow',
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            _HeaderBand(
              tab: _tab,
              sowCount: sows.activeSows.length,
              boarCount: boars.activeBoars.length,
              onTab: _switchTab,
              onRegister: () => _tab == _Tab.sows
                  ? openAddSowSheet(context)
                  : openAddBoarSheet(context),
            ),
            if (_tab == _Tab.sows)
              _SowsSection(
                controller: sows,
                search: _search,
                query: _query,
                onQuery: (v) => setState(() => _query = v),
              )
            else
              _BoarsSection(
                controller: boars,
                search: _search,
                query: _query,
                onQuery: (v) => setState(() => _query = v),
                onOpenBoar: (id) => setState(() => _boarDetailId = id),
              ),
          ],
        ),
      ),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Header band: title · count · Register button · Sows / Boars tab switch
// ─────────────────────────────────────────────────────────────────────────────

class _HeaderBand extends StatelessWidget {
  const _HeaderBand({
    required this.tab,
    required this.sowCount,
    required this.boarCount,
    required this.onTab,
    required this.onRegister,
  });

  final _Tab tab;
  final int sowCount;
  final int boarCount;
  final ValueChanged<_Tab> onTab;
  final VoidCallback onRegister;

  @override
  Widget build(BuildContext context) {
    final isOwner = context.watch<AuthController>().isOwner;

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(24, 20, 24, 16),
      decoration: const BoxDecoration(
        color: AppColors.white,
        border: Border(bottom: BorderSide(color: AppColors.neutral200)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Sow & Boar Management',
                      style: TextStyle(
                        fontSize: 24,
                        fontWeight: FontWeight.w700,
                        color: AppColors.neutral900,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '$sowCount ${sowCount == 1 ? 'sow' : 'sows'} · '
                      '$boarCount ${boarCount == 1 ? 'boar' : 'boars'}',
                      style: const TextStyle(
                        fontSize: 14,
                        color: AppColors.neutral500,
                      ),
                    ),
                  ],
                ),
              ),
              if (isOwner) ...[
                const SizedBox(width: 12),
                ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    minimumSize: Size.zero,
                    padding:
                        const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    textStyle: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                  onPressed: onRegister,
                  icon: const Icon(Icons.add, size: 16),
                  label: Text(tab == _Tab.sows ? 'Add Sow' : 'Add Boar'),
                ),
              ],
            ],
          ),
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(
              color: AppColors.neutral100,
              borderRadius: BorderRadius.circular(12),
            ),
            child: Row(
              children: [
                _TabButton(
                  label: 'Sows',
                  active: tab == _Tab.sows,
                  onTap: () => onTab(_Tab.sows),
                ),
                _TabButton(
                  label: 'Boars',
                  active: tab == _Tab.boars,
                  onTap: () => onTab(_Tab.boars),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _TabButton extends StatelessWidget {
  const _TabButton({
    required this.label,
    required this.active,
    required this.onTap,
  });

  final String label;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          alignment: Alignment.center,
          padding: const EdgeInsets.symmetric(vertical: 8),
          decoration: BoxDecoration(
            color: active ? AppColors.white : Colors.transparent,
            borderRadius: BorderRadius.circular(8),
            boxShadow: active
                ? const [
                    BoxShadow(
                      color: Color(0x14000000),
                      blurRadius: 2,
                      offset: Offset(0, 1),
                    ),
                  ]
                : null,
          ),
          child: Text(
            label,
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: active ? AppColors.neutral900 : AppColors.neutral500,
            ),
          ),
        ),
      ),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Sows tab
// ─────────────────────────────────────────────────────────────────────────────

class _SowsSection extends StatelessWidget {
  const _SowsSection({
    required this.controller,
    required this.search,
    required this.query,
    required this.onQuery,
  });

  final SowController controller;
  final TextEditingController search;
  final String query;
  final ValueChanged<String> onQuery;

  @override
  Widget build(BuildContext context) {
    final c = controller;

    if (!c.initialised && c.status == SowLoadStatus.loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 64),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    if (!c.initialised && c.status == SowLoadStatus.error) {
      return Padding(
        padding: const EdgeInsets.all(24),
        child: _ErrorBox(
          message: c.error ?? 'Could not load sows.',
          onRetry: c.load,
        ),
      );
    }

    final active = c.filterActive(query);
    final archived = c.archivedSows;
    final isOwner = context.watch<AuthController>().isOwner;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          color: AppColors.white,
          padding: const EdgeInsets.fromLTRB(24, 20, 24, 16),
          child: Column(
            children: [
              SowStatCards(
                inGestation: c.inGestationCount,
                open: c.openCount,
              ),
              const SizedBox(height: 16),
              TextField(
                controller: search,
                onChanged: onQuery,
                textInputAction: TextInputAction.search,
                decoration: const InputDecoration(
                  hintText: 'Search by sow number or breed...',
                  prefixIcon: Icon(Icons.search, color: AppColors.neutral400),
                ),
              ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (c.sows.isEmpty)
                const _EmptyBox(
                  icon: Icons.savings_outlined,
                  title: 'No sows registered yet',
                  message:
                      'Register your first sow to start tracking your herd.',
                )
              else if (active.isEmpty)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 48),
                  child: Center(
                    child: Text(
                      'No sows found matching your search',
                      style: TextStyle(color: AppColors.neutral500),
                    ),
                  ),
                )
              else
                for (final sow in active) ...[
                  SowListCard(
                    sow: sow,
                    onTap: () => context.push('/sow/${sow.id}', extra: sow),
                  ),
                  const SizedBox(height: 12),
                ],
              if (isOwner && archived.isNotEmpty)
                _ArchivedSowsSection(controller: c, query: query),
            ],
          ),
        ),
      ],
    );
  }
}

class _ArchivedSowsSection extends StatefulWidget {
  const _ArchivedSowsSection({required this.controller, required this.query});

  final SowController controller;
  final String query;

  @override
  State<_ArchivedSowsSection> createState() => _ArchivedSowsSectionState();
}

class _ArchivedSowsSectionState extends State<_ArchivedSowsSection> {
  bool _expanded = false;

  @override
  Widget build(BuildContext context) {
    final all = widget.controller.archivedSows;
    final filtered = widget.controller.filterArchived(widget.query);

    return _ArchivedShell(
      label: 'Archived Sows (${all.length})',
      expanded: _expanded,
      onToggle: () => setState(() => _expanded = !_expanded),
      emptyLabel: 'No archived sows match your search',
      filteredCount: filtered.length,
      children: [
        for (final sow in filtered) ...[
          ArchivedSowCard(
            sow: sow,
            onTap: () => context.push('/sow/${sow.id}', extra: sow),
          ),
          const SizedBox(height: 12),
        ],
      ],
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Boars tab
// ─────────────────────────────────────────────────────────────────────────────

class _BoarsSection extends StatelessWidget {
  const _BoarsSection({
    required this.controller,
    required this.search,
    required this.query,
    required this.onQuery,
    required this.onOpenBoar,
  });

  final BoarController controller;
  final TextEditingController search;
  final String query;
  final ValueChanged<String> onQuery;
  final ValueChanged<String> onOpenBoar;

  @override
  Widget build(BuildContext context) {
    final c = controller;

    if (!c.initialised && c.status == BoarLoadStatus.loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 64),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    if (!c.initialised && c.status == BoarLoadStatus.error) {
      return Padding(
        padding: const EdgeInsets.all(24),
        child: _ErrorBox(
          message: c.error ?? 'Could not load boars.',
          onRetry: c.load,
        ),
      );
    }

    final active = c.filterActive(query);
    final archived = c.archivedBoars;
    final isOwner = context.watch<AuthController>().isOwner;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          color: AppColors.white,
          padding: const EdgeInsets.fromLTRB(24, 20, 24, 16),
          child: Column(
            children: [
              IntrinsicHeight(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Expanded(
                      child: SowStatCard(
                        icon: Icons.fitness_center,
                        label: 'Total Boars',
                        value: c.activeBoars.length,
                        caption: 'All active boars',
                        background: AppColors.emerald50,
                        border: AppColors.emerald200,
                        strong: AppColors.emerald700,
                        soft: AppColors.emerald600,
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: SowStatCard(
                        icon: Icons.savings_outlined,
                        label: 'Total Breeding Attempts',
                        value: c.totalBreedingAttempts,
                        caption: 'Across all boars',
                        background: AppColors.blue50,
                        border: AppColors.blue200,
                        strong: AppColors.blue700,
                        soft: AppColors.blue600,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              TextField(
                controller: search,
                onChanged: onQuery,
                textInputAction: TextInputAction.search,
                decoration: const InputDecoration(
                  hintText: 'Search by boar number or breed...',
                  prefixIcon: Icon(Icons.search, color: AppColors.neutral400),
                ),
              ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (c.boars.isEmpty)
                const _EmptyBox(
                  icon: Icons.fitness_center,
                  title: 'No boars registered yet',
                  message:
                      'Register a boar so it can be selected when recording a '
                      'breeding.',
                )
              else if (active.isEmpty)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 48),
                  child: Center(
                    child: Text(
                      'No boars found',
                      style: TextStyle(color: AppColors.neutral500),
                    ),
                  ),
                )
              else
                for (final boar in active) ...[
                  BoarListCard(
                    boar: boar,
                    attemptCount: c.attemptCountFor(boar.id),
                    onTap: () => onOpenBoar(boar.id),
                  ),
                  const SizedBox(height: 12),
                ],
              if (isOwner && archived.isNotEmpty)
                _ArchivedBoarsSection(
                  controller: c,
                  query: query,
                  onOpenBoar: onOpenBoar,
                ),
            ],
          ),
        ),
      ],
    );
  }
}

class _ArchivedBoarsSection extends StatefulWidget {
  const _ArchivedBoarsSection({
    required this.controller,
    required this.query,
    required this.onOpenBoar,
  });

  final BoarController controller;
  final String query;
  final ValueChanged<String> onOpenBoar;

  @override
  State<_ArchivedBoarsSection> createState() => _ArchivedBoarsSectionState();
}

class _ArchivedBoarsSectionState extends State<_ArchivedBoarsSection> {
  bool _expanded = false;

  @override
  Widget build(BuildContext context) {
    final all = widget.controller.archivedBoars;
    final filtered = widget.controller.filterArchived(widget.query);

    return _ArchivedShell(
      label: 'Archived Boars (${all.length})',
      expanded: _expanded,
      onToggle: () => setState(() => _expanded = !_expanded),
      emptyLabel: 'No archived boars match your search',
      filteredCount: filtered.length,
      children: [
        for (final boar in filtered) ...[
          ArchivedBoarCard(
            boar: boar,
            attemptCount: widget.controller.attemptCountFor(boar.id),
            onTap: () => widget.onOpenBoar(boar.id),
          ),
          const SizedBox(height: 12),
        ],
      ],
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Boar Details — in-page view (mobile Figma `SowProfile` `view === "boar-detail"`)
// ─────────────────────────────────────────────────────────────────────────────

class _BoarDetailView extends StatelessWidget {
  const _BoarDetailView({required this.boarId, required this.onBack});

  final String boarId;
  final VoidCallback onBack;

  Future<void> _edit(BuildContext context, Boar boar) =>
      openEditBoarSheet(context, boar);

  Future<void> _archive(BuildContext context, Boar boar) async {
    final ok = await showConfirmDialog(
      context,
      icon: Icons.archive_outlined,
      iconColor: AppColors.amber600,
      iconBackground: AppColors.amber100,
      title: 'Archive this boar?',
      message: 'This boar will be removed from active boar management, but all '
          'records and history will be preserved.',
      confirmLabel: 'Archive',
      confirmColor: AppColors.amber500,
    );
    if (!ok || !context.mounted) return;
    try {
      await context.read<BoarController>().archiveBoar(boar.id);
      if (!context.mounted) return;
      showSnack(context, '${boar.boarNumber} archived');
      onBack();
    } catch (error) {
      if (!context.mounted) return;
      showSnack(context, describeError(error), isError: true);
    }
  }

  Future<void> _restore(BuildContext context, Boar boar) async {
    try {
      await context.read<BoarController>().restoreBoar(boar.id);
      if (!context.mounted) return;
      showSnack(context, '${boar.boarNumber} restored to active');
    } catch (error) {
      if (!context.mounted) return;
      showSnack(context, describeError(error), isError: true);
    }
  }

  Future<void> _delete(BuildContext context, Boar boar) async {
    final ok = await showConfirmDialog(
      context,
      icon: Icons.delete_outline,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: 'Delete this boar?',
      message: '${boar.boarNumber} will be permanently removed. Linked breeding '
          'records will remain.',
      confirmLabel: 'Delete',
      confirmColor: AppColors.red600,
    );
    if (!ok || !context.mounted) return;
    try {
      await context.read<BoarController>().deleteBoar(boar.id);
      if (!context.mounted) return;
      showSnack(context, 'Boar deleted successfully');
      onBack();
    } catch (error) {
      if (!context.mounted) return;
      showSnack(context, describeError(error), isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.watch<BoarController>();
    final boar = c.boarById(boarId);
    final isOwner = context.watch<AuthController>().isOwner;

    return Scaffold(
      backgroundColor: AppColors.neutral50,
      body: SafeArea(
        child: boar == null
            ? _BoarDetailShell(
                onBack: onBack,
                child: const Padding(
                  padding: EdgeInsets.symmetric(vertical: 64),
                  child: Center(child: Text('Boar not found')),
                ),
              )
            : _BoarDetailBody(
                boar: boar,
                history: c.breedingsForBoar(boar.id),
                attemptCount: c.attemptCountFor(boar.id),
                isOwner: isOwner,
                onBack: onBack,
                onEdit: () => _edit(context, boar),
                onArchive: () => _archive(context, boar),
                onRestore: () => _restore(context, boar),
                onDelete: () => _delete(context, boar),
              ),
      ),
    );
  }
}

class _BoarDetailShell extends StatelessWidget {
  const _BoarDetailShell({required this.onBack, required this.child});

  final VoidCallback onBack;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: EdgeInsets.zero,
      children: [
        Container(
          color: AppColors.white,
          padding: const EdgeInsets.fromLTRB(24, 16, 24, 16),
          child: _BackButton(onBack: onBack),
        ),
        child,
      ],
    );
  }
}

class _BackButton extends StatelessWidget {
  const _BackButton({required this.onBack});

  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onBack,
      child: const Padding(
        padding: EdgeInsets.symmetric(vertical: 4),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.arrow_back, size: 20, color: AppColors.neutral600),
            SizedBox(width: 8),
            Text('Back', style: TextStyle(color: AppColors.neutral600)),
          ],
        ),
      ),
    );
  }
}

class _BoarDetailBody extends StatelessWidget {
  const _BoarDetailBody({
    required this.boar,
    required this.history,
    required this.attemptCount,
    required this.isOwner,
    required this.onBack,
    required this.onEdit,
    required this.onArchive,
    required this.onRestore,
    required this.onDelete,
  });

  final Boar boar;
  final List<Breeding> history;
  final int attemptCount;
  final bool isOwner;
  final VoidCallback onBack;
  final VoidCallback onEdit;
  final VoidCallback onArchive;
  final VoidCallback onRestore;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final confirmed =
        history.where((b) => b.pregnancyStatus == Breeding.statusConfirmed).length;

    return ListView(
      padding: EdgeInsets.zero,
      children: [
        Container(
          width: double.infinity,
          color: AppColors.white,
          padding: const EdgeInsets.fromLTRB(24, 16, 24, 20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _BackButton(onBack: onBack),
              const SizedBox(height: 12),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          boar.boarNumber,
                          style: const TextStyle(
                            fontSize: 24,
                            fontWeight: FontWeight.w700,
                            color: AppColors.neutral900,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          boar.breed.isEmpty ? '—' : boar.breed,
                          style: const TextStyle(color: AppColors.neutral600),
                        ),
                      ],
                    ),
                  ),
                  if (isOwner)
                    _DetailActions(
                      archived: boar.archived,
                      onEdit: onEdit,
                      onArchive: onArchive,
                      onRestore: onRestore,
                      onDelete: onDelete,
                    ),
                ],
              ),
            ],
          ),
        ),
        if (boar.archived)
          Container(
            width: double.infinity,
            color: AppColors.amber50,
            padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 12),
            child: Row(
              children: [
                const Icon(Icons.archive_outlined,
                    size: 16, color: AppColors.amber600),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'This boar is archived'
                    '${boar.archivedAt != null ? ' · ${formatDate(boar.archivedAt!.toIso8601String())}' : ''}',
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w500,
                      color: AppColors.amber900,
                    ),
                  ),
                ),
              ],
            ),
          ),
        Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _Card(
                title: 'Boar Information',
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: _KV(
                            label: 'Registration Date',
                            value: formatDate(boar.registrationDate),
                          ),
                        ),
                        Expanded(
                          child: _KV(
                            label: 'Weight',
                            value: boar.weight.isEmpty
                                ? '—'
                                : '${boar.weight} kg',
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    Row(
                      children: [
                        Expanded(
                          child: _KV(
                            label: 'Total Breeding Attempts',
                            value: '$attemptCount',
                          ),
                        ),
                        Expanded(
                          child: _KV(
                            label: 'Confirmed',
                            value: '$confirmed',
                            valueColor: AppColors.emerald700,
                          ),
                        ),
                      ],
                    ),
                    if (boar.notes.isNotEmpty) ...[
                      const SizedBox(height: 16),
                      const Divider(height: 1, color: AppColors.neutral100),
                      const SizedBox(height: 16),
                      const _KV(label: 'Notes', value: ''),
                      Text(
                        boar.notes,
                        style: const TextStyle(color: AppColors.neutral900),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 24),
              _Card(
                title: 'Breeding History',
                child: history.isEmpty
                    ? const Text(
                        'No breeding records for this boar',
                        style: TextStyle(
                          fontSize: 14,
                          color: AppColors.neutral500,
                        ),
                      )
                    : Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          for (var i = 0; i < history.length; i++) ...[
                            if (i != 0) const SizedBox(height: 12),
                            _BoarHistoryEntry(
                              breeding: history[i],
                              attemptNumber: history.length - i,
                            ),
                          ],
                        ],
                      ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _DetailActions extends StatelessWidget {
  const _DetailActions({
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
        IconButton(
          onPressed: onEdit,
          icon: const Icon(Icons.edit_outlined),
          color: AppColors.emerald600,
          tooltip: 'Edit',
        ),
        IconButton(
          onPressed: archived ? onRestore : onArchive,
          icon: Icon(archived ? Icons.restore : Icons.archive_outlined),
          color: archived ? AppColors.blue600 : AppColors.amber600,
          tooltip: archived ? 'Restore' : 'Archive',
        ),
        PopupMenuButton<String>(
          icon: const Icon(Icons.more_vert, color: AppColors.neutral600),
          onSelected: (v) {
            if (v == 'delete') onDelete();
          },
          itemBuilder: (context) => const [
            PopupMenuItem(
              value: 'delete',
              child: Row(
                children: [
                  Icon(Icons.delete_outline, size: 18, color: AppColors.red600),
                  SizedBox(width: 12),
                  Text('Delete Boar', style: TextStyle(color: AppColors.red600)),
                ],
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _BoarHistoryEntry extends StatelessWidget {
  const _BoarHistoryEntry({
    required this.breeding,
    required this.attemptNumber,
  });

  final Breeding breeding;
  final int attemptNumber;

  @override
  Widget build(BuildContext context) {
    final b = breeding;
    final isActive = !b.completed;

    ({String label, Color fg, Color bg})? badge;
    if (isActive) {
      switch (b.pregnancyStatus) {
        case Breeding.statusPending:
          badge = (
            label: 'Pending Confirmation',
            fg: AppColors.amber700,
            bg: AppColors.amber50
          );
        case Breeding.statusUnsuccessful:
          badge = (
            label: 'Unsuccessful',
            fg: AppColors.red700,
            bg: AppColors.red50
          );
        default:
          badge = (
            label: 'In Gestation',
            fg: AppColors.emerald700,
            bg: AppColors.emerald50
          );
      }
    }

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: isActive ? AppColors.white : AppColors.neutral50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: isActive ? AppColors.neutral200 : AppColors.neutral100,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: RichText(
                  text: TextSpan(
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: AppColors.neutral700,
                    ),
                    children: [
                      TextSpan(text: 'Attempt #$attemptNumber — '),
                      TextSpan(
                        text: b.sowNumber,
                        style: const TextStyle(color: AppColors.neutral900),
                      ),
                    ],
                  ),
                ),
              ),
              if (badge != null)
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: badge.bg,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    badge.label,
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w500,
                      color: badge.fg,
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: _KV(
                  label: 'Breeding Date',
                  value: formatDate(b.breedingDate),
                ),
              ),
              Expanded(
                child: _KV(
                  label: 'Expected Farrowing',
                  value: formatDate(b.expectedFarrowingDate),
                ),
              ),
            ],
          ),
          if (!isActive) ...[
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: _KV(
                    label: 'Actual Farrowing',
                    value: b.farrowingDate != null
                        ? formatDate(b.farrowingDate)
                        : '—',
                  ),
                ),
                Expanded(
                  child: _KV(
                    label: 'Total Born',
                    value: b.totalBorn?.toString() ?? '—',
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: _KV(
                    label: 'Born Alive',
                    value: b.bornAlive?.toString() ?? '—',
                    valueColor: AppColors.emerald700,
                  ),
                ),
                Expanded(
                  child: _KV(
                    label: 'Stillborn',
                    value: '${b.stillborn ?? 0}',
                  ),
                ),
              ],
            ),
          ],
          if ((isActive ? b.notes : (b.farrowingNotes ?? '')).trim().isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Divider(height: 1, color: AppColors.neutral100),
                  const SizedBox(height: 8),
                  const Text(
                    'Notes',
                    style:
                        TextStyle(fontSize: 12, color: AppColors.neutral500),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    isActive ? b.notes : (b.farrowingNotes ?? ''),
                    style: const TextStyle(
                      fontSize: 14,
                      color: AppColors.neutral700,
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared bits
// ─────────────────────────────────────────────────────────────────────────────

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

class _KV extends StatelessWidget {
  const _KV({required this.label, required this.value, this.valueColor});

  final String label;
  final String value;
  final Color? valueColor;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: const TextStyle(fontSize: 13, color: AppColors.neutral500),
        ),
        if (value.isNotEmpty) ...[
          const SizedBox(height: 2),
          Text(
            value,
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w500,
              color: valueColor ?? AppColors.neutral900,
            ),
          ),
        ],
      ],
    );
  }
}

class _ArchivedShell extends StatelessWidget {
  const _ArchivedShell({
    required this.label,
    required this.expanded,
    required this.onToggle,
    required this.emptyLabel,
    required this.filteredCount,
    required this.children,
  });

  final String label;
  final bool expanded;
  final VoidCallback onToggle;
  final String emptyLabel;
  final int filteredCount;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 4),
        InkWell(
          onTap: onToggle,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Row(
              children: [
                const Icon(Icons.archive_outlined,
                    size: 16, color: AppColors.neutral500),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    label,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w500,
                      color: AppColors.neutral500,
                    ),
                  ),
                ),
                Text(
                  expanded ? 'Hide' : 'Show',
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.neutral500,
                  ),
                ),
              ],
            ),
          ),
        ),
        if (expanded) ...[
          const SizedBox(height: 8),
          if (filteredCount == 0)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 24),
              child: Center(
                child: Text(
                  emptyLabel,
                  style: const TextStyle(color: AppColors.neutral500),
                ),
              ),
            )
          else
            ...children,
        ],
      ],
    );
  }
}

class _EmptyBox extends StatelessWidget {
  const _EmptyBox({
    required this.icon,
    required this.title,
    required this.message,
  });

  final IconData icon;
  final String title;
  final String message;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 48),
      child: Column(
        children: [
          Icon(icon, size: 64, color: AppColors.neutral300),
          const SizedBox(height: 16),
          Text(
            title,
            style: const TextStyle(
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            message,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 14, color: AppColors.neutral500),
          ),
        ],
      ),
    );
  }
}

class _ErrorBox extends StatelessWidget {
  const _ErrorBox({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.red50,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.red200),
      ),
      child: Column(
        children: [
          Text(
            message,
            textAlign: TextAlign.center,
            style: const TextStyle(color: AppColors.red700),
          ),
          const SizedBox(height: 12),
          OutlinedButton(onPressed: onRetry, child: const Text('Retry')),
        ],
      ),
    );
  }
}
