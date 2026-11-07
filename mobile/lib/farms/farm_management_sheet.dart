import 'package:flutter/material.dart';
import '../shared/widgets/scroll_hint.dart';
import '../core/motion.dart';

import '../shared/widgets/lucide_icons.dart';

import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/confirmation_code.dart';
import '../core/errors.dart';
import '../i18n/t.dart';
import '../models/farm.dart';
import '../shared/widgets/confirm_dialog.dart';
import '../shared/widgets/snack.dart';
import '../shared/widgets/form_notes.dart';
import '../state/farm_controller.dart';
import '../shared/widgets/farm_icon.dart';

/// Figma Make (mobile) `modals/FarmManagementModal.tsx` → real `/api/farms`.
/// A bottom sheet with three views: the farm list, Add farm, and Edit farm.
Future<void> openFarmManagementSheet(BuildContext context) {
  return showModalBottomSheet<void>(
    context: context,
    sheetAnimationStyle: sheetAnimation,
    isScrollControlled: true,
    backgroundColor: AppColors.white,
    barrierColor: Colors.black.withValues(alpha: 0.6),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (ctx) => Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(ctx).viewInsets.bottom),
      child: const _FarmManagementSheet(),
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

  // The list view is shorter (max 82% of the screen) than the add/edit forms
  // (max 92%), matching the Figma spec for each view.
  double _maxHeightFraction() => _view == _View.list ? 0.82 : 0.92;

  @override
  Widget build(BuildContext context) {
    late final Widget child;
    switch (_view) {
      case _View.add:
        child = _FarmForm(
          title: context.t('addNewFarm'),
          onCancel: () => setState(() => _view = _View.list),
          onSave: (data) async {
            final farms = context.read<FarmController>();
            final overlay = Overlay.of(context, rootOverlay: true);
            await farms.createFarm(
              name: data.name,
              location: data.location,
              contactNumber: data.contactNumber,
              description: data.description,
            );
            if (!context.mounted) return;
            showSnackIn(
              overlay,
              context.tRead('farmCreatedSuccess', {'name': data.name}),
            );
            setState(() => _view = _View.list);
          },
        );
      case _View.edit:
        final farm = _editing!;
        child = _FarmForm(
          title: context.t('editFarm'),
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
            final overlay = Overlay.of(context, rootOverlay: true);
            await farms.updateFarm(
              farm.id,
              name: data.name,
              location: data.location,
              contactNumber: data.contactNumber,
              description: data.description,
            );
            if (!context.mounted) return;
            showSnackIn(overlay, context.tRead('farmUpdatedSuccess'));
            setState(() {
              _editing = null;
              _view = _View.list;
            });
          },
        );
      case _View.list:
        child = _FarmListView(
          onAdd: () => setState(() => _view = _View.add),
          onEdit: (farm) => setState(() {
            _editing = farm;
            _view = _View.edit;
          }),
        );
    }

    return ConstrainedBox(
      constraints: BoxConstraints(
        maxHeight: MediaQuery.of(context).size.height * _maxHeightFraction(),
      ),
      child: child,
    );
  }
}

// A pill-shaped drag handle at the top of the sheet, above every header.
class _DragHandle extends StatelessWidget {
  const _DragHandle();

  @override
  Widget build(BuildContext context) {
    return const Padding(
      padding: EdgeInsets.only(top: 12, bottom: 4),
      child: Center(
        child: SizedBox(
          width: 40,
          height: 4,
          child: DecoratedBox(
            decoration: BoxDecoration(
              color: AppColors.neutral300,
              borderRadius: BorderRadius.all(Radius.circular(999)),
            ),
          ),
        ),
      ),
    );
  }
}

// ── Farm list ────────────────────────────────────────────────────────────────

class _FarmListView extends StatelessWidget {
  const _FarmListView({required this.onAdd, required this.onEdit});

  final VoidCallback onAdd;
  final ValueChanged<Farm> onEdit;

  Future<void> _switch(BuildContext context, Farm farm) async {
    final overlay = Overlay.of(context, rootOverlay: true);
    final nav = Navigator.of(context);
    final switchedMessage = context.tRead('switchedToFarm', {
      'name': farm.name,
    });
    try {
      await context.read<FarmController>().switchFarm(farm.id);
      nav.pop();
      showSnackIn(overlay, switchedMessage);
    } catch (error) {
      showSnackIn(overlay, describeError(error), tone: SnackTone.error);
    }
  }

