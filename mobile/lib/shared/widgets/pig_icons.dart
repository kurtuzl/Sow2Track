import 'package:flutter/material.dart';

/// Pig head icons in a thin line style — same shapes as Web's
/// `components/icons/PigIcons.tsx` (a 24×24 box, round 1.5 strokes).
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

  @override
  void paint(Canvas canvas, Size size) {
    final k = size.width / 24;
    canvas.scale(k);
    switch (kind) {
      case PigIconKind.sow:
        _face(canvas, 12, 13.5, 1);
        // a bow on top of her head
        final bow = Paint()
          ..color = color
          ..style = PaintingStyle.fill;
        canvas.drawPath(
          Path()
            ..moveTo(12, 6.3)
            ..lineTo(9.4, 4.6)
            ..lineTo(9.4, 8)
            ..close(),
          bow,
        );
        canvas.drawPath(
          Path()
            ..moveTo(12, 6.3)
            ..lineTo(14.6, 4.6)
            ..lineTo(14.6, 8)
            ..close(),
          bow,
        );
      case PigIconKind.boar:
        _face(canvas, 12, 13.5, 1);
        final p = _stroke(1.25);
        // brows
        canvas.drawLine(const Offset(7.2, 10.2), const Offset(10.2, 11.1), p);
        canvas.drawLine(const Offset(16.8, 10.2), const Offset(13.8, 11.1), p);
        // tusks
        canvas.drawPath(Path()..moveTo(8.4, 17.2)..quadraticBezierTo(7.6, 18.8, 8.4, 20.2), p);
        canvas.drawPath(Path()..moveTo(15.6, 17.2)..quadraticBezierTo(16.4, 18.8, 15.6, 20.2), p);
      case PigIconKind.sowWithPiglet:
        _face(canvas, 9.5, 11, 0.78);
        _face(canvas, 18, 17.6, 0.48);
    }
  }

  Paint _stroke(double w) => Paint()
    ..color = color
    ..style = PaintingStyle.stroke
    ..strokeWidth = w
    ..strokeCap = StrokeCap.round
    ..strokeJoin = StrokeJoin.round;

  /// Head, ears, snout with nostrils, eyes — centred at (cx, cy), scaled by s.
  void _face(Canvas canvas, double cx, double cy, double s) {
    canvas.save();
    canvas.translate(cx, cy);
    canvas.scale(s);
    final line = _stroke(1.5 / s);
    final dot = Paint()..color = color;
    canvas.drawPath(Path()..moveTo(-5.6, -4.2)..lineTo(-7, -9.5)..lineTo(-1.8, -6.6), line);
    canvas.drawPath(Path()..moveTo(5.6, -4.2)..lineTo(7, -9.5)..lineTo(1.8, -6.6), line);
    canvas.drawOval(Rect.fromCenter(center: Offset.zero, width: 16, height: 14), line);
    canvas.drawOval(Rect.fromCenter(center: const Offset(0, 2.4), width: 6.6, height: 4.8), line);
    canvas.drawCircle(const Offset(-1.2, 2.4), 0.35, dot);
    canvas.drawCircle(const Offset(1.2, 2.4), 0.35, dot);
    canvas.drawCircle(const Offset(-3.4, -2), 0.45, dot);
    canvas.drawCircle(const Offset(3.4, -2), 0.45, dot);
    canvas.restore();
  }

  @override
  bool shouldRepaint(_PigPainter old) => old.kind != kind || old.color != color;
}
