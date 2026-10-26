import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import 'login_help.dart';
import '../core/auth_error_messages.dart';
import '../i18n/t.dart';
import '../services/user_api.dart';
import '../state/auth_controller.dart';
import '../shared/widgets/auth_error_banner.dart';
import '../shared/widgets/auth_scaffold.dart';
import '../shared/widgets/app_text_field.dart';
import '../shared/widgets/primary_button.dart';
import '../shared/widgets/snack.dart';
import '../shared/widgets/lucide_icons.dart';

// Short cooldown after a (re)send so the resend action can't be spammed —
// same concept and duration as Web's ForgotPasswordPage.tsx.
const _resendCooldownSeconds = 30;

/// Reset-password flow — Figma `auth/Login.tsx` (`screen === "forgot"` then
/// `"sent"`). Uses `FirebaseAuth.sendPasswordResetEmail`.
class ForgotPasswordScreen extends StatefulWidget {
  const ForgotPasswordScreen({super.key});

  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> {
  final _formKey = GlobalKey<FormState>();
  final _email = TextEditingController();

  bool _loading = false;
  bool _sent = false;
  String? _error;

  bool _resending = false;
  int _cooldown = 0;
  Timer? _cooldownTimer;

  @override
  void dispose() {
    _email.dispose();
    _cooldownTimer?.cancel();
    super.dispose();
  }

  void _backToSignIn() =>
      context.canPop() ? context.pop() : context.go('/login');

  void _startCooldown() {
    _cooldownTimer?.cancel();
    setState(() => _cooldown = _resendCooldownSeconds);
    _cooldownTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (!mounted) {
        timer.cancel();
        return;
      }
      if (_cooldown <= 1) {
        timer.cancel();
        setState(() => _cooldown = 0);
      } else {
        setState(() => _cooldown--);
      }
    });
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    if (!_formKey.currentState!.validate()) return;

    setState(() {
      _loading = true;
      _error = null;
    });

    final language = context.read<AuthController>().language;
    try {
      // Only a registered email gets a link: an unknown one is told so.
      final status = await context.read<UserApi>().checkResetEmail(
        _email.text.trim(),
      );
      if (!mounted) return;
      if (status == 'not-registered' || status == 'disabled') {
        setState(
          () => _error = status == 'disabled'
              ? context.tRead('aeDisabled', {'email': supportEmail})
              : context.tRead('rcNotRegistered'),
        );
        return;
      }
      await context.read<AuthController>().sendPasswordResetEmail(
        _email.text.trim(),
      );
      if (!mounted) return;
      setState(() => _sent = true);
      _startCooldown();
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = resetPasswordErrorMessage(error, language));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  // Reuses the exact same Firebase password-reset call as the initial send
  // (AuthController.sendPasswordResetEmail) — no new auth mechanism, just
  // calling it again for the same address.
  Future<void> _resend() async {
    if (_cooldown > 0 || _resending) return;
    setState(() => _resending = true);
    final language = context.read<AuthController>().language;
    try {
      await context.read<AuthController>().sendPasswordResetEmail(
        _email.text.trim(),
      );
      if (!mounted) return;
      showSnack(context, context.tRead('resetLinkResentMessage'));
      _startCooldown();
    } catch (error) {
      if (!mounted) return;
      showSnack(
        context,
        resetPasswordErrorMessage(error, language),
        isError: true,
      );
    } finally {
      if (mounted) setState(() => _resending = false);
    }
  }

