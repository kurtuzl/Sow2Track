/// Raised by [ApiClient] for transport failures and non-2xx responses. The
/// [message] is the backend's `message` field when present.
class ApiException implements Exception {
  ApiException(this.message, {this.statusCode, this.reason, this.body});

  final String message;
  final int? statusCode;

  /// The backend's machine-readable `reason`, when it sends one.
  final String? reason;

  /// The whole response body (details next to [reason]).
  final Map<String, dynamic>? body;

  bool get isUnauthorized => statusCode == 401;

  @override
  String toString() => 'ApiException(${statusCode ?? '-'}): $message';
}
