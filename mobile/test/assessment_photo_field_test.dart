import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/sow_condition/photo_capture.dart';
import 'package:mobile/sow_condition/widgets/assessment_common.dart';
import 'package:mobile/sow_condition/widgets/assessment_photo_field.dart';
import 'package:mobile/state/auth_controller.dart';
import 'package:provider/provider.dart';

import 'test_helpers/fake_auth.dart';
import 'test_helpers/lucide_finder.dart';
import 'package:mobile/shared/widgets/lucide_icons.dart';

// A 1x1 transparent PNG — valid base64 image bytes for decode tests / thumbs.
final Uint8List _pngBytes = base64Decode(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
);

Future<void> _pump(
  WidgetTester tester, {
  required List<String> photos,
  bool loading = false,
  VoidCallback? onAdd,
  ValueChanged<int>? onRemove,
}) {
  return tester.pumpWidget(
    ChangeNotifierProvider<AuthController>.value(
      value: fakeAuthController(),
      child: MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: AssessmentPhotoField(
              photos: photos,
              loading: loading,
              onTakePhoto: onAdd ?? () {},
              onChoosePhoto: onAdd ?? () {},
              onRemove: onRemove ?? (_) {},
            ),
          ),
        ),
      ),
    ),
  );
}

void main() {
  setUpAll(setUpFirebaseAuthTestMocks);

  group('jpegDataUrl / photosPayloadBytes', () {
    test('wraps bytes as a jpeg data URL that decodeAssessmentPhoto reads back',
        () {
      final url = jpegDataUrl(_pngBytes);
      expect(url.startsWith('data:image/jpeg;base64,'), isTrue);
      expect(decodeAssessmentPhoto(url), _pngBytes);
    });

    test('decodeAssessmentPhoto rejects non-image / malformed URLs', () {
      expect(decodeAssessmentPhoto('not a url'), isNull);
      expect(decodeAssessmentPhoto('data:text/plain;base64,AAAA'), isNull);
      expect(decodeAssessmentPhoto('data:image/png;base64,@@@bad'), isNull);
    });

    test('photosPayloadBytes grows with the list and matches the JSON size', () {
      expect(photosPayloadBytes(const []), jsonEncode(const []).length);
      final one = photosPayloadBytes(['data:image/jpeg;base64,AAAA']);
      final two = photosPayloadBytes([
        'data:image/jpeg;base64,AAAA',
        'data:image/jpeg;base64,BBBB',
      ]);
      expect(two, greaterThan(one));
    });
  });

  group('AssessmentPhotoField', () {
    testWidgets('empty: shows "0/5 photos" and the "Add Photo" button',
        (tester) async {
      await _pump(tester, photos: const []);
      expect(find.text('0/5 photos'), findsOneWidget);
      expect(find.text('Add Photo'), findsOneWidget);
      expect(find.text('Add Another Photo'), findsNothing);
      expect(find.text('Maximum of 5 photos reached'), findsNothing);
    });

    testWidgets('with photos: shows count, thumbnails and "Add Another Photo"',
        (tester) async {
      final photo = jpegDataUrl(_pngBytes);
      await _pump(tester, photos: [photo, photo]);
      expect(find.text('2/5 photos'), findsOneWidget);
      expect(find.text('Add Another Photo'), findsOneWidget);
      expect(find.byType(AssessmentPhoto), findsNWidgets(2));
      // one remove (X) button per thumbnail
      expect(findLucide(Lucide.x), findsNWidgets(2));
    });

    testWidgets('remove button reports the tapped index', (tester) async {
      final photo = jpegDataUrl(_pngBytes);
      final removed = <int>[];
      await _pump(
        tester,
        photos: [photo, photo, photo],
        onRemove: removed.add,
      );
      await tester.tap(findLucide(Lucide.x).at(1));
      expect(removed, [1]);
    });

    testWidgets('at 5 photos: no add button, shows the "Maximum" note',
        (tester) async {
      final photo = jpegDataUrl(_pngBytes);
      await _pump(tester, photos: List.filled(5, photo));
      expect(find.text('5/5 photos'), findsOneWidget);
      expect(find.text('Add Photo'), findsNothing);
      expect(find.text('Add Another Photo'), findsNothing);
      expect(find.text('Maximum of 5 photos reached'), findsOneWidget);
    });

    testWidgets('loading: shows "Processing…" and swallows taps', (tester) async {
      var adds = 0;
      await _pump(
        tester,
        photos: const [],
        loading: true,
        onAdd: () => adds++,
      );
      expect(find.text('Processing…'), findsOneWidget);
      expect(find.text('Add Photo'), findsNothing);
      await tester.tap(find.text('Processing…'), warnIfMissed: false);
      await tester.pump();
      expect(adds, 0);
    });
  });
}
