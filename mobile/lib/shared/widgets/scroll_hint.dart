import 'package:flutter/material.dart';

import '../../core/app_colors.dart';
import '../../i18n/t.dart';

/// A window's scrolling part that shows it scrolls (same as Web): a soft
/// white fade at the bottom with "↓ More below" while there's more (tap it
/// to scroll down), and a thin line with a light shadow at the top once
/// scrolled down. [child] is the scroll view that uses [controller].
class ScrollHint extends StatefulWidget {
  const ScrollHint({super.key, required this.controller, required this.child});

  final ScrollController controller;
  final Widget child;

  @override
  State<ScrollHint> createState() => _ScrollHintState();
}

class _ScrollHintState extends State<ScrollHint> {
  bool _below = false;
  bool _scrolled = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _check());
  }

  void _check() {
    if (!mounted || !widget.controller.hasClients) return;
    final p = widget.controller.position;
    if (p.hasContentDimensions) _update(p);
  }

  void _update(ScrollMetrics m) {
    final below = m.extentAfter > 8;
    final scrolled = m.pixels > 4;
    if (below != _below || scrolled != _scrolled) {
      setState(() {
        _below = below;
        _scrolled = scrolled;
      });
    }
  }

  bool _onMetrics(ScrollMetricsNotification n) {
    if (n.depth == 0) _update(n.metrics);
    return false;
  }

  bool _onScroll(ScrollNotification n) {
    if (n.depth == 0) _update(n.metrics);
    return false;
  }

  void _moreBelow() {
    final c = widget.controller;
    if (!c.hasClients) return;
    final p = c.position;
    c.animateTo(
      (p.pixels + p.viewportDimension * 0.7).clamp(0, p.maxScrollExtent),
      duration: const Duration(milliseconds: 350),
      curve: Curves.easeOutCubic,
    );
  }

  @override
  Widget build(BuildContext context) {
    const fade = Duration(milliseconds: 200);
    return NotificationListener<ScrollMetricsNotification>(
      onNotification: _onMetrics,
      child: NotificationListener<ScrollNotification>(
        onNotification: _onScroll,
        child: Stack(
          children: [
            widget.child,
            // Scrolled down: a line with a light shadow at the top.
            Positioned(
              left: 0,
              right: 0,
              top: 0,
              child: IgnorePointer(
                child: AnimatedOpacity(
                  opacity: _scrolled ? 1 : 0,
                  duration: fade,
                  child: Container(
                    height: 8,
                    decoration: const BoxDecoration(
                      border: Border(
                        top: BorderSide(color: AppColors.neutral200),
                      ),
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        colors: [Color(0x12000000), Color(0x00000000)],
                      ),
                    ),
                  ),
                ),
              ),
            ),
            // More below: a soft white fade…
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              child: IgnorePointer(
                child: AnimatedOpacity(
                  opacity: _below ? 1 : 0,
                  duration: fade,
                  child: Container(
                    height: 64,
                    decoration: const BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        stops: [0, 0.85],
                        colors: [Color(0x00FFFFFF), AppColors.white],
                      ),
                    ),
                  ),
                ),
              ),
            ),
            // …and "↓ More below".
            Positioned(
              left: 0,
              right: 0,
              bottom: 10,
              child: IgnorePointer(
                ignoring: !_below,
                child: AnimatedOpacity(
                  opacity: _below ? 1 : 0,
                  duration: fade,
                  child: Center(
                    child: Material(
                      color: AppColors.white,
                      elevation: 3,
                      shadowColor: const Color(0x40000000),
                      shape: const StadiumBorder(
                        side: BorderSide(color: AppColors.neutral200),
                      ),
                      child: InkWell(
                        key: const Key('scrollMoreBelow'),
                        customBorder: const StadiumBorder(),
                        onTap: _moreBelow,
                        child: Padding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 5,
                          ),
                          child: Text(
                            context.t('moreBelow'),
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: AppColors.neutral700,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// A scroll view with its own "↓ More below" (a [ScrollHint] with its own
/// controller) — for a window's body. [child], or [children] in a column.
class HintedScrollView extends StatefulWidget {
  const HintedScrollView({
    super.key,
    this.padding,
    this.keyboardDismissBehavior = ScrollViewKeyboardDismissBehavior.manual,
    this.child,
    this.children,
  }) : assert(child != null || children != null);

  final EdgeInsetsGeometry? padding;
  final ScrollViewKeyboardDismissBehavior keyboardDismissBehavior;
  final Widget? child;
  final List<Widget>? children;

  @override
  State<HintedScrollView> createState() => _HintedScrollViewState();
}

class _HintedScrollViewState extends State<HintedScrollView> {
  final _scroll = ScrollController();

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ScrollHint(
      controller: _scroll,
      child: SingleChildScrollView(
        controller: _scroll,
        padding: widget.padding,
        keyboardDismissBehavior: widget.keyboardDismissBehavior,
        child:
            widget.child ??
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: widget.children!,
            ),
      ),
    );
  }
}
