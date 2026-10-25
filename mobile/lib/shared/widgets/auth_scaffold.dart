import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../auth/about_sheet.dart';
import '../../core/app_colors.dart';
import '../../i18n/t.dart';
import '../../state/auth_controller.dart';
import 'green_header.dart';
import 'language_toggle.dart';
import 'lucide_icons.dart';
import 'role_selector.dart';
import 'phone_scale.dart';
import 'session_transitions.dart';

/// Shared shell for the auth screens (Sign in, Create account, Reset,
/// Check your email, Account rules, Verify email): a curved green header
/// (soft light, faint leaves, "← back" and the EN/TL switch, the logo or an
/// icon, the title and the line under it), the screen's content on a white
/// card that overlaps the header, and a small link at the bottom ("About
/// Sow2Track" unless [bottom] says otherwise). Same look as Web's `AuthShell`.
class AuthScaffold extends StatelessWidget {
  const AuthScaffold({
    super.key,
    required this.title,
    required this.subtitle,
    required this.child,
    this.icon,
    this.compact = false,
    this.backLabel,
    this.onBack,
    this.aboutRole = SignUpRole.owner,
    this.bottom,
  });

  final String title;
  final String subtitle;
  final Widget child;

  /// An icon in the header's circle instead of the pig logo (and a smaller header).
  final LucideGlyph? icon;

  /// A smaller header with the logo (Create account: more room for the form).
  final bool compact;

  /// "← Sign in" at the top of the header.
  final String? backLabel;
  final VoidCallback? onBack;

  /// The role the About sheet opens on (the role picked on the screen).
  final SignUpRole aboutRole;

  /// Under the card. Defaults to the "About Sow2Track" link; pass
  /// `SizedBox.shrink()` for nothing.
  final Widget? bottom;

