import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/app_colors.dart';
import '../../core/date_utils.dart';
import '../../i18n/t.dart';
import '../../state/auth_controller.dart';
import 'lucide_icons.dart';
import 'snack.dart';

/// Email verification, shared by the top bar and Settings → Account
/// Settings. Same as Web's `VerifyEmailBanner` / `EmailVerificationStatus`.

/// Verified just now ("I've verified") — the saved sign-in catches up later.
final ValueNotifier<bool> _verifiedNow = ValueNotifier(false);

/// The signed-in user's email is verified (or was just now).
bool emailIsVerified(BuildContext context) {
  final user = context.watch<AuthController?>()?.user;
  return user == null || user.emailVerified || _verifiedNow.value;
}

/// "Send link again": the verify email, again. The message to show, and
/// whether it went.
Future<({String key, bool ok})> _sendVerification(BuildContext context) async {
  final user = context.read<AuthController?>()?.user;
  if (user == null) return (key: 'verifyEmailTooSoon', ok: false);
  try {
    await user.sendEmailVerification();
    return (key: 'verifyEmailSent', ok: true);
  } catch (_) {
    return (key: 'verifyEmailTooSoon', ok: false);
  }
}

/// "I've verified": re-reads the account. The message to show, and whether
/// it's verified now.
Future<({String key, bool ok})> _checkVerified(BuildContext context) async {
  final user = context.read<AuthController?>()?.user;
  if (user == null) return (key: 'verifyEmailNotYet', ok: false);
  try {
    await user.reload();
    final verified = FirebaseAuth.instance.currentUser?.emailVerified == true;
    if (verified) _verifiedNow.value = true;
    return (
      key: verified ? 'verifyEmailThanks' : 'verifyEmailNotYet',
      ok: verified,
    );
  } catch (_) {
    return (key: 'verifyEmailNotYet', ok: false);
  }
}

/// The Verify email screen's "Resend link" — whether it went.
Future<bool> sendVerificationLink(BuildContext context) async =>
    (await _sendVerification(context)).ok;

/// The Verify email screen's "I've verified" — whether it's verified now.
Future<bool> confirmEmailVerified(BuildContext context) async =>
    (await _checkVerified(context)).ok;

/// Settings' "Send link again" — its message as a pop-up.
Future<void> resendVerificationEmail(BuildContext context) async {
  final r = await _sendVerification(context);
  if (context.mounted) showSnack(context, context.tRead(r.key), isError: !r.ok);
}

/// Settings' "I've verified" — its message as a pop-up.
Future<void> checkEmailVerified(BuildContext context) async {
  final r = await _checkVerified(context);
  if (context.mounted) {
    showSnack(
      context,
      context.tRead(r.key),
      tone: r.ok ? SnackTone.success : SnackTone.info,
    );
  }
}

/// "Please verify your email" over every screen until it's done — a
/// reminder, never a block: a verified email is what "Forgot password"
/// relies on. ✕ hides it until tomorrow (Settings → Account Settings always
/// has it). Wraps the app's screens (MaterialApp.builder), so it sits under
/// the status bar, above them — outside the navigator, so no tooltips or
/// pop-ups here: its messages show in the bar itself.
class VerifyEmailGate extends StatefulWidget {
  const VerifyEmailGate({super.key, required this.child});

  final Widget child;

  @override
  State<VerifyEmailGate> createState() => _VerifyEmailGateState();
}

