import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../core/app_colors.dart';
import '../core/auth_error_messages.dart';
import '../i18n/t.dart';
import '../models/user_profile.dart';
import '../state/auth_controller.dart';
import '../shared/widgets/auth_error_banner.dart';
import '../shared/widgets/auth_scaffold.dart';
import '../shared/widgets/farm_icon.dart';
import '../shared/widgets/app_text_field.dart';
import '../shared/widgets/password_field.dart';
import '../shared/widgets/primary_button.dart';
import '../shared/widgets/lucide_icons.dart';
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
  bool _showPhone = false;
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

  void _goToLogin() => context.canPop() ? context.pop() : context.go('/login');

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
      setState(
        () => _error = authErrorMessage(
          error,
          context.read<AuthController>().language,
        ),
      );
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

  /// 1 weak · 2 good · 3 strong — same rule as Web's `passwordStrength`.
  static int strengthOf(String password) {
    final score = [
      password.length >= 8,
      password.length >= 10,
      RegExp('[a-z]').hasMatch(password) && RegExp('[A-Z]').hasMatch(password),
      RegExp(r'\d').hasMatch(password),
      RegExp('[^A-Za-z0-9]').hasMatch(password),
    ].where((ok) => ok).length;
    return score <= 1 ? 1 : (score <= 3 ? 2 : 3);
  }

  @override
  Widget build(BuildContext context) {
    final isOwner = _role == SignUpRole.owner;

    return AuthScaffold(
      title: context.t('authCreateTitle'),
      subtitle: context.t(
        isOwner ? 'authCreateOwnerSub' : 'authCreateCaretakerSub',
      ),
      compact: true,
      backLabel: context.t('authSignIn'),
      onBack: _loading ? null : _goToLogin,
      aboutRole: _role,
      child: Form(
        key: _formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (_error != null) ...[
              AuthErrorBanner(message: _error!),
              const SizedBox(height: 12),
            ],
            RoleSelector(
              value: _role,
              enabled: !_loading,
              onChanged: (role) => setState(() => _role = role),
            ),
            const SizedBox(height: 12),
            AppTextField(
              label: context.t('fullNameFieldLabel'),
              controller: _name,
              hintText: 'Juan Dela Cruz',
              textInputAction: TextInputAction.next,
              autofillHints: const [AutofillHints.name],
              prefixIcon: Lucide.user,
              enabled: !_loading,
              validator: (value) => (value == null || value.trim().isEmpty)
                  ? context.tRead('enterYourName')
                  : null,
            ),
            _Reveal(
              open: isOwner,
              child: Padding(
                padding: const EdgeInsets.only(top: 12),
                child: AppTextField(
                  label: context.t('farmNameFieldLabel'),
                  controller: _farmName,
                  hintText: 'e.g. Dela Cruz Piggery',
                  textInputAction: TextInputAction.next,
                  prefixIcon: farmGlyph,
                  enabled: !_loading,
                ),
              ),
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
              enabled: !_loading,
              validator: _validateEmail,
            ),
            _Reveal(
              open: !isOwner,
              child: Padding(
                padding: const EdgeInsets.only(top: 5),
                child: Text(
                  context.t('authCaretakerEmailHint'),
                  key: const Key('signupCaretakerEmailHint'),
                  style: const TextStyle(
                    fontSize: 11,
                    color: AppColors.emerald700,
                  ),
                ),
              ),
            ),
            const SizedBox(height: 12),
            PasswordField(
              controller: _password,
              enabled: !_loading,
              textInputAction: TextInputAction.done,
              autofillHints: const [AutofillHints.newPassword],
              prefixIcon: Lucide.lock,
              hintText: context.t('authPasswordPlaceholder'),
              onFieldSubmitted: (_) => _submit(),
              validator: (value) => (value == null || value.length < 8)
                  ? context.tRead('atLeastEightCharacters')
                  : null,
            ),
            ValueListenableBuilder<TextEditingValue>(
              valueListenable: _password,
              builder: (context, value, _) => value.text.isEmpty
                  ? const SizedBox.shrink()
                  : _StrengthMeter(level: strengthOf(value.text)),
            ),
            _Reveal(
              open: isOwner,
              child: Padding(
                padding: const EdgeInsets.only(top: 12),
                child: _Reveal(
                  open: _showPhone,
                  closed: Align(
                    alignment: Alignment.centerLeft,
                    child: InkWell(
                      key: const Key('signupAddPhone'),
                      onTap: _loading
                          ? null
                          : () => setState(() => _showPhone = true),
                      borderRadius: BorderRadius.circular(6),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(vertical: 4),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const LucideIcon(
                              Lucide.phone,
                              size: 14,
                              color: AppColors.emerald700,
                            ),
                            const SizedBox(width: 6),
                            Flexible(
                              child: Text(
                                context.t('authAddPhone'),
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                  color: AppColors.emerald700,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      AppTextField(
                        key: const Key('signupPhone'),
                        label: context.t('authPhoneLabel'),
                        labelTrailing: Text(
                          context.t('optional').toLowerCase(),
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.neutral500,
                          ),
                        ),
                        controller: _phone,
                        hintText: '09XX XXX XXXX',
                        keyboardType: TextInputType.phone,
                        textInputAction: TextInputAction.done,
                        autofillHints: const [AutofillHints.telephoneNumber],
                        prefixIcon: Lucide.phone,
                        enabled: !_loading,
                        validator: (value) {
                          final text = value?.trim() ?? '';
                          return text.isEmpty || isPhoneNumber(text)
                              ? null
                              : context.tRead('phoneInvalid');
                        },
                      ),
                    ],
                  ),
                ),
              ),
            ),
            const SizedBox(height: 16),
            PrimaryButton(
              label: context.t('authCreateAccount'),
              loading: _loading,
              onPressed: _submit,
            ),
            const SizedBox(height: 16),
            // The rules link sits on its own line, so English and Tagalog are the same height.
            Text(
              context.t('authAgreeBefore').trim(),
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 12.5,
                color: AppColors.neutral500,
              ),
            ),
            const Center(child: AccountRulesLink()),
          ],
        ),
      ),
    );
  }
}

