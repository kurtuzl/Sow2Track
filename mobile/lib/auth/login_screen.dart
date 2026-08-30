import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/auth_error_messages.dart';
import '../models/user_profile.dart';
import '../state/auth_controller.dart';
import '../shared/widgets/auth_common.dart';
import '../shared/widgets/auth_error_banner.dart';
import '../shared/widgets/auth_scaffold.dart';
import '../shared/widgets/app_text_field.dart';
import '../shared/widgets/password_field.dart';
import '../shared/widgets/primary_button.dart';
import '../shared/widgets/role_selector.dart';

/// Sign-in screen — Figma `auth/Login.tsx` (`screen === "login"`).
///
/// On success the auth-state stream flips to authenticated and the router
/// redirects away from `/login`, so there is nothing to navigate here.
class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _identifier = TextEditingController();
  final _password = TextEditingController();

  SignUpRole _role = SignUpRole.owner;
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _identifier.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    if (!_formKey.currentState!.validate()) return;

    final auth = context.read<AuthController>();
    auth.clearRoleError();
    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      await auth.signInWithRole(
        email: _identifier.text.trim(),
        password: _password.text,
        expectedRole: _role == SignUpRole.owner
            ? UserProfile.roleOwner
            : UserProfile.roleCaretaker,
      );
      // Firebase sign-in succeeded. AuthController now resolves the real role
      // and, on a mismatch, signs back out and sets `roleError` (shown below).
      // The router + `pendingRoleCheck` keep this screen visible until then.
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = authErrorMessage(error));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  String? _validateIdentifier(String? value) {
    final text = value?.trim() ?? '';
    if (text.isEmpty) return 'Enter your email or username';
    if (!text.contains('@')) {
      return 'Please sign in with the email address on your account';
    }
    if (!text.contains('.')) return 'Enter a valid email';
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthController>();
    // Busy while our own sign-in call runs OR while AuthController is still
    // resolving/validating the account role.
    final busy = _loading || auth.pendingRoleCheck;
    final bannerMessage = _error ?? auth.roleError;

    return AuthScaffold(
      child: Form(
        key: _formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const AuthHeader(
              title: 'Welcome Back',
              subtitle: 'Sign in to Sow2Track',
            ),
            const SizedBox(height: 32),
            if (bannerMessage != null) ...[
              AuthErrorBanner(message: bannerMessage),
              const SizedBox(height: 16),
            ],
            RoleSelector(
              value: _role,
              enabled: !busy,
              onChanged: (role) {
                // The mismatch banner tells the user to pick the other role —
                // clear it (and any local error) as soon as they act on it.
                context.read<AuthController>().clearRoleError();
                setState(() {
                  _role = role;
                  _error = null;
                });
              },
            ),
            const SizedBox(height: 16),
            AppTextField(
              label: 'Email or Username',
              controller: _identifier,
              hintText: 'you@farm.com or username',
              keyboardType: TextInputType.emailAddress,
              textInputAction: TextInputAction.next,
              autofillHints: const [AutofillHints.username],
              enabled: !busy,
              validator: _validateIdentifier,
            ),
            const SizedBox(height: 16),
            PasswordField(
              controller: _password,
              enabled: !busy,
              textInputAction: TextInputAction.done,
              autofillHints: const [AutofillHints.password],
              onFieldSubmitted: (_) => _submit(),
              validator: (value) =>
                  (value == null || value.isEmpty) ? 'Enter your password' : null,
              labelTrailing: _ForgotPasswordLink(
                onTap: busy
                    ? null
                    : () {
                        context.read<AuthController>().clearRoleError();
                        setState(() => _error = null);
                        context.push('/forgot-password');
                      },
              ),
            ),
            const SizedBox(height: 16),
            const DemoModeHint(
              text: 'Just select your role and click Sign In '
                  '(no credentials needed)',
            ),
            const SizedBox(height: 16),
            PrimaryButton(
              label: 'Sign In',
              loading: busy,
              onPressed: _submit,
            ),
            const SizedBox(height: 24),
            AuthFooterLink(
              prompt: "Don't have an account? ",
              action: 'Sign Up',
              onTap: busy ? null : () => context.push('/signup'),
            ),
          ],
        ),
      ),
    );
  }
}

class _ForgotPasswordLink extends StatelessWidget {
  const _ForgotPasswordLink({required this.onTap});

  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: const Text(
        'Forgot Password?',
        style: TextStyle(
          fontSize: 14,
          fontWeight: FontWeight.w500,
          color: AppColors.emerald600,
        ),
      ),
    );
  }
}
