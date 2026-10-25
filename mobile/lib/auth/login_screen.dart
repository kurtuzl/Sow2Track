import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/auth_error_messages.dart';
import '../i18n/t.dart';
import '../models/user_profile.dart';
import '../state/auth_controller.dart';
import '../shared/widgets/auth_common.dart';
import '../shared/widgets/auth_error_banner.dart';
import '../shared/widgets/auth_scaffold.dart';
import '../shared/widgets/app_text_field.dart';
import '../shared/widgets/password_field.dart';
import '../shared/widgets/primary_button.dart';
import '../shared/widgets/lucide_icons.dart';
import '../shared/widgets/role_selector.dart';
import '../shared/widgets/shake.dart';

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
  final _email = TextEditingController();
  final _password = TextEditingController();

  SignUpRole _role = SignUpRole.owner;
  bool _loading = false;

  /// Why sign-in failed (e.g. wrong password): shown in red under the password.
  String? _error;
  int _shakes = 0;

  @override
  void initState() {
    super.initState();
    // Typing again clears the red.
    _password.addListener(() {
      if (_error != null) setState(() => _error = null);
    });
  }

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    if (!_formKey.currentState!.validate()) {
      setState(() => _shakes++);
      return;
    }

    final auth = context.read<AuthController>();
    auth.clearRoleError();
    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      await auth.signInWithRole(
        email: _email.text.trim(),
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
      setState(() {
        _error = authErrorMessage(
          error,
          context.read<AuthController>().language,
        );
        _shakes++;
      });
    } finally {
      if (mounted) setState(() => _loading = false);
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
    final auth = context.watch<AuthController>();
    // Busy while our own sign-in call runs OR while AuthController is still
    // resolving/validating the account role.
    final busy = _loading || auth.pendingRoleCheck;
    // A wrong-role account (e.g. a caretaker signing in as Owner) still gets the banner.
    final bannerMessage = auth.roleError;

    return AuthScaffold(
      title: context.t('authWelcomeBack'),
      subtitle: context.t('authSignInSubtitle'),
      aboutRole: _role,
      child: Form(
        key: _formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (bannerMessage != null) ...[
              AuthErrorBanner(message: bannerMessage),
              const SizedBox(height: 16),
            ],
            RoleSelector(
              labelKey: 'authSignInAs',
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
            const SizedBox(height: 12),
            AppTextField(
              label: context.t('emailLabel'),
              controller: _email,
              hintText: 'you@farm.com',
              keyboardType: TextInputType.emailAddress,
              textInputAction: TextInputAction.next,
              autofillHints: const [AutofillHints.email],
              prefixIcon: Lucide.mail,
              looksRight: (text) => text.contains('@') && text.contains('.'),
              enabled: !busy,
              validator: _validateEmail,
            ),
            if (_role == SignUpRole.caretaker) ...[
              const SizedBox(height: 5),
              Text(
                context.t('authCaretakerLoginHint'),
                key: const Key('loginCaretakerEmailHint'),
                style: const TextStyle(
                  fontSize: 11,
                  color: AppColors.emerald700,
                ),
              ),
            ],
            const SizedBox(height: 12),
            Shake(
              trigger: _shakes,
              child: PasswordField(
                errorText: _error,
                controller: _password,
                enabled: !busy,
                textInputAction: TextInputAction.done,
                autofillHints: const [AutofillHints.password],
                prefixIcon: Lucide.lock,
                onFieldSubmitted: (_) => _submit(),
                validator: (value) => (value == null || value.isEmpty)
                    ? context.tRead('enterYourPassword')
                    : null,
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
            ),
            const SizedBox(height: 16),
            PrimaryButton(
              label: context.t('authSignIn'),
              loading: busy,
              onPressed: _submit,
            ),
            const SizedBox(height: 16),
            AuthInlineLink(
              prompt: context.t('authNewHere'),
              action: context.t('authCreateAnAccount'),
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
      child: Text(
        context.t('authForgotPassword'),
        style: const TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w600,
          color: AppColors.emerald700,
        ),
      ),
    );
  }
}
