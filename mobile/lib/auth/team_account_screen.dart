import 'package:flutter/material.dart';

import '../i18n/t.dart';
import '../shared/widgets/app_logo.dart';
import '../shared/widgets/primary_button.dart';
import '../shared/widgets/session_transitions.dart';

/// The Sow2Track team (Admin) account has no farm app — its account help
/// desk is on the Web (/admin).
class TeamAccountScreen extends StatelessWidget {
  const TeamAccountScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const AppLogo(size: 72),
                const SizedBox(height: 20),
                Text(
                  context.t('teamAccountTitle'),
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  context.t('teamAccountBody'),
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 14, color: Colors.black54),
                ),
                const SizedBox(height: 24),
                PrimaryButton(
                  label: context.t('logOut'),
                  onPressed: () => logOutWithGoodbye(context),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
