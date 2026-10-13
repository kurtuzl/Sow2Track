import 'dart:convert';
import 'dart:typed_data';

import 'package:image_picker/image_picker.dart';

/// Wraps a JPEG byte buffer as a `data:image/jpeg;base64,...` URL — the exact
/// shape the backend `photos` field stores and the existing
/// `AssessmentPhotoGrid` / `AssessmentPhotoField` render.
String jpegDataUrl(Uint8List bytes) =>
    'data:image/jpeg;base64,${base64Encode(bytes)}';

/// Rough byte size of a `photos` list once JSON-serialised — mirrors the
/// backend's `Buffer.byteLength(JSON.stringify(raw))` check
/// (`backend/src/controllers/healthAssessmentController.js`, `MAX_PHOTOS_BYTES`).
int photosPayloadBytes(List<String> photos) =>
    utf8.encode(jsonEncode(photos)).length;

/// The backend rejects a `photos` payload larger than this (Firestore's ~1 MiB
/// document cap, with headroom for the rest of the assessment).
const int maxPhotosPayloadBytes = 900000;

/// Picks one image from [source] (camera or gallery), asks the platform to
/// resize it to at most 800px on the long edge and re-encode as JPEG at ~65%
/// quality — the same limits as Web's `compressImage` — and
/// returns it as a data URL. Returns `null` if the user cancels.
Future<String?> pickAssessmentPhoto(
  ImageSource source, {
  ImagePicker? picker,
}) async {
  final file = await (picker ?? ImagePicker()).pickImage(
    source: source,
    // ~800px is clear enough for wounds or swelling and keeps each photo
    // light (they are stored with the assessment).
    maxWidth: 800,
    maxHeight: 800,
    imageQuality: 65,
    requestFullMetadata: false,
  );
  if (file == null) return null;
  final bytes = await file.readAsBytes();
  return jpegDataUrl(bytes);
}