  Future<void> _archive(BuildContext context, Farm farm) async {
    final ok = await showConfirmDialog(
      context,
      icon: Lucide.triangleAlert,
      iconColor: AppColors.amber600,
      iconBackground: AppColors.amber100,
      title: context.tRead('archiveThisFarmTitle'),
      message: context.tRead('archiveFarmMobileDescription'),
      confirmLabel: context.tRead('archive'),
      confirmColor: AppColors.amber600,
    );
    if (!ok || !context.mounted) return;
    try {
      await context.read<FarmController>().archiveFarm(farm.id);
      if (context.mounted) {
        showSnack(context, context.tRead('farmArchivedToast'));
      }
    } catch (error) {
      if (context.mounted) {
        showSnack(context, describeError(error), isError: true);
      }
    }
  }

  Future<void> _restore(BuildContext context, Farm farm) async {
    try {
      await context.read<FarmController>().restoreFarm(farm.id);
      if (context.mounted) {
        showSnack(context, context.tRead('farmRestoredToast'));
      }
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
      animationStyle: dialogAnimation,
      barrierColor: Colors.black.withValues(alpha: 0.6),
      builder: (_) => const _FarmDeleteDialog(),
    );
    if (ok != true || !context.mounted) return;
    try {
      await context.read<FarmController>().deleteFarm(farm.id);
      if (context.mounted) {
        showSnack(context, context.tRead('farmDeletedToast'));
      }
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
        const _DragHandle(),
        _SheetHeader(
          title: context.t('farmManagementTitle'),
          subtitle: context.t('manageFarmsSubtitle'),
          iconSize: 44,
          iconRadius: 16,
          titleFontSize: 17,
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
          onClose: () => Navigator.of(context).pop(),
        ),
        Flexible(
          child: HintedScrollView(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                ElevatedButton.icon(
                  onPressed: onAdd,
                  style: ElevatedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(16),
                    ),
                    textStyle: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  icon: const LucideIcon(Lucide.plus, size: 20),
                  label: Text(context.t('addNewFarm')),
                ),
                const SizedBox(height: 20),
                Text(
                  context.t('activeFarmsCount', {'n': active.length}),
                  style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: AppColors.neutral700,
                  ),
                ),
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
                  const SizedBox(height: 8),
                  Text(
                    context.t('archivedFarmsCount', {'n': archived.length}),
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: AppColors.neutral400,
                    ),
                  ),
                  const SizedBox(height: 12),
                  for (final f in archived) ...[
                    _ArchivedFarmRow(
                      farm: f,
                      onEdit: () => onEdit(f),
                      onRestore: () => _restore(context, f),
                      onDelete: () => _delete(context, f),
                    ),
                    const SizedBox(height: 8),
                  ],
                ],
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 16,
                    vertical: 14,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.neutral100,
                    borderRadius: BorderRadius.circular(16),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const LucideIcon(
                        Lucide.info,
                        size: 16,
                        color: AppColors.neutral400,
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Text(
                          context.t('addMultipleFarmsHint'),
                          style: const TextStyle(
                            fontSize: 12,
                            height: 1.5,
                            color: AppColors.neutral500,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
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
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      decoration: BoxDecoration(
        color: isCurrent ? AppColors.emerald50 : AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: isCurrent ? AppColors.emerald200 : AppColors.neutral200,
        ),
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
                  color: isCurrent
                      ? AppColors.emerald100
                      : AppColors.neutral100,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: LucideIcon(
                  farmGlyph,
                  size: 20,
                  color: isCurrent
                      ? AppColors.emerald700
                      : AppColors.neutral500,
                ),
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
                              horizontal: 8,
                              vertical: 2,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.emerald100,
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const LucideIcon(
                                  Lucide.check,
                                  size: 10,
                                  color: AppColors.emerald700,
                                ),
                                const SizedBox(width: 3),
                                Text(
                                  context.t('current'),
                                  style: const TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w600,
                                    color: AppColors.emerald700,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ],
                    ),
                    Padding(
                      padding: const EdgeInsets.only(top: 2),
                      child: Text(
                        farm.location.isEmpty
                            ? context.t('noLocationSet')
                            : farm.location,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.neutral400,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              _FarmActionsMenu(
                isArchived: false,
                canArchive: canArchive,
                onEdit: onEdit,
                onArchiveOrRestore: onArchive,
                onDelete: onDelete,
              ),
            ],
          ),
          if (!isCurrent)
            Padding(
              padding: const EdgeInsets.only(left: 52, top: 12),
              // Figma's button is `inline-flex` — sized to its content, not
              // stretched to the card width. The outer card Column uses
              // CrossAxisAlignment.stretch for everything else, so this needs
              // an explicit Align to opt back out of that and hug its label.
              child: Align(
                alignment: Alignment.centerLeft,
                child: OutlinedButton.icon(
                  onPressed: onSwitch,
                  style: OutlinedButton.styleFrom(
                    side: const BorderSide(color: AppColors.emerald600),
                    foregroundColor: AppColors.emerald600,
                    minimumSize: Size.zero,
                    padding: const EdgeInsets.symmetric(
                      horizontal: 16,
                      vertical: 8,
                    ),
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                    textStyle: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  icon: const LucideIcon(Lucide.refreshCw, size: 14),
                  label: Text(context.t('switchButton')),
                ),
              ),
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
    return Opacity(
      opacity: 0.6,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        decoration: BoxDecoration(
          color: AppColors.neutral100,
          borderRadius: BorderRadius.circular(16),
        ),
        child: Row(
          children: [
            Container(
              width: 36,
              height: 36,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: AppColors.neutral200,
                borderRadius: BorderRadius.circular(12),
              ),
              child: const LucideIcon(
                Lucide.archive,
                size: 16,
                color: AppColors.neutral500,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                farm.name,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w500,
                  color: AppColors.neutral500,
                ),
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
      ),
    );
  }
}

// Farm row actions — exactly Edit / Archive-Restore / Delete, matching the
// web Settings kebab. Archive-Restore is shown disabled (never hidden) when
// archiving isn't currently allowed (the Owner's last active farm), so the
// menu always has the same three items. Delete is always enabled — it does
// not require archiving first; the backend enforces the zero-records rule.
//
// The Figma mock for this modal only draws Edit/Archive in its three-dot
// menu (a design-tool limitation — it never modeled the archived/Restore or
// Delete states). Delete is kept here in every case so the feature doesn't
// regress: only Edit/Archive/Restore are Figma-specified, Delete is carried
// over unchanged from the existing app behavior.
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
    return SizedBox(
      width: 32,
      height: 32,
      child: PopupMenuButton<String>(
        padding: EdgeInsets.zero,
        icon: const LucideIcon(
          Lucide.ellipsisVertical,
          size: 16,
          color: AppColors.neutral400,
        ),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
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
          PopupMenuItem<String>(
            value: 'edit',
            child: Row(
              children: [
                const LucideIcon(
                  Lucide.pencil,
                  size: 18,
                  color: AppColors.neutral700,
                ),
                const SizedBox(width: 12),
                Text(context.tRead('edit')),
              ],
            ),
          ),
          PopupMenuItem<String>(
            value: 'archive',
            enabled: archiveEnabled,
            child: Builder(
              builder: (context) {
                final color = !archiveEnabled
                    ? AppColors.neutral300
                    : isArchived
                    ? AppColors.blue600
                    : AppColors.amber700;
                return Row(
                  children: [
                    LucideIcon(
                      isArchived ? Lucide.rotateCcw : Lucide.archive,
                      size: 18,
                      color: color,
                    ),
                    const SizedBox(width: 12),
                    Text(
                      isArchived
                          ? context.tRead('restore')
                          : context.tRead('archive'),
                      style: TextStyle(color: color),
                    ),
                  ],
                );
              },
            ),
          ),
          // Delete does not require archiving first — it is always
          // available; the backend still refuses unless the farm has zero
          // remaining records.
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
                  context.tRead('delete'),
                  style: const TextStyle(color: AppColors.red600),
                ),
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
  late final String _code = generateConfirmationCode();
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
                  child: const LucideIcon(
                    Lucide.trash2,
                    size: 20,
                    color: AppColors.red600,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        context.t('deleteThisFarmTitle'),
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w600,
                          color: AppColors.neutral900,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        context.t('deleteFarmLongWarning'),
                        style: const TextStyle(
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
                  Text(
                    context.t('typeCodeToDeleteFarm'),
                    style: const TextStyle(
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
                    decoration: InputDecoration(
                      hintText: context.t('enterCodePlaceholder'),
                    ),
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
                    child: Text(context.t('cancel')),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: ElevatedButton(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.red600,
                    ),
                    onPressed: _matches
                        ? () => Navigator.pop(context, true)
                        : null,
                    child: Text(context.t('deleteFarm')),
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
  late final _location = TextEditingController(
    text: widget.initial?.location ?? '',
  );
  late final _contact = TextEditingController(
    text: widget.initial?.contactNumber ?? '',
  );
  late final _description = TextEditingController(
    text: widget.initial?.description ?? '',
  );
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    // "Still needed" follows what's typed.
    _name.addListener(() {
      if (mounted) setState(() {});
    });
  }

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
      showSnack(context, context.tRead('farmNameRequired'), isError: true);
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
        const _DragHandle(),
        _SheetHeader(
          title: widget.title,
          subtitle: context.t('fillInFarmDetails'),
          iconSize: 40,
          iconRadius: 12,
          titleFontSize: 18,
          padding: const EdgeInsets.fromLTRB(24, 12, 20, 16),
          showBottomBorder: true,
          onClose: widget.onCancel,
        ),
        Flexible(
          child: HintedScrollView(
            padding: const EdgeInsets.fromLTRB(24, 20, 24, 20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                _field(
                  context.t('farmNameLabel'),
                  _name,
                  hint: context.t('farmNameExamplePlaceholder'),
                  required: true,
                ),
                const SizedBox(height: 16),
                _field(
                  context.t('locationLabel'),
                  _location,
                  hint: context.t('locationExamplePlaceholder'),
                  icon: Lucide.mapPin,
                ),
                const SizedBox(height: 16),
                _field(
                  context.t('contactNumber'),
                  _contact,
                  hint: context.t('contactNumberExamplePlaceholder'),
                  icon: Lucide.phone,
                ),
                const SizedBox(height: 16),
                _field(
                  context.t('descriptionLabel'),
                  _description,
                  hint: context.t('briefDescriptionPlaceholder'),
                  icon: Lucide.fileText,
                  maxLines: 3,
                ),
              ],
            ),
          ),
        ),
        // "Still needed: Farm Name" until it's typed.
        StillNeeded(
          items: [if (_name.text.trim().isEmpty) context.t('farmNameLabel')],
        ),
        Container(
          decoration: const BoxDecoration(
            border: Border(top: BorderSide(color: AppColors.neutral100)),
          ),
          padding: const EdgeInsets.fromLTRB(24, 16, 24, 16),
          child: Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: _saving ? null : widget.onCancel,
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size.fromHeight(48),
                    foregroundColor: AppColors.neutral600,
                    side: const BorderSide(color: AppColors.neutral200),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                  child: Text(context.t('cancel')),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: ElevatedButton(
                  onPressed: _saving || _name.text.trim().isEmpty
                      ? null
                      : _save,
                  style: ElevatedButton.styleFrom(
                    minimumSize: const Size.fromHeight(48),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                  child: _saving
                      ? const SizedBox(
                          height: 18,
                          width: 18,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            valueColor: AlwaysStoppedAnimation<Color>(
                              AppColors.white,
                            ),
                          ),
                        )
                      : Text(context.t('saveFarmButton')),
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
    LucideGlyph? icon,
    bool required = false,
    int maxLines = 1,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        RichText(
          text: TextSpan(
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: AppColors.neutral500,
              letterSpacing: 0.3,
            ),
            children: [
              TextSpan(text: label.toUpperCase()),
              if (required)
                const TextSpan(
                  text: ' *',
                  style: TextStyle(color: AppColors.red500),
                ),
            ],
          ),
        ),
        const SizedBox(height: 6),
        TextField(
          controller: controller,
          enabled: !_saving,
          maxLines: maxLines,
          decoration: InputDecoration(
            hintText: hint,
            prefixIcon: icon == null
                ? null
                : LucideIcon(icon, size: 18, color: AppColors.neutral400),
          ),
        ),
      ],
    );
  }
}

// ── shared bits ──────────────────────────────────────────────────────────────

class _SheetHeader extends StatelessWidget {
  const _SheetHeader({
    required this.title,
    required this.subtitle,
    required this.onClose,
    required this.iconSize,
    required this.iconRadius,
    required this.titleFontSize,
    required this.padding,
    this.showBottomBorder = false,
  });

  final String title;
  final String subtitle;
  final VoidCallback onClose;
  final double iconSize;
  final double iconRadius;
  final double titleFontSize;
  final EdgeInsets padding;
  final bool showBottomBorder;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: showBottomBorder
          ? const BoxDecoration(
              border: Border(bottom: BorderSide(color: AppColors.neutral100)),
            )
          : null,
      padding: padding,
      child: Row(
        children: [
          Container(
            width: iconSize,
            height: iconSize,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: AppColors.emerald100,
              borderRadius: BorderRadius.circular(iconRadius),
            ),
            child: LucideIcon(
              farmGlyph,
              size: iconSize * 0.45,
              color: AppColors.emerald700,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  title,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: titleFontSize,
                    fontWeight: FontWeight.w700,
                    color: AppColors.neutral900,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  subtitle,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.neutral500,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          InkWell(
            onTap: onClose,
            borderRadius: BorderRadius.circular(16),
            child: Container(
              width: 32,
              height: 32,
              alignment: Alignment.center,
              decoration: const BoxDecoration(
                color: AppColors.neutral100,
                shape: BoxShape.circle,
              ),
              child: const LucideIcon(
                Lucide.x,
                size: 16,
                color: AppColors.neutral600,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
