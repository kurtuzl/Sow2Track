package com.example.mobile

import android.content.ActivityNotFoundException
import android.content.Intent
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        // "Open email app" on Check your email: opens the app that fits the
        // email (Outlook for @outlook/@hotmail/@live, Gmail for @gmail) when
        // it's installed, otherwise the phone's email app. False when none.
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "sow2track/email")
            .setMethodCallHandler { call, result ->
                if (call.method != "openInbox") return@setMethodCallHandler result.notImplemented()
                val domain = call.argument<String>("email").orEmpty().substringAfter('@').lowercase()
                val app = when {
                    listOf("outlook.", "hotmail.", "live.", "msn.").any { domain.startsWith(it) } -> "com.microsoft.office.outlook"
                    domain == "gmail.com" || domain == "googlemail.com" -> "com.google.android.gm"
                    else -> null
                }
                val fitting = app?.let { packageManager.getLaunchIntentForPackage(it) }
                val intent = (fitting ?: Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_EMAIL))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                try {
                    startActivity(intent)
                    result.success(true)
                } catch (e: ActivityNotFoundException) {
                    result.success(false)
                }
            }
    }
}
