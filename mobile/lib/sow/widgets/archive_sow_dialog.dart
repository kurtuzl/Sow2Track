import 'package:flutter/material.dart';
import '../../core/motion.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../shared/widgets/lucide_icons.dart';

/// Why a sow left the farm — in this order. Same as Web's `lib/archiveReason.ts`.
const archiveReasons = ['sold', 'culled', 'died', 'other'];

/// The translation key for an archive reason ("Sold", "Died", ...).
String archiveReasonKey(String reason) => switch (reason) {
  'sold' => 'archiveReasonSold',
  'culled' => 'archiveReasonCulled',
  'died' => 'archiveReasonDied',
  _ => 'archiveReasonOther',
};

/// "Archive this sow?" with "Why is she leaving?" — Archive waits until a
/// reason is picked. Returns the reason, or null when cancelled. [warning]:
/// she's pregnant / waiting for her check (archiving ends it). Same as Web.
Future<String?> showArchiveSowDialog(BuildContext context, {String? warning}) {
  return showDialog<String>(
    context: context,
    animationStyle: dialogAnimation,
    builder: (_) => _ArchiveSowDialog(warning: warning),
  );
}

class _ArchiveSowDialog extends StatefulWidget {
  const _ArchiveSowDialog({this.warning});

  final String? warning;

  @override
  State<_ArchiveSowDialog> createState() => _ArchiveSowDialogState();
}

class _ArchiveSowDialogState extends State<_ArchiveSowDialog> {
  String? _reason;

  @override
  Widget build(BuildContext context) {
    return Dialog(
      key: const Key('archiveSowDialog'),
      backgroundColor: AppColors.white,
      insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      // The buttons stay in view at the bottom; only the middle scrolls on
      // a short phone.
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Flexible(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(24, 24, 24, 8),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        width: 40,
                        height: 40,
                        alignment: Alignment.center,
                        decoration: const BoxDecoration(
                          color: AppColors.amber100,
                          shape: BoxShape.circle,
                        ),
                        child: const LucideIcon(
                          Lucide.archive,
                          size: 20,
                          color: AppColors.amber600,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              context.t('archiveSowTitle'),
                              style: const TextStyle(
                                fontSize: 16,
                                fontWeight: FontWeight.w600,
                                color: AppColors.neutral900,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              context.t('archiveSowDescription'),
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
                  if (widget.warning != null) ...[
                    const SizedBox(height: 12),
                    Container(
                      key: const Key('archivePregnantWarning'),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 8,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.amber50,
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        widget.warning!,
                        style: const TextStyle(
                          fontSize: 14,
                          height: 1.4,
                          color: AppColors.amber900,
                        ),
                      ),
                    ),
                  ],
                  const SizedBox(height: 16),
                  // Why is she leaving? — kept in her history.
                  Text(
                    context.t('archiveWhyTitle'),
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: AppColors.neutral800,
                    ),
                  ),
                  const SizedBox(height: 8),
                  GridView.count(
                    crossAxisCount: 2,
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    mainAxisSpacing: 8,
                    crossAxisSpacing: 8,
                    childAspectRatio: 3.2,
                    children: [
                      for (final reason in archiveReasons)
                        _ReasonButton(
                          key: Key('archiveReason-$reason'),
                          label: context.t(archiveReasonKey(reason)),
                          selected: _reason == reason,
                          onTap: () => setState(() => _reason = reason),
                        ),
                    ],
                  ),
                ],
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(24, 12, 24, 24),
            child: Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => Navigator.pop(context),
                    child: Text(context.t('cancel')),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: ElevatedButton(
                    key: const Key('archiveConfirm'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.amber500,
                    ),
                    onPressed: _reason == null
                        ? null
                        : () => Navigator.pop(context, _reason),
                    child: Text(context.t('archive')),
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

class _ReasonButton extends StatelessWidget {
  const _ReasonButton({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? AppColors.amber50 : AppColors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(
          color: selected ? AppColors.amber500 : AppColors.neutral200,
        ),
      ),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Center(
          child: Text(
            label,
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w500,
              color: selected ? AppColors.amber900 : AppColors.neutral700,
            ),
          ),
        ),
      ),
    );
  }
}
