import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/theme.dart';
import 'package:mobile/shared/widgets/primary_button.dart';

void main() {
  testWidgets('PrimaryButton shows its label and fires onPressed',
      (tester) async {
    var taps = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: Sow2TrackTheme.light(),
        home: Scaffold(
          body: PrimaryButton(label: 'Continue', onPressed: () => taps++),
        ),
      ),
    );

    expect(find.text('Continue'), findsOneWidget);
    await tester.tap(find.byType(PrimaryButton));
    expect(taps, 1);
  });

  testWidgets('PrimaryButton hides its label while loading', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: Sow2TrackTheme.light(),
        home: const Scaffold(
          body: PrimaryButton(label: 'Continue', loading: true),
        ),
      ),
    );

    expect(find.text('Continue'), findsNothing);
    expect(find.byType(CircularProgressIndicator), findsOneWidget);
  });
}
