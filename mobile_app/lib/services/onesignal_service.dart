import 'package:flutter/foundation.dart';
import 'package:onesignal_flutter/onesignal_flutter.dart';

class OneSignalService {
  static final OneSignalService _instance = OneSignalService._internal();
  factory OneSignalService() => _instance;
  OneSignalService._internal();

  // Replace with your OneSignal App ID from OneSignal Dashboard
  static const String defaultAppId = '00000000-0000-0000-0000-000000000000';

  Future<void> init({String? appId}) async {
    final activeAppId = appId ?? defaultAppId;

    try {
      OneSignal.Debug.setLogLevel(OSLogLevel.none);
      OneSignal.initialize(activeAppId);

      // Prompt user for push notifications permission
      OneSignal.Notifications.requestPermission(true);

      // Listen for notification clicks
      OneSignal.Notifications.addClickListener((event) {
        debugPrint('OneSignal notification clicked: ${event.notification.title}');
      });
    } catch (e) {
      debugPrint('OneSignal initialization skipped or failed: $e');
    }
  }
}
