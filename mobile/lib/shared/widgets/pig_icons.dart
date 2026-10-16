import 'package:flutter/material.dart';

/// Pig head icons — round face, soft rounded ears, a big snout, with a light
/// fill in the icon's own colour. Same shapes as Web's
/// `components/icons/PigIcons.tsx` (a 24×24 box, round 1.75 lines).
enum PigIconKind { sow, boar, sowWithPiglet }

class PigIcon extends StatelessWidget {
  const PigIcon(this.kind, {super.key, this.size = 24, this.color});

  final PigIconKind kind;
  final double size;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final c = color ?? IconTheme.of(context).color ?? Colors.black;
    return SizedBox(
      width: size,
      height: size,
      child: CustomPaint(painter: _PigPainter(kind, c)),
    );
  }
}

class _PigPainter extends CustomPainter {
  _PigPainter(this.kind, this.color);

  final PigIconKind kind;
  final Color color;

  static const _line = 1.75;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 24);
    switch (kind) {
      case PigIconKind.sow:
        _head(canvas, _line);
        _bow(canvas);
      case PigIconKind.boar:
        _head(canvas, _line);
        final p = _stroke(_line);
        // stern brows
        canvas.drawLine(const Offset(7.8, 8.8), const Offset(10.2, 9.7), p);
        canvas.drawLine(const Offset(16.2, 8.8), const Offset(13.8, 9.7), p);
        // tusks
        canvas.drawPath(
          Path()
            ..moveTo(8.6, 16.6)
            ..quadraticBezierTo(7.4, 16.7, 7.2, 15.3),
          p,
        );
        canvas.drawPath(
          Path()
            ..moveTo(15.4, 16.6)
            ..quadraticBezierTo(16.6, 16.7, 16.8, 15.3),
          p,
        );
      case PigIconKind.sowWithPiglet:
        _small(canvas, 9, 10, 0.74, () {
          _head(canvas, _line / 0.74);
          _bow(canvas);
        });
        _small(
          canvas,
          18.6,
          18.6,
          0.44,
          () => _head(canvas, 1.2 / 0.44, piglet: true),
        );
    }
  }

  Paint _stroke(double w) => Paint()
    ..color = color
    ..style = PaintingStyle.stroke
    ..strokeWidth = w
    ..strokeCap = StrokeCap.round
    ..strokeJoin = StrokeJoin.round;

  Paint _soft(double opacity) => Paint()
    ..color = color.withValues(alpha: opacity)
    ..style = PaintingStyle.fill;

  /// Draws [draw] smaller, centred at (x, y).
  void _small(Canvas canvas, double x, double y, double s, VoidCallback draw) {
    canvas.save();
    canvas.translate(x, y);
    canvas.scale(s);
    canvas.translate(-12, -12);
    draw();
    canvas.restore();
  }

  /// Ears, face, snout — and, unless it's a piglet, the nostrils and eyes.
  void _head(Canvas canvas, double w, {bool piglet = false}) {
    final line = _stroke(w);
    final soft = _soft(0.14);
    final leftEar = Path()
      ..moveTo(6.25, 8.18)
      ..arcToPoint(
        const Offset(10.06, 5.76),
        radius: const Radius.circular(2.7),
        largeArc: true,
      );
    final rightEar = Path()
      ..moveTo(17.75, 8.18)
      ..arcToPoint(
        const Offset(13.94, 5.76),
        radius: const Radius.circular(2.7),
        largeArc: true,
        clockwise: false,
      );
    for (final ear in [leftEar, rightEar]) {
      canvas.drawPath(ear, soft);
      canvas.drawPath(ear, line);
    }
    canvas.drawCircle(const Offset(12, 13), 7.5, soft);
    canvas.drawCircle(const Offset(12, 13), 7.5, line);
    final snout = RRect.fromRectAndRadius(
      const Rect.fromLTWH(8.6, 13.2, 6.8, 4.6),
      const Radius.circular(2.3),
    );
    canvas.drawRRect(snout, _soft(0.22));
    canvas.drawRRect(snout, line);
    if (piglet) return;
    final nostril = _stroke(1.4);
    canvas.drawLine(
      const Offset(10.9, 14.8),
      const Offset(10.9, 16.2),
      nostril,
    );
    canvas.drawLine(
      const Offset(13.1, 14.8),
      const Offset(13.1, 16.2),
      nostril,
    );
    final dot = Paint()..color = color;
    canvas.drawCircle(const Offset(9.2, 10.6), 0.85, dot);
    canvas.drawCircle(const Offset(14.8, 10.6), 0.85, dot);
  }

  /// Her bow, between the ears.
  void _bow(Canvas canvas) {
    final bow = Path()
      ..moveTo(12, 3.5)
      ..lineTo(9.5, 2)
      ..lineTo(9.5, 5)
      ..close()
      ..moveTo(12, 3.5)
      ..lineTo(14.5, 2)
      ..lineTo(14.5, 5)
      ..close();
    canvas.drawPath(bow, Paint()..color = color);
    canvas.drawPath(bow, _stroke(1));
  }

  @override
  bool shouldRepaint(_PigPainter old) => old.kind != kind || old.color != color;
}
