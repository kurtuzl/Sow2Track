import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/errors.dart';
import '../models/farm.dart';
import '../shared/widgets/confirm_dialog.dart';
import '../shared/widgets/snack.dart';
import '../state/farm_controller.dart';

/// Figma Make (mobile) `modals/FarmManagementModal.tsx` → real `/api/farms`.
/// A bottom sheet with three views: the farm list, Add farm, and Edit farm.
Future<void> openFarmManagementSheet(BuildContext context) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: AppColors.white,
    barrierColor: Colors.black.withValues(alpha: 0.6),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (ctx) => Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(ctx).viewInsets.bottom),
      child: ConstrainedBox(
        constraints:
            BoxConstraints(maxHeight: MediaQuery.of(ctx).size.height * 0.9),
        child: const _FarmManagementSheet(),
      ),
    ),
  );
}

enum _View { list, add, edit }

class _FarmManagementSheet extends StatefulWidget {
  const _FarmManagementSheet();

  @override
  State<_FarmManagementSheet> createState() => _FarmManagementSheetState();
}

class _FarmManagementSheetState extends State<_FarmManagementSheet> {
  _View _view = _View.list;
  Farm? _editing;

  @override
  Widget build(BuildContext context) {
    switch (_view) {
      case _View.add:
        return _FarmForm(
          title: 'Add New Farm',
          onCancel: () => setState(() => _view = _View.list),
          onSave: (data) async {
            final farms = context.read<FarmController>();
            final messenger = ScaffoldMessenger.of(context);
            await farms.createFarm(
              name: data.name,
              location: data.location,
              contactNumber: data.contactNumber,
              description: data.description,
            );
            if (!mounted) return;
            messenger.showSnackBar(
              SnackBar(content: Text('"${data.name}" added')),
            );
            setState(() => _view = _View.list);
          },
        );
      case _View.edit:
        final farm = _editing!;
        return _FarmForm(
          title: 'Edit Farm',
          initial: (
            name: farm.name,
            location: farm.location,
            contactNumber: farm.contactNumber,
            description: farm.description,
          ),
          onCancel: () => setState(() {
            _editing = null;
            _view = _View.list;
          }),
          onSave: (data) async {
            final farms = context.read<FarmController>();
            final messenger = ScaffoldMessenger.of(context);
            await farms.updateFarm(
              farm.id,
              name: data.name,
              location: data.location,
              contactNumber: data.contactNumber,
              description: data.description,
            );
            if (!mounted) return;
            messenger.showSnackBar(
              const SnackBar(content: Text('Farm updated')),
            );
            setState(() {
              _editing = null;
              _view = _View.list;
            });
          },
        );
      case _View.list:
        return _FarmListView(
          onAdd: () => setState(() => _view = _View.add),
          onEdit: (farm) => setState(() {
            _editing = farm;
            _view = _View.edit;
          }),
        );
    }
  }
}

// ── Farm list ────────────────────────────────────────────────────────────────

class _FarmListView extends StatelessWidget {
  const _FarmListView({required this.onAdd, required this.onEdit});

  final VoidCallback onAdd;
  final ValueChanged<Farm> onEdit;

