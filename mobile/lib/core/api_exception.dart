/// Raised by [ApiClient] for transport failures and non-2xx responses. The
/// [message] is the backend's `message` field when present.
class ApiException implements Exception {
  ApiException(this.message, {this.statusCode});

  final String message;
  final int? statusCode;

  bool get isUnauthorized => statusCode == 401;

  @override
  String toString() => 'ApiException(${statusCode ?? '-'}): $message';
}
