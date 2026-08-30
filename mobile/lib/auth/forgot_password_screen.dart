import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/auth_error_messages.dart';
import '../state/auth_controller.dart';
import '../shared/widgets/auth_common.dart';
import '../shared/widgets/auth_error_banner.dart';
import '../shared/widgets/auth_scaffold.dart';
import '../shared/widgets/app_text_field.dart';
import '../shared/widgets/primary_button.dart';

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

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  void _backToSignIn() => context.go('/login');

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
    } on FirebaseAuthException catch (error) {
      if (!mounted) return;
      // Enumeration-safe: don't reveal whether the address has an account.
      if (error.code == 'user-not-found') {
        setState(() => _sent = true);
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

  String? _validateEmail(String? value) {
    final text = value?.trim() ?? '';
    if (text.isEmpty) return 'Enter your email';
    if (!text.contains('@') || !text.contains('.')) {
      return 'Enter a valid email';
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    if (_sent) return _SentView(onBack: _backToSignIn);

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
                const Text(
                  'Reset Password',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 24,
                    fontWeight: FontWeight.w700,
                    color: AppColors.neutral900,
                  ),
                ),
                const SizedBox(height: 8),
                const Text(
                  "Enter the email address associated with your Sow2Track "
                  "account and we'll send you a password reset link.",
                  textAlign: TextAlign.center,
                  style: TextStyle(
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
              label: 'Email',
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
              label: 'Send Reset Link',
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
  const _SentView({required this.onBack});

  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    return AuthScaffold(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const _MailBadge(size: 80, iconSize: 36, circle: true),
          const SizedBox(height: 24),
          const Text(
            'Check Your Email',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w700,
              color: AppColors.neutral900,
            ),
          ),
          const SizedBox(height: 12),
          const Text(
            "If an account exists with this email, we've sent a password "
            'reset link.',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 14,
              height: 1.6,
              color: AppColors.neutral600,
            ),
          ),
          const SizedBox(height: 32),
          PrimaryButton(label: 'Back to Sign In', onPressed: onBack),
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
          Icons.mail_outline,
          size: iconSize,
          color: AppColors.emerald600,
        ),
      ),
    );
  }
}