class _VerifyEmailGateState extends State<VerifyEmailGate>
    with WidgetsBindingObserver {
  static const _hiddenKey = 'verifyEmailHiddenOn';
  bool _busy = false;

  /// Hidden today (✕) — read once from the phone.
  bool _hiddenToday = false;

  /// The last button's message, shown in the bar for a few seconds.
  ({String key, bool ok})? _message;
  Timer? _messageTimer;

  @override
  void initState() {
    super.initState();
    _verifiedNow.addListener(_changed);
    WidgetsBinding.instance.addObserver(this);
    SharedPreferences.getInstance()
        .then((prefs) {
          if (mounted && prefs.getString(_hiddenKey) == todayString()) {
            setState(() => _hiddenToday = true);
          }
        })
        .catchError((_) {});
  }

  @override
  void dispose() {
    _messageTimer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    _verifiedNow.removeListener(_changed);
    super.dispose();
  }

  void _changed() => setState(() {});

  // Back from Gmail / the browser (where the link was opened): check again
  // quietly — verified, the bar and the Settings box go away by themselves.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed || _verifiedNow.value) return;
    final user = context.read<AuthController?>()?.user;
    if (user == null || user.emailVerified) return;
    user
        .reload()
        .then((_) {
          if (FirebaseAuth.instance.currentUser?.emailVerified == true) {
            _verifiedNow.value = true;
          }
        })
        .catchError((_) {});
  }

  Future<void> _hideToday() async {
    setState(() => _hiddenToday = true);
    try {
      (await SharedPreferences.getInstance()).setString(
        _hiddenKey,
        todayString(),
      );
    } catch (_) {}
  }

  Future<void> _run(
    Future<({String key, bool ok})> Function(BuildContext) action,
  ) async {
    setState(() => _busy = true);
    final r = await action(context);
    if (!mounted) return;
    _messageTimer?.cancel();
    _messageTimer = Timer(const Duration(seconds: 5), () {
      if (mounted) setState(() => _message = null);
    });
    setState(() {
      _busy = false;
      _message = r;
    });
  }

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AuthController?>()?.user;
    if (_hiddenToday || emailIsVerified(context) || user == null) {
      return widget.child;
    }
    final padding = MediaQuery.paddingOf(context);
    final message = _message;
    return Column(
      children: [
        Material(
          key: const Key('verifyEmailBanner'),
          color: AppColors.amber50,
          child: Container(
            decoration: const BoxDecoration(
              border: Border(bottom: BorderSide(color: AppColors.amber200)),
            ),
            padding: EdgeInsets.fromLTRB(16, padding.top + 10, 6, 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Padding(
                      padding: EdgeInsets.only(top: 1),
                      child: LucideIcon(
                        Lucide.mail,
                        size: 18,
                        color: AppColors.amber700,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            context.t('emailNotVerifiedStatus'),
                            style: const TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w600,
                              color: AppColors.amber900,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            message != null
                                ? context.t(message.key)
                                : '${user.email ?? ''} · ${context.t('verifyEmailWhy')}',
                            key: const Key('verifyEmailBannerText'),
                            style: TextStyle(
                              fontSize: 13,
                              fontWeight: message != null
                                  ? FontWeight.w600
                                  : FontWeight.w400,
                              color: message == null
                                  ? AppColors.amber800
                                  : message.ok
                                  ? AppColors.emerald700
                                  : AppColors.red700,
                            ),
                          ),
                        ],
                      ),
                    ),
                    // Hide until tomorrow (no tooltip: outside the navigator).
                    Semantics(
                      button: true,
                      label: context.t('verifyEmailHideToday'),
                      child: InkResponse(
                        key: const Key('verifyEmailHide'),
                        onTap: _hideToday,
                        radius: 20,
                        child: const Padding(
                          padding: EdgeInsets.all(8),
                          child: LucideIcon(
                            Lucide.x,
                            size: 18,
                            color: AppColors.amber800,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Padding(
                  padding: const EdgeInsets.only(right: 10),
                  child: _VerifyButtons(
                    busy: _busy,
                    onResend: () => _run(_sendVerification),
                    onDone: () => _run(_checkVerified),
                  ),
                ),
              ],
            ),
          ),
        ),
        // The screens below no longer need room for the status bar.
        Expanded(
          child: MediaQuery.removePadding(
            context: context,
            removeTop: true,
            child: widget.child,
          ),
        ),
      ],
    );
  }
}