  String? _validateEmail(String? value) {
    final text = value?.trim() ?? '';
    if (text.isEmpty) return context.tRead('enterYourEmail');
    if (!text.contains('@') || !text.contains('.')) {
      return context.tRead('enterValidEmail');
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    if (_sent) {
      return _SentView(
        email: _email.text.trim(),
        onBack: _backToSignIn,
        onResend: _resend,
        resending: _resending,
        cooldown: _cooldown,
      );
    }

    return AuthScaffold(
      title: context.t('authResetPassword'),
      subtitle: context.t('resetPasswordSub'),
      icon: Lucide.mail,
      backLabel: context.t('authSignIn'),
      onBack: _loading ? null : _backToSignIn,
      bottom: const LoginHelpLink(),
      child: Form(
        key: _formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (_error != null) ...[
              AuthErrorBanner(message: _error!),
              const SizedBox(height: 16),
            ],
            AppTextField(
              label: context.t('emailLabel'),
              controller: _email,
              hintText: 'you@farm.com',
              keyboardType: TextInputType.emailAddress,
              textInputAction: TextInputAction.done,
              autofillHints: const [AutofillHints.email],
              prefixIcon: Lucide.mail,
              looksRight: (text) => text.contains('@') && text.contains('.'),
              enabled: !_loading,
              onFieldSubmitted: (_) => _submit(),
              validator: _validateEmail,
            ),
            const SizedBox(height: 16),
            PrimaryButton(
              label: context.t('authSendResetLink'),
              loading: _loading,
              onPressed: _submit,
            ),
          ],
        ),
      ),
    );
  }
}

/// Opens the phone's email app (Android, see MainActivity); a short note if there is none.
Future<void> _openEmailApp(BuildContext context, String email) async {
  var opened = false;
  try {
    opened =
        await const MethodChannel('sow2track/email')
            .invokeMethod<bool>('openInbox', {'email': email}) ??
        false;
  } on PlatformException {
    opened = false;
  } on MissingPluginException {
    opened = false;
  }
  if (!opened && context.mounted) {
    showSnack(context, context.tRead('noEmailApp'), isError: true);
  }
}

/// The "sent" confirmation sub-screen.
class _SentView extends StatelessWidget {
  const _SentView({
    required this.email,
    required this.onBack,
    required this.onResend,
    required this.resending,
    required this.cooldown,
  });

  /// Where the link went.
  final String email;
  final VoidCallback onBack;
  final VoidCallback onResend;
  final bool resending;

  /// Seconds remaining before Resend is available again; 0 means ready.
  final int cooldown;

  @override
  Widget build(BuildContext context) {
    final resendLabel = resending
        ? context.t('sendingEllipsis')
        : cooldown > 0
        ? context.t('resendAvailableIn', {'seconds': '$cooldown'})
        : context.t('resendResetLinkButton');

    return AuthScaffold(
      title: context.t('checkYourEmailTitle'),
      subtitle: context.t('resetSentShort'),
      icon: Lucide.mail,
      backLabel: context.t('authSignIn'),
      onBack: onBack,
      bottom: const LoginHelpLink(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Where it went, what to do, then Back to Sign in; resend is a quiet link.
          const SizedBox(height: 8),
          Center(
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
              decoration: BoxDecoration(
                color: AppColors.emerald50,
                borderRadius: BorderRadius.circular(999),
              ),
              child: Text(
                email,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                  color: AppColors.emerald700,
                ),
              ),
            ),
          ),
          const SizedBox(height: 10),
          Text(
            context.t('resetSentBody'),
            key: const Key('resetCheckSpam'),
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 12,
              height: 1.5,
              color: AppColors.neutral600,
            ),
          ),
          const SizedBox(height: 16),
          // Like the mockup: Open email app, then a light Back to Sign In.
          PrimaryButton(
            label: context.t('openEmailApp'),
            onPressed: () => _openEmailApp(context, email),
          ),
          const SizedBox(height: 8),
          SizedBox(
            height: 46,
            child: TextButton(
              key: const Key('sentBackToSignIn'),
              onPressed: onBack,
              style: TextButton.styleFrom(
                backgroundColor: AppColors.emerald50,
                foregroundColor: AppColors.emerald700,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
                textStyle: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                ),
              ),
              child: Text(context.t('backToSignIn')),
            ),
          ),
          const SizedBox(height: 6),
          Center(
            child: cooldown > 0 || resending
                ? Padding(
                    padding: const EdgeInsets.symmetric(vertical: 6),
                    child: Text(
                      resendLabel,
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.neutral500,
                      ),
                    ),
                  )
                : InkWell(
                    onTap: onResend,
                    borderRadius: BorderRadius.circular(6),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 6,
                        vertical: 6,
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const LucideIcon(
                            Lucide.rotateCcw,
                            size: 14,
                            color: AppColors.emerald700,
                          ),
                          const SizedBox(width: 6),
                          Text(
                            resendLabel,
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: AppColors.emerald700,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
          ),
        ],
      ),
    );
  }
}