  @override
  Widget build(BuildContext context) {
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      // The mockup's numbers on its 300-wide phone, scaled to this phone.
      child: PhoneScale(
        child: Theme(
          data: _mockupTheme(Theme.of(context)),
          child: Scaffold(
            backgroundColor: AppColors.white,
            body: SingleChildScrollView(
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 480),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      _Header(
                        title: title,
                        subtitle: subtitle,
                        icon: icon,
                        compact: compact,
                        backLabel: backLabel,
                        onBack: onBack,
                      ),
                      // The card overlaps the header's curved edge; on opening it
                      // rises once the green has settled into the header.
                      _RiseIn(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Transform.translate(
                              offset: const Offset(0, -24),
                              child: Container(
                                margin: const EdgeInsets.symmetric(
                                  horizontal: 14,
                                ),
                                padding: const EdgeInsets.fromLTRB(
                                  14,
                                  14,
                                  14,
                                  16,
                                ),
                                decoration: BoxDecoration(
                                  color: AppColors.white,
                                  borderRadius: BorderRadius.circular(18),
                                  boxShadow: const [
                                    BoxShadow(
                                      color: Color(0x0A041E16),
                                      spreadRadius: 1,
                                    ),
                                    BoxShadow(
                                      color: Color(0x40041E16),
                                      blurRadius: 34,
                                      offset: Offset(0, 18),
                                      spreadRadius: -18,
                                    ),
                                  ],
                                ),
                                child: _LanguageFade(child: child),
                              ),
                            ),
                            // The mockup's .about: 16 above (less the card's -24 overlap), 18 below.
                            Transform.translate(
                              offset: const Offset(0, -24),
                              child: Padding(
                                padding: const EdgeInsets.only(
                                  top: 16,
                                  bottom: 18,
                                ),
                                child:
                                    bottom ??
                                    Center(child: _AboutLink(role: aboutRole)),
                              ),
                            ),
                          ],
                        ),
                      ),
                      SizedBox(height: MediaQuery.paddingOf(context).bottom),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The mockup's fields and button: 44 high fields with 13.5 text and 11
/// corners, a 46 high button with 14 semibold text.
ThemeData _mockupTheme(ThemeData base) {
  OutlineInputBorder border(Color color, [double width = 1]) =>
      OutlineInputBorder(
        borderRadius: BorderRadius.circular(11),
        borderSide: BorderSide(color: color, width: width),
      );
  return base.copyWith(
    inputDecorationTheme: base.inputDecorationTheme.copyWith(
      isDense: true,
      // Every login field has an icon on the left (which brings its own 12),
      // so no start padding: the red message lines up with the field's edge.
      contentPadding: const EdgeInsetsDirectional.fromSTEB(0, 13, 12, 13),
      hintStyle: const TextStyle(fontSize: 13.5, color: AppColors.neutral400),
      errorStyle: const TextStyle(fontSize: 11, color: AppColors.red600),
      border: border(AppColors.neutral200),
      enabledBorder: border(AppColors.neutral200),
      focusedBorder: border(AppColors.emerald600),
      errorBorder: border(AppColors.red600),
      focusedErrorBorder: border(AppColors.red600),
      disabledBorder: border(AppColors.neutral200),
      // No 48 minimum from the end icons: the field stays the mockup's 46.
      suffixIconConstraints: const BoxConstraints(minWidth: 36, minHeight: 0),
    ),
    iconButtonTheme: const IconButtonThemeData(
      style: ButtonStyle(
        minimumSize: WidgetStatePropertyAll(Size(36, 36)),
        padding: WidgetStatePropertyAll(EdgeInsets.all(6)),
        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
      ),
    ),
    textTheme: base.textTheme.copyWith(
      bodyLarge: base.textTheme.bodyLarge?.copyWith(fontSize: 13.5),
      titleMedium: base.textTheme.titleMedium?.copyWith(fontSize: 13.5),
    ),
    elevatedButtonTheme: ElevatedButtonThemeData(
      style: (base.elevatedButtonTheme.style ?? const ButtonStyle()).copyWith(
        minimumSize: const WidgetStatePropertyAll(Size.fromHeight(46)),
        fixedSize: const WidgetStatePropertyAll(Size.fromHeight(46)),
        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
        shape: WidgetStatePropertyAll(
          RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        ),
        textStyle: const WidgetStatePropertyAll(
          TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
        ),
      ),
    ),
  );
}

class _Header extends StatelessWidget {
  const _Header({
    required this.title,
    required this.subtitle,
    this.icon,
    this.compact = false,
    this.backLabel,
    this.onBack,
  });

  final String title;
  final String subtitle;
  final LucideGlyph? icon;
  final bool compact;
  final String? backLabel;
  final VoidCallback? onBack;

  @override
  Widget build(BuildContext context) {
    final big = icon == null && !compact;
    final width = MediaQuery.sizeOf(context).width.clamp(0.0, 480.0);
    return SettleAnchor(
      logo: false,
      child: ClipRRect(
        borderRadius: BorderRadius.vertical(
          bottom: Radius.elliptical(width / 2, 26),
        ),
        child: DecoratedBox(
          decoration: const BoxDecoration(gradient: authHeaderGreen),
          child: Stack(
            children: [
              const Positioned.fill(child: GreenHeaderLeaves()),
              Padding(
                padding: EdgeInsets.fromLTRB(
                  18,
                  math.max(
                    big ? 38.0 : 34.0,
                    MediaQuery.paddingOf(context).top + 14,
                  ),
                  18,
                  big ? 44 : 36,
                ),
                child: Column(
                  children: [
                    ConstrainedBox(
                      constraints: const BoxConstraints(minHeight: 26),
                      child: Row(
                        children: [
                          if (backLabel != null)
                            InkWell(
                              key: const Key('authBack'),
                              onTap: onBack,
                              borderRadius: BorderRadius.circular(8),
                              child: Padding(
                                padding: const EdgeInsets.fromLTRB(2, 4, 6, 4),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    const LucideIcon(
                                      Lucide.chevronLeft,
                                      size: 14,
                                      color: AppColors.white,
                                    ),
                                    const SizedBox(width: 3),
                                    Text(
                                      backLabel!,
                                      style: const TextStyle(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w600,
                                        color: AppColors.white,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          const Spacer(),
                          const LanguageToggle(onGreen: true),
                        ],
                      ),
                    ),
                    SizedBox(height: big ? 6 : 2),
                    if (icon == null)
                      SettleAnchor(
                        logo: true,
                        child: LogoDisc(size: big ? 64 : 48),
                      )
                    else
                      Container(
                        width: 48,
                        height: 48,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.15),
                          shape: BoxShape.circle,
                          border: Border.all(
                            color: Colors.white.withValues(alpha: 0.35),
                            width: 1.5,
                          ),
                        ),
                        child: LucideIcon(
                          icon!,
                          size: 22,
                          color: AppColors.white,
                        ),
                      ),
                    SizedBox(height: big ? 10 : 8),
                    _LanguageFade(
                      child: Column(
                        children: [
                          Text(
                            title,
                            textAlign: TextAlign.center,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: big ? 21 : 18,
                              fontWeight: FontWeight.w700,
                              height: 1.2,
                              letterSpacing: big ? -0.21 : -0.18,
                              color: AppColors.white,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            subtitle,
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 12,
                              height: 1.25,
                              color: Colors.white.withValues(alpha: 0.85),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// On opening, the card (and the link under it) rises once the green has
/// settled into the header; any other time it's simply there.
class _RiseIn extends StatefulWidget {
  const _RiseIn({required this.child});

  final Widget child;

  @override
  State<_RiseIn> createState() => _RiseInState();
}

class _RiseInState extends State<_RiseIn> with SingleTickerProviderStateMixin {
  late final _rise = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 700),
  );

  @override
  void initState() {
    super.initState();
    if (SettleAnchor.launchDone.value) {
      _rise.value = 1;
    } else {
      SettleAnchor.launchDone.addListener(_launched);
    }
  }

  void _launched() {
    if (!SettleAnchor.launchDone.value) return;
    SettleAnchor.launchDone.removeListener(_launched);
    if (mounted) _rise.forward();
  }

  @override
  void dispose() {
    SettleAnchor.launchDone.removeListener(_launched);
    _rise.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: _rise,
    builder: (context, child) {
      final t = const Cubic(0.2, 0.8, 0.2, 1).transform(_rise.value);
      return Opacity(
        opacity: Curves.easeOut.transform(_rise.value),
        child: Transform.translate(
          offset: Offset(0, 24 * (1 - t)),
          child: child,
        ),
      );
    },
    child: widget.child,
  );
}

/// Switching EN | TL: the words fade back in (the form keeps what was typed).
class _LanguageFade extends StatefulWidget {
  const _LanguageFade({required this.child});

  final Widget child;

  @override
  State<_LanguageFade> createState() => _LanguageFadeState();
}

class _LanguageFadeState extends State<_LanguageFade>
    with SingleTickerProviderStateMixin {
  late final _fade = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 350),
    value: 1,
  );
  String? _language;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final language = context.watch<AuthController>().language;
    if (_language != null && _language != language) _fade.forward(from: 0);
    _language = language;
  }

  @override
  void dispose() {
    _fade.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) =>
      FadeTransition(opacity: _fade, child: widget.child);
}

/// "ⓘ About Sow2Track" — opens the About sheet (Features, Roles, How to use).
class _AboutLink extends StatelessWidget {
  const _AboutLink({required this.role});

  final SignUpRole role;

  @override
  Widget build(BuildContext context) => AuthBottomLink(
    key: const Key('aboutLink'),
    icon: Lucide.info,
    label: context.t('aboutAppTitle'),
    onTap: () =>
        showAboutSow2TrackSheet(context, tab: AboutTab.features, role: role),
  );
}

/// A soft rounded link under the auth card ("About Sow2Track", "Get help").
class AuthBottomLink extends StatelessWidget {
  const AuthBottomLink({
    super.key,
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final LucideGlyph icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Material(
    color: AppColors.neutral50,
    shape: const StadiumBorder(side: BorderSide(color: AppColors.neutral100)),
    child: InkWell(
      onTap: onTap,
      customBorder: const StadiumBorder(),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 7),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            LucideIcon(icon, size: 14, color: AppColors.emerald600),
            const SizedBox(width: 6),
            Text(
              label,
              style: const TextStyle(fontSize: 12, color: AppColors.neutral600),
            ),
          ],
        ),
      ),
    ),
  );
}