  Future<void> _switch(BuildContext context, Farm farm) async {
    final messenger = ScaffoldMessenger.of(context);
    final nav = Navigator.of(context);
    try {
      await context.read<FarmController>().switchFarm(farm.id);
      nav.pop();
      messenger.showSnackBar(SnackBar(content: Text('Switched to ${farm.name}')));
    } catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(describeError(error))));
    }
  }

  Future<void> _archive(BuildContext context, Farm farm) async {
    final ok = await showConfirmDialog(
      context,
      icon: Icons.warning_amber_rounded,
      iconColor: AppColors.amber600,
      iconBackground: AppColors.amber100,
      title: 'Archive this farm?',
      message:
          'The farm and its data will be archived. You can still switch to '
          'another farm.',
      confirmLabel: 'Archive',
      confirmColor: AppColors.amber600,
    );
    if (!ok || !context.mounted) return;
    try {
      await context.read<FarmController>().archiveFarm(farm.id);
      if (context.mounted) showSnack(context, 'Farm archived');
    } catch (error) {
      if (context.mounted) {
        showSnack(context, describeError(error), isError: true);
      }
    }
  }

  Future<void> _restore(BuildContext context, Farm farm) async {
    try {
      await context.read<FarmController>().restoreFarm(farm.id);
      if (context.mounted) showSnack(context, 'Farm restored');
    } catch (error) {
      if (context.mounted) {
        showSnack(context, describeError(error), isError: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final farm = context.watch<FarmController>();
    final active = farm.activeFarms;
    final archived = farm.archivedFarms;

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        _SheetHeader(
          title: 'Farm Management',
          onClose: () => Navigator.of(context).pop(),
        ),
        Flexible(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                ElevatedButton.icon(
                  onPressed: onAdd,
                  style: ElevatedButton.styleFrom(
                    minimumSize: const Size.fromHeight(48),
                  ),
                  icon: const Icon(Icons.add, size: 16),
                  label: const Text('Add New Farm'),
                ),
                const SizedBox(height: 24),
                _SectionLabel('Active Farms (${active.length})'),
                const SizedBox(height: 12),
                for (final f in active) ...[
                  _ActiveFarmCard(
                    farm: f,
                    isCurrent: f.id == farm.currentFarmId,
                    canArchive: active.length > 1,
                    onSwitch: () => _switch(context, f),
                    onEdit: () => onEdit(f),
                    onArchive: () => _archive(context, f),
                  ),
                  const SizedBox(height: 12),
                ],
                if (archived.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  _SectionLabel('Archived (${archived.length})'),
                  const SizedBox(height: 12),
                  for (final f in archived) ...[
                    _ArchivedFarmRow(
                      farm: f,
                      onRestore: () => _restore(context, f),
                    ),
                    const SizedBox(height: 8),
                  ],
                ],
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _ActiveFarmCard extends StatelessWidget {
  const _ActiveFarmCard({
    required this.farm,
    required this.isCurrent,
    required this.canArchive,
    required this.onSwitch,
    required this.onEdit,
    required this.onArchive,
  });

  final Farm farm;
  final bool isCurrent;
  final bool canArchive;
  final VoidCallback onSwitch;
  final VoidCallback onEdit;
  final VoidCallback onArchive;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.neutral50,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.neutral200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 40,
                height: 40,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: AppColors.emerald100,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Icon(Icons.savings_outlined,
                    size: 20, color: AppColors.emerald700),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: Text(
                            farm.name,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontWeight: FontWeight.w600,
                              color: AppColors.neutral900,
                            ),
                          ),
                        ),
                        if (isCurrent) ...[
                          const SizedBox(width: 8),
                          Container(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 8, vertical: 2),
                            decoration: BoxDecoration(
                              color: AppColors.emerald100,
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: const Text(
                              'Current',
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                color: AppColors.emerald700,
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                    if (farm.location.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 2),
                        child: Text(
                          farm.location,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 13,
                            color: AppColors.neutral500,
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              if (!isCurrent)
                Expanded(
                  child: ElevatedButton.icon(
                    onPressed: onSwitch,
                    style: ElevatedButton.styleFrom(
                      minimumSize: const Size.fromHeight(40),
                    ),
                    icon: const Icon(Icons.chevron_right, size: 16),
                    label: const Text('Switch to'),
                  ),
                ),
              if (!isCurrent) const SizedBox(width: 8),
              OutlinedButton.icon(
                onPressed: onEdit,
                style: OutlinedButton.styleFrom(
                  minimumSize: const Size.fromHeight(40),
                  foregroundColor: AppColors.neutral700,
                ),
                icon: const Icon(Icons.edit_outlined, size: 16),
                label: const Text('Edit'),
              ),
              if (canArchive) ...[
                const SizedBox(width: 8),
                OutlinedButton(
                  onPressed: onArchive,
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size(44, 40),
                    foregroundColor: AppColors.amber700,
                    side: const BorderSide(color: AppColors.amber200),
                  ),
                  child: const Icon(Icons.archive_outlined, size: 16),
                ),
              ],
            ],
          ),
        ],
      ),
    );
  }
}

class _ArchivedFarmRow extends StatelessWidget {
  const _ArchivedFarmRow({required this.farm, required this.onRestore});

  final Farm farm;
  final VoidCallback onRestore;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      decoration: BoxDecoration(
        color: AppColors.neutral100,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.neutral200),
      ),
      child: Row(
        children: [
          const Icon(Icons.archive_outlined,
              size: 16, color: AppColors.neutral400),
          const SizedBox(width: 12),
          Expanded(
            child: Text(
              farm.name,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 14, color: AppColors.neutral600),
            ),
          ),
          TextButton(
            onPressed: onRestore,
            child: const Text('Restore'),
          ),
        ],
      ),
    );
  }
}

