import 'dart:async';

import 'package:flutter/material.dart';

import '../../core/app_colors.dart';

/// Outlines [child] in green for a few seconds and scrolls it into view —
/// "this is the one you came for" (a task card when you come back to Tasks,
/// a sow's card after "View all sows", a plan opened from Tasks). Same as the
/// Tasks highlight after tapping a notification.
class HighlightFrame extends StatefulWidget {
  const HighlightFrame({super.key, required this.on, required this.child, this.radius = 16});

  /// Highlight it (when this turns on, it outlines and scrolls again).
  final bool on;
  final Widget child;
  final double radius;

  @override
  State<HighlightFrame> createState() => _HighlightFrameState();
}

class _HighlightFrameState extends State<HighlightFrame> {
  bool _lit = false;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    if (widget.on) _light();
  }

  @override
  void didUpdateWidget(HighlightFrame old) {
    super.didUpdateWidget(old);
    if (widget.on && !old.on) _light();
  }

  void _light() {
    _lit = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      Scrollable.ensureVisible(context, duration: const Duration(milliseconds: 400), alignment: 0.2);
    });
    _timer?.cancel();
    _timer = Timer(const Duration(milliseconds: 2500), () {
      if (mounted) setState(() => _lit = false);
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedContainer(
      key: _lit ? const Key('highlightFrameLit') : null,
      duration: const Duration(milliseconds: 250),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(widget.radius + 3),
        border: Border.all(color: _lit ? AppColors.emerald500 : Colors.transparent, width: 2),
      ),
      padding: const EdgeInsets.all(1),
      child: widget.child,
    );
  }
}