/// Three bars + "Weak / Good / Strong" under the new password.
class _StrengthMeter extends StatelessWidget {
  const _StrengthMeter({required this.level});

  final int level;

  @override
  Widget build(BuildContext context) {
    final color = switch (level) {
      1 => AppColors.red500,
      2 => AppColors.amber500,
      _ => AppColors.emerald600,
    };
    final text = switch (level) {
      1 => AppColors.red600,
      2 => AppColors.amber700,
      _ => AppColors.emerald700,
    };
    return Padding(
      key: const Key('signupPasswordStrength'),
      padding: const EdgeInsets.only(top: 6),
      child: Row(
        children: [
          for (var i = 1; i <= 3; i++) ...[
            if (i > 1) const SizedBox(width: 4),
            Expanded(
              child: Container(
                height: 3,
                decoration: BoxDecoration(
                  color: i <= level ? color : AppColors.neutral200,
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
            ),
          ],
          const SizedBox(width: 8),
          Text(
            context.t(switch (level) {
              1 => 'pwWeak',
              2 => 'pwGood',
              _ => 'pwStrong',
            }),
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: text,
            ),
          ),
        ],
      ),
    );
  }
}

/// Opens or closes [child] in place: the space slides and the content fades.
/// When closed it shows [closed] (or nothing).
class _Reveal extends StatelessWidget {
  const _Reveal({required this.open, required this.child, this.closed});

  final bool open;
  final Widget child;
  final Widget? closed;

  @override
  Widget build(BuildContext context) => AnimatedSize(
    duration: const Duration(milliseconds: 320),
    curve: const Cubic(0.2, 0.8, 0.2, 1),
    alignment: Alignment.topCenter,
    child: AnimatedSwitcher(
      duration: const Duration(milliseconds: 220),
      layoutBuilder: (current, previous) => Stack(
        alignment: Alignment.topCenter,
        children: [...previous, ?current],
      ),
      child: open
          ? KeyedSubtree(key: const ValueKey('open'), child: child)
          : KeyedSubtree(
              key: const ValueKey('closed'),
              child: closed ?? const SizedBox(width: double.infinity),
            ),
    ),
  );
}
