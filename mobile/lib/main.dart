import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';

import 'app.dart';
import 'core/theme.dart';
import 'firebase_options.dart';
import 'services/push_service.dart';
import 'shared/widgets/lucide_icons.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  try {
    await Firebase.initializeApp(
      options: DefaultFirebaseOptions.currentPlatform,
    );
  } catch (error, stackTrace) {
    // Almost always: `flutterfire configure` has not been run yet.
    debugPrint('Firebase initialisation failed: $error');
    debugPrintStack(stackTrace: stackTrace);
    runApp(FirebaseSetupErrorApp(message: '$error'));
    return;
  }

  // A reminder pop-up arriving while the app is closed.
  FirebaseMessaging.onBackgroundMessage(pushBackgroundHandler);

  runApp(const Sow2TrackApp());
}

/// Fallback UI shown when Firebase cannot initialise, so the app never launches
/// into a cryptic native crash during setup.
class FirebaseSetupErrorApp extends StatelessWidget {
  const FirebaseSetupErrorApp({super.key, required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      theme: Sow2TrackTheme.light(),
      home: Scaffold(
        body: Padding(
          padding: const EdgeInsets.all(24),
          child: Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const LucideIcon(Lucide.settings, size: 48),
                const SizedBox(height: 16),
                Text(
                  'Firebase is not configured',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 8),
                Text(
                  message,
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
