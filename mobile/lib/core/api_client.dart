import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import 'api_exception.dart';
import 'env.dart';

/// Supplies the current Firebase ID token, or `null` when signed out.
typedef TokenProvider = Future<String?> Function();

/// Supplies the Owner's currently-selected farm id, or `null` before farms have
/// loaded. Sent as `X-Farm-Id` so the backend scopes data to that farm; when
/// absent the backend falls back to the owner's selected/default farm.
typedef FarmIdProvider = String? Function();

/// Thin wrapper over `http` for the Sow2Track backend. Centralises ID-token
/// handling so every request stays compatible with the backend's `verifyToken`
/// middleware (`Authorization: Bearer <idToken>`).
class ApiClient {
  ApiClient({
    required this.tokenProvider,
    this.farmIdProvider,
    http.Client? httpClient,
    String? baseUrl,
  })  : _http = httpClient ?? http.Client(),
        baseUrl = (baseUrl ?? Env.apiBaseUrl).replaceAll(RegExp(r'/+$'), '');

  final TokenProvider tokenProvider;
  final FarmIdProvider? farmIdProvider;
  final http.Client _http;
  final String baseUrl;

  Future<dynamic> get(String path, {bool authenticated = true}) =>
      _send('GET', path, authenticated: authenticated);

  Future<dynamic> post(String path, {Object? body, bool authenticated = true}) =>
      _send('POST', path, body: body, authenticated: authenticated);

  Future<dynamic> patch(String path, {Object? body, bool authenticated = true}) =>
      _send('PATCH', path, body: body, authenticated: authenticated);

  Future<dynamic> delete(String path,
          {Object? body, bool authenticated = true}) =>
      _send('DELETE', path, body: body, authenticated: authenticated);

  void close() => _http.close();

  Future<dynamic> _send(
    String method,
    String path, {
    Object? body,
    required bool authenticated,
  }) async {
    final headers = <String, String>{};
    if (body != null) headers['Content-Type'] = 'application/json';

    if (authenticated) {
      final token = await tokenProvider();
      if (token == null || token.isEmpty) {
        throw ApiException('You must be signed in to do that.', statusCode: 401);
      }
      headers['Authorization'] = 'Bearer $token';

      final farmId = farmIdProvider?.call();
      if (farmId != null && farmId.isNotEmpty) {
        headers['X-Farm-Id'] = farmId;
      }
    }

    final request = http.Request(method, Uri.parse('$baseUrl$path'))
      ..headers.addAll(headers);
    if (body != null) request.body = jsonEncode(body);

    http.Response response;
    try {
      response = await http.Response.fromStream(await _http.send(request));
    } on SocketException {
      throw ApiException('Cannot reach the API at $baseUrl. '
          'Is the backend running?');
    } on http.ClientException {
      throw ApiException('Cannot reach the API at $baseUrl. '
          'Is the backend running?');
    }

    final dynamic data =
        response.body.isEmpty ? null : jsonDecode(response.body);

    if (response.statusCode < 200 || response.statusCode >= 300) {
      final message = data is Map<String, dynamic> && data['message'] is String
          ? data['message'] as String
          : 'Request failed with status ${response.statusCode}.';
      throw ApiException(
        message,
        statusCode: response.statusCode,
        reason: data is Map<String, dynamic> && data['reason'] is String ? data['reason'] as String : null,
        body: data is Map<String, dynamic> ? data : null,
      );
    }

    return data;
  }
}
