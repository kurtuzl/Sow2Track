import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../shared/widgets/app_scaffold.dart';
import '../state/auth_controller.dart';
import '../state/sow_controller.dart';
import 'sheets/add_sow_sheet.dart';
import 'widgets/sow_list_card.dart';
import 'widgets/sow_stat_card.dart';

/// Sow Management — Figma `pages/SowProfile.tsx`. Real data via
/// `GET /api/sows` (owner-scoped, Owner-only on the backend).
class SowManagementScreen extends StatefulWidget {
  const SowManagementScreen({super.key});

  @override
  State<SowManagementScreen> createState() => _SowManagementScreenState();
}

class _SowManagementScreenState extends State<SowManagementScreen> {
  final _search = TextEditingController();
  String _query = '';

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final c = context.read<SowController>();
      if (!c.initialised) c.load();
    });
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.watch<SowController>();

    return AppScaffold(
      currentRoute: '/sow',
      body: RefreshIndicator(
        onRefresh: () => c.load(silent: true),
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            _HeaderBand(
              controller: c,
              searchController: _search,
              onQueryChanged: (v) => setState(() => _query = v),
            ),
            _Content(controller: c, query: _query),
          ],
        ),
      ),
    );
  }
}

class _HeaderBand extends StatelessWidget {
  const _HeaderBand({
    required this.controller,
    required this.searchController,
    required this.onQueryChanged,
  });

  final SowController controller;
  final TextEditingController searchController;
  final ValueChanged<String> onQueryChanged;

  @override
  Widget build(BuildContext context) {
    final activeCount = controller.activeSows.length;

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(24, 20, 24, 24),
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
                      'Sow Management',
                      style: TextStyle(
                        fontSize: 24,
                        fontWeight: FontWeight.w700,
                        color: AppColors.neutral900,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      controller.initialised
                          ? '$activeCount ${activeCount == 1 ? 'sow' : 'sows'} active'
                          : ' ',
                      style: const TextStyle(
                        fontSize: 14,
                        color: AppColors.neutral600,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              ElevatedButton.icon(
                style: ElevatedButton.styleFrom(
                  minimumSize: Size.zero,
                  padding: const EdgeInsets.symmetric(
                      horizontal: 16, vertical: 10),
                  tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                  textStyle: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w500,
                  ),
                ),
                onPressed: () => openAddSowSheet(context),
                icon: const Icon(Icons.add, size: 16),
                label: const Text('Add Sow'),
              ),
            ],
          ),
          const SizedBox(height: 16),
          SowStatCards(
            inGestation: controller.inGestationCount,
            open: controller.openCount,
          ),
          const SizedBox(height: 16),
          TextField(
            controller: searchController,
            onChanged: onQueryChanged,
            textInputAction: TextInputAction.search,
            decoration: const InputDecoration(
              hintText: 'Search by sow number or breed...',
              prefixIcon: Icon(Icons.search, color: AppColors.neutral400),
            ),
          ),
        ],
      ),
    );
  }
}

class _Content extends StatelessWidget {
  const _Content({required this.controller, required this.query});

  final SowController controller;
  final String query;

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

    if (c.sows.isEmpty) {
      return _EmptyHerd(onAdd: () => openAddSowSheet(context));
    }

    final active = c.filterActive(query);
    final archived = c.archivedSows;
    final isOwner = context.watch<AuthController>().isOwner;

    return Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (active.isEmpty)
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
            _ArchivedSection(controller: c, query: query),
        ],
      ),
    );
  }
}

class _ArchivedSection extends StatefulWidget {
  const _ArchivedSection({required this.controller, required this.query});

  final SowController controller;
  final String query;

  @override
  State<_ArchivedSection> createState() => _ArchivedSectionState();
}

class _ArchivedSectionState extends State<_ArchivedSection> {
  bool _expanded = false;

  @override
  Widget build(BuildContext context) {
    final all = widget.controller.archivedSows;
    final filtered = widget.controller.filterArchived(widget.query);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 4),
        InkWell(
          onTap: () => setState(() => _expanded = !_expanded),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Row(
              children: [
                const Icon(Icons.archive_outlined,
                    size: 16, color: AppColors.neutral500),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Archived Sows (${all.length})',
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w500,
                      color: AppColors.neutral500,
                    ),
                  ),
                ),
                Text(
                  _expanded ? 'Hide' : 'Show',
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.neutral500,
                  ),
                ),
              ],
            ),
          ),
        ),
        if (_expanded) ...[
          const SizedBox(height: 8),
          if (filtered.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 24),
              child: Center(
                child: Text(
                  'No archived sows match your search',
                  style: TextStyle(color: AppColors.neutral500),
                ),
              ),
            )
          else
            for (final sow in filtered) ...[
              ArchivedSowCard(
                sow: sow,
                onTap: () => context.push('/sow/${sow.id}', extra: sow),
              ),
              const SizedBox(height: 12),
            ],
        ],
      ],
    );
  }
}

class _EmptyHerd extends StatelessWidget {
  const _EmptyHerd({required this.onAdd});

  final VoidCallback onAdd;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(24, 64, 24, 64),
      child: Column(
        children: [
          const Icon(Icons.savings_outlined,
              size: 64, color: AppColors.neutral300),
          const SizedBox(height: 16),
          const Text(
            'No sows registered yet',
            style: TextStyle(
              fontWeight: FontWeight.w600,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 8),
          const Text(
            'Register your first sow to start tracking your herd.',
            textAlign: TextAlign.center,
            style: TextStyle(fontSize: 14, color: AppColors.neutral500),
          ),
          const SizedBox(height: 16),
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
            onPressed: onAdd,
            icon: const Icon(Icons.add, size: 16),
            label: const Text('Add Sow'),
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