/// Settings → Account Settings, under the email: a soft box until verified —
/// what's wrong, why it matters, and the top bar's two buttons (always here,
/// even when the bar is hidden). Nothing once verified ([EmailVerifiedTag]
/// sits by the label instead).
class EmailVerificationStatus extends StatefulWidget {
  const EmailVerificationStatus({super.key});

  @override
  State<EmailVerificationStatus> createState() =>
      _EmailVerificationStatusState();
}

class _EmailVerificationStatusState extends State<EmailVerificationStatus> {
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _verifiedNow.addListener(_changed);
  }

  @override
  void dispose() {
    _verifiedNow.removeListener(_changed);
    super.dispose();
  }

  void _changed() => setState(() {});

  Future<void> _run(Future<void> Function(BuildContext) action) async {
    setState(() => _busy = true);
    await action(context);
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    if (emailIsVerified(context)) return const SizedBox.shrink();
    ButtonStyle style(Color fg, Color border) => OutlinedButton.styleFrom(
      foregroundColor: fg,
      backgroundColor: AppColors.white,
      side: BorderSide(color: border),
      minimumSize: const Size(0, 44),
      padding: const EdgeInsets.symmetric(horizontal: 10),
      textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
    );
    return Container(
      key: const Key('emailVerificationStatus'),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.amber50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.amber200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Padding(
                padding: EdgeInsets.only(top: 1),
                child: LucideIcon(
                  Lucide.mail,
                  size: 18,
                  color: AppColors.amber700,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      context.t('emailNotVerifiedStatus'),
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: AppColors.amber900,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      context.t('verifyEmailWhy'),
                      style: const TextStyle(
                        fontSize: 13,
                        color: AppColors.amber800,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: _busy ? null : () => _run(resendVerificationEmail),
                  style: style(AppColors.neutral700, AppColors.neutral300),
                  child: Text(context.t('verifyEmailResend')),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton(
                  key: const Key('verifyEmailDone'),
                  onPressed: _busy ? null : () => _run(checkEmailVerified),
                  style: style(AppColors.emerald700, AppColors.emerald300),
                  child: Text(context.t('verifyEmailDone')),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// "✓ Verified" next to the Email label, once verified.
class EmailVerifiedTag extends StatelessWidget {
  const EmailVerifiedTag({super.key});

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<bool>(
      valueListenable: _verifiedNow,
      builder: (context, _, _) {
        if (!emailIsVerified(context)) return const SizedBox.shrink();
        return Container(
          key: const Key('emailVerifiedTag'),
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
          decoration: BoxDecoration(
            color: AppColors.emerald50,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: AppColors.emerald200),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              const LucideIcon(
                Lucide.check,
                size: 12,
                color: AppColors.emerald700,
              ),
              const SizedBox(width: 4),
              Text(
                context.t('emailVerifiedStatus'),
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: AppColors.emerald700,
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}

class _VerifyButtons extends StatelessWidget {
  const _VerifyButtons({
    required this.busy,
    required this.onResend,
    required this.onDone,
  });

  final bool busy;
  final VoidCallback onResend;
  final VoidCallback onDone;

  @override
  Widget build(BuildContext context) {
    ButtonStyle style(Color fg, Color border) => OutlinedButton.styleFrom(
      foregroundColor: fg,
      backgroundColor: AppColors.white,
      side: BorderSide(color: border),
      minimumSize: const Size(0, 40),
      padding: const EdgeInsets.symmetric(horizontal: 10),
      textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
    );
    return Row(
      children: [
        Expanded(
          child: OutlinedButton(
            onPressed: busy ? null : onResend,
            style: style(AppColors.neutral700, AppColors.neutral300),
            child: Text(context.t('verifyEmailResend')),
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: OutlinedButton(
            key: const Key('verifyEmailDone'),
            onPressed: busy ? null : onDone,
            style: style(AppColors.emerald700, AppColors.emerald300),
            child: Text(context.t('verifyEmailDone')),
          ),
        ),
      ],
    );
  }
}
