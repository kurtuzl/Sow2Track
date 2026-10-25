import 'dart:async';

import 'package:flutter/material.dart';

import '../../core/motion.dart';

export '../../core/motion.dart' show calmEase, listStep;

/// Fades [child] in while it rises 6 px, after [delay] — rows of a sheet or
/// a guide come in one after another. Only fades when the phone's
/// "Remove animations" is on.
class RiseIn extends StatefulWidget {
  const RiseIn({super.key, this.delay = Duration.zero, required this.child});

  final Duration delay;
  final Widget child;

  @override
  State<RiseIn> createState() => _RiseInState();
}

class _RiseInState extends State<RiseIn> with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 300),
  );
  late final Animation<double> _t = CurvedAnimation(
    parent: _controller,
    curve: calmEase,
  );

  Timer? _wait;

  @override
  void initState() {
    super.initState();
    if (widget.delay == Duration.zero) {
      _controller.forward();
    } else {
      _wait = Timer(widget.delay, () {
        if (mounted) _controller.forward();
      });
    }
  }

  @override
  void dispose() {
    _wait?.cancel();
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final still = MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    // The same widgets from start to end, so nothing inside is rebuilt when
    // it finishes; FadeTransition draws no fade layer once fully shown.
    return FadeTransition(
      opacity: _t,
      child: AnimatedBuilder(
        animation: _t,
        builder: (context, child) => Transform.translate(
          offset: Offset(0, still ? 0 : 6 * (1 - _t.value)),
          child: child,
        ),
        child: widget.child,
      ),
    );
  }
}
