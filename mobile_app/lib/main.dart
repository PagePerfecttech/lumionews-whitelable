import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'theme/app_theme.dart';
import 'screens/main_navigation_screen.dart';
import 'services/bookmarks_service.dart';
import 'services/location_service.dart';
import 'services/onesignal_service.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Set status bar styling
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.dark,
    ),
  );

  // Initialize offline bookmarks
  await BookmarksService().init();

  // Initialize auto-location detection
  await LocationService().init();

  // Initialize OneSignal push notifications
  await OneSignalService().init();

  runApp(const AcpsNewsApp());
}

class AcpsNewsApp extends StatelessWidget {
  const AcpsNewsApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'ACPS News',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      home: const MainNavigationScreen(),
    );
  }
}
