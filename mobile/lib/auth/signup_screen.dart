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
import '../shared/widgets/role_selector.dart';
import 'login_help.dart';

/// Create-account screen — Figma `auth/SignUp.tsx`.
///
/// Real sign-up: `POST /api/auth/register` -> Firebase sign in ->
/// `POST /api/users/profile` (role from the toggle). Full Name is persisted as
/// the Firebase `displayName`. For an Owner, Farm Name is forwarded through
/// to `POST /api/users/profile` and becomes the canonical name of their very
/// first farm (see `ensureOwnerFarm` in the backend's `farmContext.js`) —
/// empty/whitespace-only falls back to "Main Farm", same as Web (which never
/// collects a farm name at signup). No Username field — it never existed on
/// the backend (no column, no endpoint field) and was never surfaced to
/// either Owner or Caretaker anywhere in the app, so collecting it here was
/// pure UI with no effect; removed rather than wired up, since nothing in
/// the product actually needs an account username.
class SignUpScreen extends StatefulWidget {
  const SignUpScreen({super.key});

  @override
  State<SignUpScreen> createState() => _SignUpScreenState();
}

class _SignUpScreenState extends State<SignUpScreen> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _farmName = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _phone = TextEditingController();

  SignUpRole _role = SignUpRole.owner;
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _farmName.dispose();
    _email.dispose();
    _password.dispose();
    _phone.dispose();
    super.dispose();
  }

  void _goToLogin() => context.go('/login');

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    if (!_formKey.currentState!.validate()) return;

    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      await context.read<AuthController>().register(
            email: _email.text.trim(),
            password: _password.text,
            displayName: _name.text.trim(),
            role: _role == SignUpRole.owner
                ? UserProfile.roleOwner
                : UserProfile.roleCaretaker,
            farmName: _role == SignUpRole.owner ? _farmName.text.trim() : null,
            phone: _role == SignUpRole.owner ? _phone.text.trim() : null,
          );
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = authErrorMessage(error));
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
    final isOwner = _role == SignUpRole.owner;

    return AuthScaffold(
      verticalPadding: 20,
      topBar: AuthBackBar(onTap: _loading ? null : _goToLogin),
      child: Form(
        key: _formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            AuthHeader(
              title: context.t('authCreateAccount'),
              subtitle: context.t('startTrackingSubtitle'),
            ),
            const SizedBox(height: 22),
            if (_error != null) ...[
              AuthErrorBanner(message: _error!),
              const SizedBox(height: 14),
            ],
            RoleSelector(
              value: _role,
              enabled: !_loading,
              onChanged: (role) => setState(() => _role = role),
            ),
            const SizedBox(height: 14),
            AppTextField(
              label: context.t('fullNameFieldLabel'),
              controller: _name,
              hintText: 'John Doe',
              textInputAction: TextInputAction.next,
              autofillHints: const [AutofillHints.name],
              enabled: !_loading,
              validator: (value) => (value == null || value.trim().isEmpty)
                  ? context.tRead('enterYourName')
                  : null,
            ),
            if (isOwner) ...[
              const SizedBox(height: 14),
              AppTextField(
                label: context.t('farmNameFieldLabel'),
                controller: _farmName,
                hintText: 'Green Valley Farm',
                textInputAction: TextInputAction.next,
                enabled: !_loading,
              ),
            ],
            const SizedBox(height: 14),
            AppTextField(
              label: context.t('emailLabel'),
              controller: _email,
              hintText: 'you@farm.com',
              keyboardType: TextInputType.emailAddress,
              textInputAction: TextInputAction.next,
              autofillHints: const [AutofillHints.email],
              enabled: !_loading,
              validator: _validateEmail,
            ),
            if (isOwner) ...[
              const SizedBox(height: 14),
              AppTextField(
                key: const Key('signupPhone'),
                label: context.t('phoneOptionalLabel'),
                controller: _phone,
                hintText: '0917 123 4567',
                keyboardType: TextInputType.phone,
                textInputAction: TextInputAction.next,
                autofillHints: const [AutofillHints.telephoneNumber],
                enabled: !_loading,
                validator: (value) {
                  final text = value?.trim() ?? '';
                  return text.isEmpty || isPhoneNumber(text) ? null : context.tRead('phoneInvalid');
                },
              ),
              const SizedBox(height: 6),
              Text(
                context.t('signupPhoneHint'),
                style: const TextStyle(fontSize: 12, height: 1.4, color: AppColors.neutral500),
              ),
            ],
            const SizedBox(height: 14),
            PasswordField(
              controller: _password,
              enabled: !_loading,
              textInputAction: TextInputAction.done,
              autofillHints: const [AutofillHints.newPassword],
              onFieldSubmitted: (_) => _submit(),
              validator: (value) => (value == null || value.length < 6)
                  ? context.tRead('atLeastSixCharacters')
                  : null,
            ),
            const SizedBox(height: 14),
            Text(
              context.t('signupSafetyLine'),
              style: const TextStyle(fontSize: 12, height: 1.4, color: AppColors.neutral500),
            ),
            const AccountRulesLink(),
            const SizedBox(height: 10),
            PrimaryButton(
              label: context.t('authCreateAccount'),
              loading: _loading,
              onPressed: _submit,
            ),
            const SizedBox(height: 20),
            AuthFooterLink(
              prompt: context.t('authAlreadyHaveAccount'),
              action: context.t('authSignIn'),
              onTap: _loading ? null : _goToLogin,
            ),
          ],
        ),
      ),
    );
  }
}
