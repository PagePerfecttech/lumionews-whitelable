import 'package:flutter/foundation.dart';
import 'package:flutter_tts/flutter_tts.dart';

class TtsService {
  static final TtsService _instance = TtsService._internal();
  factory TtsService() => _instance;
  TtsService._internal();

  final FlutterTts _flutterTts = FlutterTts();
  final ValueNotifier<String?> currentPlayingId = ValueNotifier<String?>(null);
  final ValueNotifier<bool> isPlaying = ValueNotifier<bool>(false);

  bool _initialized = false;

  Future<void> init() async {
    if (_initialized) return;

    try {
      // Configure Telugu if available on the Android system
      final languages = await _flutterTts.getLanguages;
      if (languages is List && languages.any((lang) => lang.toString().toLowerCase().startsWith('te'))) {
        await _flutterTts.setLanguage('te-IN');
      } else {
        // Fallback to Indian English or device default
        await _flutterTts.setLanguage('en-IN');
      }

      await _flutterTts.setSpeechRate(0.48); // Natural reading speed
      await _flutterTts.setVolume(1.0);
      await _flutterTts.setPitch(1.0);

      _flutterTts.setStartHandler(() {
        isPlaying.value = true;
      });

      _flutterTts.setCompletionHandler(() {
        isPlaying.value = false;
        currentPlayingId.value = null;
      });

      _flutterTts.setCancelHandler(() {
        isPlaying.value = false;
        currentPlayingId.value = null;
      });

      _flutterTts.setErrorHandler((msg) {
        debugPrint('TTS Error: $msg');
        isPlaying.value = false;
        currentPlayingId.value = null;
      });

      _initialized = true;
    } catch (e) {
      debugPrint('TTS Initialization failed: $e');
    }
  }

  Future<void> speakArticle({
    required String articleId,
    required String title,
    required String summary,
  }) async {
    await init();

    if (currentPlayingId.value == articleId && isPlaying.value) {
      // Toggle off if already playing this article
      await stop();
      return;
    }

    await stop();
    currentPlayingId.value = articleId;
    isPlaying.value = true;

    // Combine headline and summary with a short pause
    final textToSpeak = '$title . $summary';
    try {
      await _flutterTts.speak(textToSpeak);
    } catch (e) {
      debugPrint('Error speaking article: $e');
      isPlaying.value = false;
      currentPlayingId.value = null;
    }
  }

  Future<void> stop() async {
    try {
      await _flutterTts.stop();
    } catch (e) {
      debugPrint('Error stopping TTS: $e');
    }
    isPlaying.value = false;
    currentPlayingId.value = null;
  }
}
