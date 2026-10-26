import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';

/// The login screens are drawn to the mockup's numbers, on its 320-wide phone,
/// then scaled up to the real phone's width — so they fill the screen the way
/// the mockup does. Only the login screens (and their sheets) use this.
class PhoneScale extends StatelessWidget {
  const PhoneScale({super.key, required this.child, this.drawnFor = designWidth});

  /// The mockup phone's screen width.
  static const designWidth = 320.0;

  /// The width [child]'s numbers were drawn for: the mockup's 320, or 360 for
  /// the after-sign-up screens and the About sheet (their sizes are about
  /// 1.13× the mockup's, so they match it when scaled from 360).
  final double drawnFor;

  final Widget child;

  /// How much bigger than the mockup this phone is: by its width, but never
  /// more than its height allows (the mockup's phone is 9 : 19.5), so a phone
  /// turned sideways or a tablet isn't scaled up. Never smaller; at most 1.5×.
  static double factorOf(BuildContext context, [double drawnFor = designWidth]) {
    final size = MediaQuery.sizeOf(context);
    final byWidth = size.width / drawnFor;
    final byHeight = size.height / (drawnFor * 19.5 / 9);
    return (byWidth < byHeight ? byWidth : byHeight).clamp(1.0, 1.5);
  }

  @override
  Widget build(BuildContext context) {
    final k = factorOf(context, drawnFor);
    final mq = MediaQuery.of(context);
    return _Scaled(
      scale: k,
      child: MediaQuery(
        data: mq.copyWith(
          size: mq.size / k,
          padding: mq.padding / k,
          viewPadding: mq.viewPadding / k,
          viewInsets: mq.viewInsets / k,
          systemGestureInsets: mq.systemGestureInsets / k,
        ),
        child: AuthSizing(child: child),
      ),
    );
  }
}

/// Marks the login screens: shared fields (AppTextField, PasswordField) use
/// the mockup's smaller label and icon sizes here, and nowhere else.
class AuthSizing extends InheritedWidget {
  const AuthSizing({super.key, required super.child});

  static bool of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<AuthSizing>() != null;

  @override
  bool updateShouldNotify(AuthSizing oldWidget) => false;
}

/// Lays its child out [scale] times smaller and paints it [scale] times
/// bigger: the same picture, just larger. Taps land where they look.
class _Scaled extends SingleChildRenderObjectWidget {
  const _Scaled({required this.scale, super.child});

  final double scale;

  @override
  RenderObject createRenderObject(BuildContext context) => _RenderScaled(scale);

  @override
  void updateRenderObject(BuildContext context, _RenderScaled renderObject) =>
      renderObject.scale = scale;
}

class _RenderScaled extends RenderProxyBox {
  _RenderScaled(this._scale);

  double _scale;
  set scale(double value) {
    if (value == _scale) return;
    _scale = value;
    markNeedsLayout();
  }

  Matrix4 get _transform => Matrix4.diagonal3Values(_scale, _scale, 1);

  @override
  double computeMinIntrinsicWidth(double height) =>
      (child?.getMinIntrinsicWidth(height / _scale) ?? 0) * _scale;
  @override
  double computeMaxIntrinsicWidth(double height) =>
      (child?.getMaxIntrinsicWidth(height / _scale) ?? 0) * _scale;
  @override
  double computeMinIntrinsicHeight(double width) =>
      (child?.getMinIntrinsicHeight(width / _scale) ?? 0) * _scale;
  @override
  double computeMaxIntrinsicHeight(double width) =>
      (child?.getMaxIntrinsicHeight(width / _scale) ?? 0) * _scale;

  @override
  Size computeDryLayout(BoxConstraints constraints) => constraints.constrain(
    (child?.getDryLayout(constraints / _scale) ?? Size.zero) * _scale,
  );

  @override
  void performLayout() {
    if (child == null) {
      size = constraints.smallest;
      return;
    }
    child!.layout(constraints / _scale, parentUsesSize: true);
    size = constraints.constrain(child!.size * _scale);
  }

  @override
  void paint(PaintingContext context, Offset offset) {
    if (child == null) return;
    layer = context.pushTransform(
      needsCompositing,
      offset,
      _transform,
      (context, offset) => context.paintChild(child!, offset),
      oldLayer: layer as TransformLayer?,
    );
  }

  @override
  bool hitTestChildren(BoxHitTestResult result, {required Offset position}) {
    if (child == null) return false;
    return result.addWithPaintTransform(
      transform: _transform,
      position: position,
      hitTest: (result, position) => child!.hitTest(result, position: position),
    );
  }

  @override
  void applyPaintTransform(RenderBox child, Matrix4 transform) =>
      transform.multiply(_transform);
}
