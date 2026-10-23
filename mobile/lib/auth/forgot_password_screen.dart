import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import 'login_help.dart';
import '../core/auth_error_messages.dart';
import '../i18n/t.dart';
import '../services/user_api.dart';
import '../state/auth_controller.dart';
import '../shared/widgets/auth_common.dart';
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

    final language = context.read<AuthController>().language;
    try {
      // Only a registered email gets a link: an unknown one is told so.
      final status = await context.read<UserApi>().checkResetEmail(_email.text.trim());
      if (!mounted) return;
      if (status == 'not-registered' || status == 'disabled') {
        setState(() => _error = status == 'disabled'
            ? context.tRead('aeDisabled', {'email': supportEmail})
            : context.tRead('rcNotRegistered'));
        return;
      }
      await context
          .read<AuthController>()
          .sendPasswordResetEmail(_email.text.trim());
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
      await context
          .read<AuthController>()
          .sendPasswordResetEmail(_email.text.trim());
      if (!mounted) return;
      showSnack(context, context.tRead('resetLinkResentMessage'));
      _startCooldown();
    } catch (error) {
      if (!mounted) return;
      showSnack(context, resetPasswordErrorMessage(error, language), isError: true);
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
      child: Form(
        key: _formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            AuthHeader(
              title: context.t('authResetPassword'),
              subtitle: context.t('resetPasswordEmailInstructions'),
              leading: const _MailBadge(size: 68, iconSize: 30, circle: false),
            ),
            const SizedBox(height: 24),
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
              enabled: !_loading,
              onFieldSubmitted: (_) => _submit(),
              validator: _validateEmail,
            ),
            const SizedBox(height: 22),
            PrimaryButton(
              label: context.t('authSendResetLink'),
              loading: _loading,
              onPressed: _submit,
            ),
            const SizedBox(height: 12),
            BackToSignInLink(onTap: _loading ? null : _backToSignIn),
            const SizedBox(height: 16),
            const LoginHelpBox(),
          ],
        ),
      ),
    );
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
          AuthHeader(
            title: context.t('checkYourEmailTitle'),
            subtitle: context.t('resetLinkSentTo', {'email': email}),
            leading: const _MailBadge(size: 76, iconSize: 34, circle: true),
          ),
          const SizedBox(height: 16),
          Container(
            key: const Key('resetCheckSpam'),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(color: AppColors.amber50, borderRadius: BorderRadius.circular(10)),
            child: Text(
              context.t('authCheckSpam'),
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 13, color: AppColors.amber800),
            ),
          ),
          const SizedBox(height: 20),
          OutlinedButton.icon(
            onPressed: resendEnabled ? onResend : null,
            icon: resending
                ? const SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const LucideIcon(Lucide.rotateCcw, size: 18),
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
          const SizedBox(height: 20),
          const LoginHelpBox(),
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
        child: LucideIcon(
          Lucide.mail,
          size: iconSize,
          color: AppColors.emerald600,
        ),
      ),
    );
  }
}
