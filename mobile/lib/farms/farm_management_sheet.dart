import 'dart:math';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/errors.dart';
import '../models/farm.dart';
import '../shared/widgets/confirm_dialog.dart';
import '../shared/widgets/primary_button.dart';
import '../shared/widgets/snack.dart';
import '../state/farm_controller.dart';

// Excludes visually-ambiguous characters (0/O, 1/I) so the code is easy to
// read back and retype correctly.
const _codeLetters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const _codeDigits = '23456789';

/// A fresh, random mixed-alphanumeric code for each Delete Farm attempt — the
/// Owner must type it back exactly to enable the Delete button. Guaranteed to
/// contain at least one letter and one digit.
String _generateConfirmationCode({int length = 6}) {
  final rnd = Random();
  final chars = <String>[
    _codeLetters[rnd.nextInt(_codeLetters.length)],
    _codeDigits[rnd.nextInt(_codeDigits.length)],
  ];
  const all = _codeLetters + _codeDigits;
  while (chars.length < length) {
    chars.add(all[rnd.nextInt(all.length)]);
  }
  chars.shuffle(rnd);
  return chars.join();
}

/// Figma Make (mobile) `modals/FarmManagementModal.tsx` → real `/api/farms`.
/// A bottom sheet with three views: the farm list, Add farm, and Edit farm.
Future<void> openFarmManagementSheet(BuildContext context) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: AppColors.white,
    barrierColor: Colors.black.withValues(alpha: 0.5),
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

  // Permanently delete a farm. Archiving first is NOT required. The backend
  // only allows this when the farm has zero remaining sows/boars/breedings/
  // tasks/health assessments — otherwise it rejects and the error message
  // (shown via the snackbar) tells the Owner why, and nothing is removed.
  Future<void> _delete(BuildContext context, Farm farm) async {
    final ok = await showDialog<bool>(
      context: context,
      barrierColor: Colors.black.withValues(alpha: 0.6),
      builder: (_) => const _FarmDeleteDialog(),
    );
    if (ok != true || !context.mounted) return;
    try {
      await context.read<FarmController>().deleteFarm(farm.id);
      if (context.mounted) showSnack(context, 'Farm deleted');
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
                PrimaryButton(label: 'Add New Farm', onPressed: onAdd),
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
                    onDelete: () => _delete(context, f),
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
                      onEdit: () => onEdit(f),
                      onRestore: () => _restore(context, f),
                      onDelete: () => _delete(context, f),
                    ),
                    const SizedBox(height: 10),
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
    required this.onDelete,
  });

  final Farm farm;
  final bool isCurrent;
  final bool canArchive;
  final VoidCallback onSwitch;
  final VoidCallback onEdit;
  final VoidCallback onArchive;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    // The current farm gets a subtle emerald wash + ring so it visually
    // stands out at a glance, on top of the "Current" badge. Every card uses
    // the same elevated white style as the rest of the app's cards (sow,
    // task, condition) instead of the flat, unbordered-looking grey box this
    // screen had before.
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: isCurrent ? AppColors.emerald50 : AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: isCurrent ? AppColors.emerald200 : AppColors.neutral100,
        ),
        boxShadow: const [
          BoxShadow(
              color: Color(0x0A000000), blurRadius: 3, offset: Offset(0, 1)),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.center,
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
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: Text(
                            farm.name,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w600,
                              color: AppColors.neutral900,
                            ),
                          ),
                        ),
                        if (isCurrent) ...[
                          const SizedBox(width: 8),
                          Container(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 9, vertical: 3),
                            decoration: BoxDecoration(
                              color: AppColors.emerald100,
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: const Text(
                              'Current',
                              style: TextStyle(
                                fontSize: 11,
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
                        padding: const EdgeInsets.only(top: 3),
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
          const SizedBox(height: 14),
          Row(
            mainAxisAlignment:
                isCurrent ? MainAxisAlignment.end : MainAxisAlignment.start,
            children: [
              if (!isCurrent) ...[
                Expanded(
                  child: ElevatedButton.icon(
                    onPressed: onSwitch,
                    style: ElevatedButton.styleFrom(
                      minimumSize: const Size.fromHeight(44),
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                    ),
                    icon: const Icon(Icons.chevron_right, size: 16),
                    label: const Text('Switch to'),
                  ),
                ),
                const SizedBox(width: 8),
              ],
              _FarmActionsMenu(
                isArchived: false,
                canArchive: canArchive,
                onEdit: onEdit,
                onArchiveOrRestore: onArchive,
                onDelete: onDelete,
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _ArchivedFarmRow extends StatelessWidget {
  const _ArchivedFarmRow({
    required this.farm,
    required this.onEdit,
    required this.onRestore,
    required this.onDelete,
  });

  final Farm farm;
  final VoidCallback onEdit;
  final VoidCallback onRestore;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      decoration: BoxDecoration(
        color: AppColors.neutral100,
        borderRadius: BorderRadius.circular(14),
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
          _FarmActionsMenu(
            isArchived: true,
            canArchive: true,
            onEdit: onEdit,
            onArchiveOrRestore: onRestore,
            onDelete: onDelete,
          ),
        ],
      ),
    );
  }
}

// Farm row actions — exactly Edit / Archive-Restore / Delete, matching the
// web Settings kebab. Archive-Restore is shown disabled (never hidden) when
// archiving isn't currently allowed (the Owner's last active farm), so the
// menu always has the same three items. Delete is always enabled — it does
// not require archiving first; the backend enforces the zero-records rule.
class _FarmActionsMenu extends StatelessWidget {
  const _FarmActionsMenu({
    required this.isArchived,
    required this.canArchive,
    required this.onEdit,
    required this.onArchiveOrRestore,
    required this.onDelete,
  });

  final bool isArchived;
  // For an active farm only: false when this is the Owner's last active farm
  // (the backend refuses to archive it) — ignored when isArchived.
  final bool canArchive;
  final VoidCallback onEdit;
  final VoidCallback onArchiveOrRestore;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final archiveEnabled = isArchived || canArchive;
    // Sized to match the 44px-tall "Switch to" button it sits beside, so the
    // two line up cleanly instead of the kebab's larger default tap target
    // making the row look lopsided.
    return SizedBox(
      width: 44,
      height: 44,
      child: PopupMenuButton<String>(
        padding: EdgeInsets.zero,
        icon:
            const Icon(Icons.more_vert, size: 18, color: AppColors.neutral500),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        onSelected: (value) {
          switch (value) {
            case 'edit':
              onEdit();
            case 'archive':
              onArchiveOrRestore();
            case 'delete':
              onDelete();
          }
        },
        itemBuilder: (context) => [
          const PopupMenuItem<String>(
            value: 'edit',
            child: Row(
              children: [
                Icon(Icons.edit_outlined,
                    size: 18, color: AppColors.neutral700),
                SizedBox(width: 12),
                Text('Edit'),
              ],
            ),
          ),
          PopupMenuItem<String>(
            value: 'archive',
            enabled: archiveEnabled,
            child: Builder(builder: (context) {
              final color = !archiveEnabled
                  ? AppColors.neutral300
                  : isArchived
                      ? AppColors.blue600
                      : AppColors.amber700;
              return Row(
                children: [
                  Icon(isArchived ? Icons.restore : Icons.archive_outlined,
                      size: 18, color: color),
                  const SizedBox(width: 12),
                  Text(isArchived ? 'Restore' : 'Archive',
                      style: TextStyle(color: color)),
                ],
              );
            }),
          ),
          // Delete does not require archiving first — it is always
          // available; the backend still refuses unless the farm has zero
          // remaining records.
          const PopupMenuItem<String>(
            value: 'delete',
            child: Row(
              children: [
                Icon(Icons.delete_outline, size: 18, color: AppColors.red600),
                SizedBox(width: 12),
                Text('Delete', style: TextStyle(color: AppColors.red600)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

// ── Delete confirmation (random code) ───────────────────────────────────────

/// Farm delete confirmation: a fresh random code is shown, and the Owner must
/// type it back exactly before "Delete Farm" enables. Mirrors the visual
/// language of [showConfirmDialog] (icon circle, rounded-16 card) plus the
/// code-entry step required for this specifically irreversible action.
class _FarmDeleteDialog extends StatefulWidget {
  const _FarmDeleteDialog();

  @override
  State<_FarmDeleteDialog> createState() => _FarmDeleteDialogState();
}

class _FarmDeleteDialogState extends State<_FarmDeleteDialog> {
  late final String _code = _generateConfirmationCode();
  final _controller = TextEditingController();
  String _input = '';

  @override
  void initState() {
    super.initState();
    _controller.addListener(() {
      setState(() => _input = _controller.text);
    });
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  bool get _matches => _input.trim().toUpperCase() == _code;

  @override
  Widget build(BuildContext context) {
    return Dialog(
      backgroundColor: AppColors.white,
      insetPadding: const EdgeInsets.symmetric(horizontal: 24),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 40,
                  height: 40,
                  alignment: Alignment.center,
                  decoration: const BoxDecoration(
                    color: AppColors.red100,
                    shape: BoxShape.circle,
                  ),
                  child: const Icon(Icons.delete_outline,
                      size: 20, color: AppColors.red600),
                ),
                const SizedBox(width: 12),
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Delete this farm?',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w600,
                          color: AppColors.neutral900,
                        ),
                      ),
                      SizedBox(height: 4),
                      Text(
                        'This permanently removes the farm. Only possible when '
                        'it has no sows, boars, breedings, tasks, or health '
                        'assessments left. This cannot be undone.',
                        style: TextStyle(
                          fontSize: 14,
                          height: 1.4,
                          color: AppColors.neutral500,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 20),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: AppColors.neutral50,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'To permanently delete this farm, type the code below:',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: AppColors.neutral700,
                    ),
                  ),
                  const SizedBox(height: 10),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.symmetric(vertical: 10),
                    decoration: BoxDecoration(
                      color: AppColors.white,
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(
                        color: AppColors.neutral300,
                        style: BorderStyle.solid,
                      ),
                    ),
                    child: Text(
                      _code,
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 22,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 6,
                        color: AppColors.neutral900,
                      ),
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _controller,
                    textAlign: TextAlign.center,
                    textCapitalization: TextCapitalization.characters,
                    autocorrect: false,
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w600,
                      letterSpacing: 3,
                    ),
                    decoration: const InputDecoration(hintText: 'Enter code'),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => Navigator.pop(context, false),
                    child: const Text('Cancel'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: ElevatedButton(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.red600,
                    ),
                    onPressed:
                        _matches ? () => Navigator.pop(context, true) : null,
                    child: const Text('Delete Farm'),
                  ),
                ),
              ],
            ),
          ],
        ),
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
                const SizedBox(height: 24),
                PrimaryButton(
                  label: 'Save Farm',
                  loading: _saving,
                  onPressed: _save,
                ),
              ],
            ),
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
    // Matches showAppBottomSheet's header exactly, so this sheet's chrome is
    // indistinguishable from every other sheet in the app.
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
            icon: const Icon(Icons.close,
                size: 20, color: AppColors.neutral600),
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
