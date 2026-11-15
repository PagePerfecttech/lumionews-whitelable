import 'package:flutter_test/flutter_test.dart';
import 'package:lumio_news_mobile/main.dart';

void main() {
  testWidgets('App loads smoke test', (WidgetTester tester) async {
    // Build our app and trigger a frame.
    await tester.pumpWidget(const SakshiNewsApp());

    // Verify title or key widget presence
    expect(find.byType(SakshiNewsApp), findsOneWidget);
  });
}
