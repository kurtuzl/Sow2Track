import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../breeding/sheets/edit_breeding_sheet.dart';
import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../core/errors.dart';
import '../../models/boar.dart';
import '../../models/breeding.dart';
import '../../shared/widgets/card_icon_button.dart';
import '../../shared/widgets/confirm_dialog.dart';
import '../../shared/widgets/date_field.dart';
import '../../shared/widgets/snack.dart';
import '../../state/boar_controller.dart';
import '../../state/breeding_controller.dart';

/// Figma `Home.tsx` "Awaiting Confirmation" card: pending → Confirm Pregnant /
/// Unsuccessful; unsuccessful → Rebreed Sow (inline form).
class AwaitingConfirmationCard extends StatefulWidget {
  const AwaitingConfirmationCard({super.key, required this.breeding});

  final Breeding breeding;

  @override
  State<AwaitingConfirmationCard> createState() =>
      _AwaitingConfirmationCardState();
}

class _AwaitingConfirmationCardState extends State<AwaitingConfirmationCard> {
  String? _selectedBoarId;
  String _rebreedDate = todayString();
  bool _rebreeding = false;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    // Boars power the Rebreed picker.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) context.read<BoarController>().ensureLoaded();
    });
  }

  Breeding get b => widget.breeding;
  bool get _isUnsuccessful =>
      b.pregnancyStatus == Breeding.statusUnsuccessful;

  Future<void> _run(Future<void> Function() action, String okMessage) async {
    setState(() => _busy = true);
    try {
      await action();
      if (!mounted) return;
      setState(() {
        _busy = false;
        _rebreeding = false;
      });
      showSnack(context, okMessage);
    } catch (error) {
      if (mounted) {
        setState(() => _busy = false);
        showSnack(context, describeError(error), isError: true);
      }
    }
  }

  Future<void> _delete() async {
    final ok = await showConfirmDialog(
      context,
      icon: Icons.delete_outline,
      iconColor: AppColors.red600,
      iconBackground: AppColors.red100,
      title: 'Delete this breeding record?',
      message: 'This breeding record and all its associated data will be '
          'permanently removed.',
      confirmLabel: 'Delete',
      confirmColor: AppColors.red600,
    );
    if (!ok || !mounted) return;
    await _run(
      () => context.read<BreedingController>().deleteBreeding(b.id),
      'Breeding record deleted',
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.read<BreedingController>();
    final attempts = b.breedingAttempts.length;
    final bannerBg = _isUnsuccessful ? AppColors.red50 : AppColors.amber50;
    final bannerFg = _isUnsuccessful ? AppColors.red700 : AppColors.amber700;
    final borderColor =
        _isUnsuccessful ? AppColors.red200 : AppColors.amber200;

    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: borderColor),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Status banner
          Container(
            width: double.infinity,
            color: bannerBg,
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            child: Row(
              children: [
                Icon(
                  _isUnsuccessful ? Icons.cancel_outlined : Icons.error_outline,
                  size: 16,
                  color: _isUnsuccessful
                      ? AppColors.red600
                      : AppColors.amber600,
                ),
                const SizedBox(width: 8),
                Text(
                  _isUnsuccessful
                      ? 'Breeding Unsuccessful'
                      : 'Pending Pregnancy Confirmation',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: bannerFg,
                  ),
                ),
                if (attempts > 1) ...[
                  const Spacer(),
                  Text(
                    'Attempt $attempts',
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.neutral500,
                    ),
                  ),
                ],
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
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
                          Text(
                            b.sowNumber,
                            style: const TextStyle(
                              fontWeight: FontWeight.w600,
                              color: AppColors.neutral900,
                            ),
                          ),
                          Text(
                            b.breed,
                            style: const TextStyle(
                              fontSize: 14,
                              color: AppColors.neutral600,
                            ),
                          ),
                        ],
                      ),
                    ),
                    CardIconButton(
                      icon: Icons.edit_outlined,
                      onPressed: _busy
                          ? null
                          : () => openEditBreedingSheet(context, b),
                    ),
                    CardIconButton(
                      icon: Icons.delete_outline,
                      onPressed: _busy ? null : _delete,
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    const Icon(Icons.calendar_today_outlined,
                        size: 16, color: AppColors.neutral600),
                    const SizedBox(width: 8),
                    Text(
                      'Bred on: ${formatDate(b.breedingDate)}',
                      style: const TextStyle(
                        fontSize: 14,
                        color: AppColors.neutral600,
                      ),
                    ),
                  ],
                ),
                if (b.boarId.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(
                    'Boar: ${context.watch<BoarController>().labelFor(b.boarId)}',
                    style: const TextStyle(
                      fontSize: 14,
                      color: AppColors.neutral500,
                    ),
                  ),
                ],
              ],
            ),
          ),
          if (_isUnsuccessful && _rebreeding)
            _RebreedForm(
              boars: context.watch<BoarController>().activeBoars,
              selectedBoarId: _selectedBoarId,
              date: _rebreedDate,
              busy: _busy,
              onBoar: (v) => setState(() => _selectedBoarId = v),
              onDate: (v) => setState(() => _rebreedDate = v),
              onConfirm: () => _run(
                () => c.rebreed(
                  b.id,
                  breedingDate: _rebreedDate,
                  boarId: _selectedBoarId,
                ),
                'Rebreeding recorded — awaiting confirmation',
              ),
              onCancel: () => setState(() => _rebreeding = false),
            )
          else
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
              child: _isUnsuccessful
                  ? _FullButton(
                      label: 'Rebreed Sow',
                      icon: Icons.refresh,
                      onPressed: _busy
                          ? null
                          : () => setState(() {
                                _rebreeding = true;
                                _rebreedDate = todayString();
                                _selectedBoarId = null;
                              }),
                    )
                  : Row(
                      children: [
                        Expanded(
                          child: _FullButton(
                            label: 'Confirm Pregnant',
                            icon: Icons.check_circle_outline,
                            onPressed: _busy
                                ? null
                                : () => _run(
                                      () => c.confirmPregnancy(b.id),
                                      '${b.sowNumber} pregnancy confirmed',
                                    ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: _FullButton(
                            label: 'Unsuccessful',
                            icon: Icons.cancel_outlined,
                            danger: true,
                            onPressed: _busy
                                ? null
                                : () => _run(
                                      () => c.markUnsuccessful(b.id),
                                      '${b.sowNumber} marked unsuccessful',
                                    ),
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

class _FullButton extends StatelessWidget {
  const _FullButton({
    required this.label,
    required this.icon,
    required this.onPressed,
    this.danger = false,
  });

  final String label;
  final IconData icon;
  final VoidCallback? onPressed;
  final bool danger;

  @override
  Widget build(BuildContext context) {
    if (danger) {
      return OutlinedButton.icon(
        style: OutlinedButton.styleFrom(
          foregroundColor: AppColors.red700,
          backgroundColor: AppColors.red50,
          side: const BorderSide(color: AppColors.red200),
          minimumSize: const Size.fromHeight(44),
          textStyle:
              const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
        ),
        onPressed: onPressed,
        icon: Icon(icon, size: 16),
        label: Text(label),
      );
    }
    return ElevatedButton.icon(
      style: ElevatedButton.styleFrom(
        minimumSize: const Size.fromHeight(44),
        textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
      ),
      onPressed: onPressed,
      icon: Icon(icon, size: 16),
      label: Text(label),
    );
  }
}

class _RebreedForm extends StatelessWidget {
  const _RebreedForm({
    required this.boars,
    required this.selectedBoarId,
    required this.date,
    required this.busy,
    required this.onBoar,
    required this.onDate,
    required this.onConfirm,
    required this.onCancel,
  });

  final List<Boar> boars;
  final String? selectedBoarId;
  final String date;
  final bool busy;
  final ValueChanged<String?> onBoar;
  final ValueChanged<String> onDate;
  final VoidCallback onConfirm;
  final VoidCallback onCancel;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      color: AppColors.neutral50,
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Enter new breeding details',
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w500,
              color: AppColors.neutral700,
            ),
          ),
          const SizedBox(height: 12),
          DateField(
            label: 'New Breeding Date',
            value: date,
            enabled: !busy,
            onChanged: onDate,
          ),
          const SizedBox(height: 12),
          const Text(
            'Boar (optional)',
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w500,
              color: AppColors.neutral700,
            ),
          ),
          const SizedBox(height: 6),
          DropdownButtonFormField<String?>(
            initialValue: selectedBoarId,
            isExpanded: true,
            decoration: const InputDecoration(hintText: 'Same as before'),
            items: [
              const DropdownMenuItem<String?>(
                value: null,
                child: Text('Same as before'),
              ),
              for (final b in boars)
                DropdownMenuItem<String?>(
                  value: b.id,
                  child: Text(
                    '${b.boarNumber} — ${b.breed}',
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
            ],
            onChanged: busy ? null : onBoar,
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    minimumSize: const Size.fromHeight(44),
                  ),
                  onPressed: busy ? null : onConfirm,
                  child: const Text('Confirm Rebreed'),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton(
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size.fromHeight(44),
                  ),
                  onPressed: busy ? null : onCancel,
                  child: const Text('Cancel'),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
