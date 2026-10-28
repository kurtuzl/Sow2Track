import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import 'assessment_common.dart';
import '../../shared/widgets/lucide_icons.dart';

/// The "Photos (Optional)" capture field on the Health Assessment checklist —
/// Figma Make `HealthAssessmentModal`. A label + "{n}/5 photos" counter, a
/// 3-column grid of removable thumbnails, and two buttons side by side —
/// "Take photo" (the camera, one tap) and "Choose photo" (the gallery) — a
/// pulsing "Processing…" in their place while a pick is in flight. At 5
/// photos they're replaced by the "Maximum" note.
///
/// This widget is presentational: [onTakePhoto] / [onChoosePhoto] open the
/// camera / gallery, [onRemove] drops one photo. Photos are `data:image/...;base64,...` URLs.
class AssessmentPhotoField extends StatelessWidget {
  const AssessmentPhotoField({
    super.key,
    required this.photos,
    required this.loading,
    required this.onTakePhoto,
    required this.onChoosePhoto,
    required this.onRemove,
    this.maxPhotos = 5,
  });

  final List<String> photos;
  final bool loading;

  /// Opens the camera.
  final VoidCallback? onTakePhoto;

  /// Opens the gallery.
  final VoidCallback? onChoosePhoto;
  final ValueChanged<int> onRemove;
  final int maxPhotos;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: Text.rich(
                TextSpan(
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w500,
                    color: AppColors.neutral700,
                  ),
                  children: [
                    TextSpan(text: '${context.t('photosLabel')} '),
                    TextSpan(
                      text: '(${context.t('optional')})',
                      style: const TextStyle(
                        fontWeight: FontWeight.w400,
                        color: AppColors.neutral400,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            Text(
              context.t('photosCount', {'n': photos.length}),
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w500,
                color: AppColors.neutral500,
              ),
            ),
          ],
        ),
        if (photos.isNotEmpty) ...[
          const SizedBox(height: 8),
          GridView.count(
            crossAxisCount: 3,
            mainAxisSpacing: 8,
            crossAxisSpacing: 8,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            children: [
              for (var i = 0; i < photos.length; i++)
                _Thumb(
                  dataUrl: photos[i],
                  // Tap: big, in the photo viewer (check it's clear).
                  onOpen: () => openAssessmentPhotoViewer(context, photos, i),
                  onRemove: () => onRemove(i),
                ),
            ],
          ),
        ],
        if (photos.length < maxPhotos) ...[
          const SizedBox(height: 8),
          // While one is being added: "Processing…" in their place.
          if (loading)
            const _AddButton(loading: true, firstPhoto: false, onTap: null)
          else
            // The camera is one tap: Take photo | Choose photo.
            Row(
              children: [
                Expanded(
                  child: FilledButton.icon(
                    key: const Key('takePhoto'),
                    onPressed: onTakePhoto,
                    icon: const LucideIcon(
                      Lucide.camera,
                      size: 17,
                      color: AppColors.white,
                    ),
                    label: Text(context.t('takePhotoShort')),
                    style: FilledButton.styleFrom(
                      backgroundColor: AppColors.emerald600,
                      minimumSize: const Size.fromHeight(44),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                      textStyle: const TextStyle(
                        fontSize: 13.5,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: OutlinedButton.icon(
                    key: const Key('choosePhoto'),
                    onPressed: onChoosePhoto,
                    icon: const LucideIcon(Lucide.images, size: 17),
                    label: Text(context.t('choosePhoto')),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.neutral700,
                      backgroundColor: AppColors.white,
                      side: const BorderSide(color: AppColors.neutral300),
                      minimumSize: const Size.fromHeight(44),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                      textStyle: const TextStyle(
                        fontSize: 13.5,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ),
              ],
            ),
        ] else ...[
          const SizedBox(height: 4),
          Center(
            child: Text(
              context.t('maxPhotosReached'),
              style: const TextStyle(fontSize: 12, color: AppColors.neutral400),
            ),
          ),
        ],
      ],
    );
  }
}

class _Thumb extends StatelessWidget {
  const _Thumb({
    required this.dataUrl,
    required this.onRemove,
    required this.onOpen,
  });

  final String dataUrl;
  final VoidCallback onRemove;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    return Stack(
      children: [
        Positioned.fill(
          child: GestureDetector(
            key: const Key('formPhoto'),
            onTap: onOpen,
            child: ClipRRect(
              borderRadius: BorderRadius.circular(12),
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: AppColors.neutral100,
                  border: Border.all(color: AppColors.neutral200),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: AssessmentPhoto(dataUrl: dataUrl),
              ),
            ),
          ),
        ),
        Positioned(
          top: 4,
          right: 4,
          child: GestureDetector(
            onTap: onRemove,
            child: Container(
              width: 24,
              height: 24,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: Colors.black.withValues(alpha: 0.6),
                shape: BoxShape.circle,
              ),
              child: const LucideIcon(
                Lucide.x,
                size: 14,
                color: AppColors.white,
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _AddButton extends StatelessWidget {
  const _AddButton({
    required this.loading,
    required this.firstPhoto,
    required this.onTap,
  });

  final bool loading;
  final bool firstPhoto;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final color = loading ? AppColors.neutral400 : AppColors.neutral600;
    final border = loading ? AppColors.neutral200 : AppColors.neutral300;

    return InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: onTap,
      child: DottedOutline(
        color: border,
        radius: 12,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              if (loading)
                _PulsingIcon(color: color)
              else
                LucideIcon(Lucide.imagePlus, size: 16, color: color),
              const SizedBox(width: 8),
              Text(
                loading
                    ? context.t('processingEllipsis')
                    : (firstPhoto
                          ? context.t('addPhoto')
                          : context.t('addAnotherPhoto')),
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w500,
                  color: color,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _PulsingIcon extends StatefulWidget {
  const _PulsingIcon({required this.color});

  final Color color;

  @override
  State<_PulsingIcon> createState() => _PulsingIconState();
}

class _PulsingIconState extends State<_PulsingIcon>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 900),
  )..repeat(reverse: true);

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return FadeTransition(
      opacity: Tween<double>(begin: 0.4, end: 1).animate(_c),
      child: LucideIcon(Lucide.camera, size: 16, color: widget.color),
    );
  }
}

/// A `border-2 border-dashed rounded-xl` outline — the Figma "Add Photo"
/// button's frame.
class DottedOutline extends StatelessWidget {
  const DottedOutline({
    super.key,
    required this.color,
    required this.radius,
    required this.child,
  });

  final Color color;
  final double radius;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return CustomPaint(
      painter: _DashedBorderPainter(color: color, radius: radius),
      child: child,
    );
  }
}

class _DashedBorderPainter extends CustomPainter {
  _DashedBorderPainter({required this.color, required this.radius});

  final Color color;
  final double radius;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..strokeWidth = 2
      ..style = PaintingStyle.stroke;

    final rrect = RRect.fromRectAndRadius(
      Offset.zero & size,
      Radius.circular(radius),
    );
    final path = Path()..addRRect(rrect);

    const dash = 6.0;
    const gap = 4.0;
    for (final metric in path.computeMetrics()) {
      var distance = 0.0;
      while (distance < metric.length) {
        final next = distance + dash;
        canvas.drawPath(
          metric.extractPath(distance, next.clamp(0, metric.length)),
          paint,
        );
        distance = next + gap;
      }
    }
  }

  @override
  bool shouldRepaint(_DashedBorderPainter old) =>
      old.color != color || old.radius != radius;
}
