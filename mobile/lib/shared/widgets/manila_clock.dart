import 'dart:async';

import 'package:flutter/widgets.dart';

import '../../core/date_utils.dart';

/// Rebuilds only [builder] with the current Manila time, every second — so a
/// screen's clock ticks without rebuilding (and repainting) the whole screen
/// under it.
class ManilaClock extends StatefulWidget {
  const ManilaClock({super.key, required this.builder});

  final Widget Function(BuildContext context, DateTime now) builder;

  @override
  State<ManilaClock> createState() => _ManilaClockState();
}

class _ManilaClockState extends State<ManilaClock> {
  late final Timer _timer;
  DateTime _now = nowInManila();

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() => _now = nowInManila());
    });
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.builder(context, _now);
}
