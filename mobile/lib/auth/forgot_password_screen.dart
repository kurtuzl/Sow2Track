import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/auth_error_messages.dart';
import '../i18n/t.dart';
import '../state/auth_controller.dart';
import '../shared/widgets/auth_common.dart';
import '../shared/widgets/auth_error_banner.dart';
import '../shared/widgets/auth_scaffold.dart';
import '../shared/widgets/app_text_field.dart';
import '../shared/widgets/primary_button.dart';
import '../shared/widgets/snack.dart';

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

  void _backToSignIn() => context.go('/login');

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

    try {
      await context
          .read<AuthController>()
          .sendPasswordResetEmail(_email.text.trim());
      if (!mounted) return;
      setState(() => _sent = true);
      _startCooldown();
    } on FirebaseAuthException catch (error) {
      if (!mounted) return;
      // Enumeration-safe: don't reveal whether the address has an account.
      if (error.code == 'user-not-found') {
        setState(() => _sent = true);
        _startCooldown();
      } else {
        setState(() => _error = resetPasswordErrorMessage(error));
      }
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = resetPasswordErrorMessage(error));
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
    try {
      await context
          .read<AuthController>()
          .sendPasswordResetEmail(_email.text.trim());
      if (!mounted) return;
      showSnack(context, context.tRead('resetLinkResentMessage'));
      _startCooldown();
    } on FirebaseAuthException catch (error) {
      if (!mounted) return;
      if (error.code != 'user-not-found') {
        showSnack(context, resetPasswordErrorMessage(error), isError: true);
      } else {
        showSnack(context, context.tRead('resetLinkResentMessage'));
        _startCooldown();
      }
    } catch (error) {
      if (!mounted) return;
      showSnack(context, resetPasswordErrorMessage(error), isError: true);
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
        onBack: _backToSignIn,
        onResend: _resend,
        resending: _resending,
        cooldown: _cooldown,
      );
    }

    return AuthScaffold(
      child: Form(
        key: _formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Column(
              children: [
                const _MailBadge(size: 64, iconSize: 32, circle: false),
                const SizedBox(height: 20),
                Text(
                  context.t('authResetPassword'),
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 24,
                    fontWeight: FontWeight.w700,
                    color: AppColors.neutral900,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  context.t('resetPasswordEmailInstructions'),
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 14,
                    height: 1.6,
                    color: AppColors.neutral600,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 32),
            if (_error != null) ...[
              AuthErrorBanner(message: _error!),
              const SizedBox(height: 16),
            ],
            AppTextField(
              label: context.t('emailLabel'),
              controller: _email,
              hintText: 'you@example.com',
              keyboardType: TextInputType.emailAddress,
              textInputAction: TextInputAction.done,
              autofillHints: const [AutofillHints.email],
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
            const SizedBox(height: 16),
            BackToSignInLink(onTap: _loading ? null : _backToSignIn),
          ],
        ),
      ),
    );
  }
}

/// The "sent" confirmation sub-screen.
class _SentView extends StatelessWidget {
  const _SentView({
    required this.onBack,
    required this.onResend,
    required this.resending,
    required this.cooldown,
  });

  final VoidCallback onBack;
  final VoidCallback onResend;
  final bool resending;

  /// Seconds remaining before Resend is available again; 0 means ready.
  final int cooldown;

  @override
  Widget build(BuildContext context) {
    final resendEnabled = !resending && cooldown == 0;
    final resendLabel = resending
        ? context.t('sendingEllipsis')
        : cooldown > 0
            ? context.t('resendAvailableIn', {'seconds': '$cooldown'})
            : context.t('resendResetLinkButton');

    return AuthScaffold(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const _MailBadge(size: 80, iconSize: 36, circle: true),
          const SizedBox(height: 24),
          Text(
            context.t('checkYourEmailTitle'),
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w700,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 12),
          Text(
            context.t('resetLinkSentMessage'),
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 14,
              height: 1.6,
              color: AppColors.neutral600,
            ),
          ),
          const SizedBox(height: 24),
          OutlinedButton.icon(
            onPressed: resendEnabled ? onResend : null,
            icon: resending
                ? const SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.replay_rounded, size: 18),
            label: Text(resendLabel),
            style: OutlinedButton.styleFrom(
              foregroundColor: AppColors.neutral700,
              disabledForegroundColor: AppColors.neutral400,
              side: BorderSide(
                color: resendEnabled ? AppColors.neutral300 : AppColors.neutral200,
              ),
              minimumSize: const Size.fromHeight(48),
            ),
          ),
          const SizedBox(height: 16),
          PrimaryButton(label: context.t('backToSignIn'), onPressed: onBack),
        ],
      ),
    );
  }
}

/// Emerald-100 badge with a Mail glyph — square (`rounded-2xl`) on the form
/// screen, circular on the confirmation screen.
class _MailBadge extends StatelessWidget {
  const _MailBadge({
    required this.size,
    required this.iconSize,
    required this.circle,
  });

  final double size;
  final double iconSize;
  final bool circle;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          color: AppColors.emerald100,
          shape: circle ? BoxShape.circle : BoxShape.rectangle,
          borderRadius: circle ? null : BorderRadius.circular(16),
        ),
        child: Icon(
          Icons.mail_rounded,
          size: iconSize,
          color: AppColors.emerald600,
        ),
      ),
    );
  }
}
