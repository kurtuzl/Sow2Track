import 'package:flutter/material.dart';

/// The login screens' calm easing (Web's `--auth-ease`).
const calmEase = Cubic(0.2, 0.8, 0.2, 1);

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
  late final Animation<double> _t = CurvedAnimation(parent: _controller, curve: calmEase);

  @override
  void initState() {
    super.initState();
    Future<void>.delayed(widget.delay, () {
      if (mounted) _controller.forward();
    });
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final still = MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    return AnimatedBuilder(
      animation: _t,
      builder: (context, child) => Opacity(
        opacity: _t.value,
        child: Transform.translate(
          offset: Offset(0, still ? 0 : 6 * (1 - _t.value)),
          child: child,
        ),
      ),
      child: widget.child,
    );
  }
}
