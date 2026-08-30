import 'api_exception.dart';

/// Short, user-facing text for an error thrown by the API layer.
/// (`authErrorMessage` covers the Firebase-auth-specific cases.)
String describeError(Object error) => error is ApiException
    ? error.message
    : 'Something went wrong. Please try again.';
