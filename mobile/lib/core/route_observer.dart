import 'package:flutter/material.dart';

/// App-wide [RouteObserver], registered on the Caretaker shell's
/// `MaterialApp.navigatorObservers` (`app.dart`) — lets a screen that stays
/// mounted beneath a pushed route (e.g. Sows beneath Sow Detail) detect via
/// [RouteAware.didPopNext] when the user has navigated back to it, so it can
/// refresh its data instead of showing whatever was loaded before leaving.
final RouteObserver<ModalRoute<void>> caretakerRouteObserver = RouteObserver<ModalRoute<void>>();