// ── Farm form (add / edit) ───────────────────────────────────────────────────

typedef _FarmFormData = ({
  String name,
  String location,
  String contactNumber,
  String description,
});

class _FarmForm extends StatefulWidget {
  const _FarmForm({
    required this.title,
    required this.onSave,
    required this.onCancel,
    this.initial,
  });

  final String title;
  final _FarmFormData? initial;
  final Future<void> Function(_FarmFormData data) onSave;
  final VoidCallback onCancel;

  @override
  State<_FarmForm> createState() => _FarmFormState();
}

class _FarmFormState extends State<_FarmForm> {
  late final _name = TextEditingController(text: widget.initial?.name ?? '');
  late final _location =
      TextEditingController(text: widget.initial?.location ?? '');
  late final _contact =
      TextEditingController(text: widget.initial?.contactNumber ?? '');
  late final _description =
      TextEditingController(text: widget.initial?.description ?? '');
  bool _saving = false;

  @override
  void dispose() {
    _name.dispose();
    _location.dispose();
    _contact.dispose();
    _description.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (_name.text.trim().isEmpty) {
      showSnack(context, 'Farm name is required', isError: true);
      return;
    }
    setState(() => _saving = true);
    try {
      await widget.onSave((
        name: _name.text.trim(),
        location: _location.text.trim(),
        contactNumber: _contact.text.trim(),
        description: _description.text.trim(),
      ));
    } catch (error) {
      if (mounted) {
        setState(() => _saving = false);
        showSnack(context, describeError(error), isError: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        _SheetHeader(title: widget.title, onClose: widget.onCancel),
        Flexible(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                _field('Farm Name', _name, hint: 'e.g. Laguna Farm', required: true),
                const SizedBox(height: 16),
                _field('Location', _location, hint: 'e.g. Laguna, Philippines'),
                const SizedBox(height: 16),
                _field('Contact Number', _contact, hint: '+63 912 345 6789'),
                const SizedBox(height: 16),
                _field('Description', _description,
                    hint: 'Optional farm description', maxLines: 3),
              ],
            ),
          ),
        ),
        Container(
          decoration: const BoxDecoration(
            border: Border(top: BorderSide(color: AppColors.neutral200)),
          ),
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: _saving ? null : widget.onCancel,
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size.fromHeight(48),
                    foregroundColor: AppColors.neutral700,
                  ),
                  child: const Text('Cancel'),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: ElevatedButton(
                  onPressed: _saving ? null : _save,
                  style: ElevatedButton.styleFrom(
                    minimumSize: const Size.fromHeight(48),
                  ),
                  child: const Text('Save Farm'),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _field(
    String label,
    TextEditingController controller, {
    String? hint,
    bool required = false,
    int maxLines = 1,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        RichText(
          text: TextSpan(
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: AppColors.neutral700,
            ),
            children: [
              TextSpan(text: label),
              if (required)
                const TextSpan(
                  text: ' *',
                  style: TextStyle(color: AppColors.red500),
                ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        TextField(
          controller: controller,
          enabled: !_saving,
          maxLines: maxLines,
          decoration: InputDecoration(hintText: hint),
        ),
      ],
    );
  }
}

// ── shared bits ──────────────────────────────────────────────────────────────

class _SheetHeader extends StatelessWidget {
  const _SheetHeader({required this.title, required this.onClose});

  final String title;
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        border: Border(bottom: BorderSide(color: AppColors.neutral200)),
      ),
      padding: const EdgeInsets.fromLTRB(24, 14, 12, 14),
      child: Row(
        children: [
          Expanded(
            child: Text(
              title,
              style: const TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.w600,
                color: AppColors.neutral900,
              ),
            ),
          ),
          IconButton(
            onPressed: onClose,
            icon: const Icon(Icons.close, size: 20, color: AppColors.neutral600),
          ),
        ],
      ),
    );
  }
}

class _SectionLabel extends StatelessWidget {
  const _SectionLabel(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Align(
        alignment: Alignment.centerLeft,
        child: Text(
          text.toUpperCase(),
          style: const TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w600,
            color: AppColors.neutral500,
            letterSpacing: 0.5,
          ),
        ),
      );
}
