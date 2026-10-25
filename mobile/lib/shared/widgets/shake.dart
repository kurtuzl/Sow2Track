import 'package:flutter/material.dart';

/// Shakes [child] side to side once each time [trigger] changes — e.g. a
/// wrong password. Still when the phone's "Remove animations" is on.
class Shake extends StatefulWidget {
  const Shake({super.key, required this.trigger, required this.child});

  final int trigger;
  final Widget child;

  @override
  State<Shake> createState() => _ShakeState();
}

class _ShakeState extends State<Shake> with SingleTickerProviderStateMixin {
  late final _shake = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 350),
  );

  // -6, +5, -2, back to 0 (same as the mockup and Web).
  static final _offset = TweenSequence<double>([
    TweenSequenceItem(tween: Tween(begin: 0, end: -6), weight: 1),
    TweenSequenceItem(tween: Tween(begin: -6, end: 5), weight: 1),
    TweenSequenceItem(tween: Tween(begin: 5, end: -2), weight: 1),
    TweenSequenceItem(tween: Tween(begin: -2, end: 0), weight: 1),
  ]);

  @override
  void didUpdateWidget(Shake old) {
    super.didUpdateWidget(old);
    final still = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    if (old.trigger != widget.trigger && !still) _shake.forward(from: 0);
  }

  @override
  void dispose() {
    _shake.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: _shake,
    builder: (context, child) => Transform.translate(
      offset: Offset(_offset.evaluate(_shake), 0),
      child: child,
    ),
    child: widget.child,
  );
}
