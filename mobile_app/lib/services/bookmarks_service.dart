import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/article.dart';

class BookmarksService {
  static const String _key = 'saved_bookmarks_v1';
  static final BookmarksService _instance = BookmarksService._internal();
  factory BookmarksService() => _instance;
  BookmarksService._internal();

  final ValueNotifier<List<Article>> bookmarksNotifier = ValueNotifier<List<Article>>([]);
  bool _isInitialized = false;

  Future<void> init() async {
    if (_isInitialized) return;
    final prefs = await SharedPreferences.getInstance();
    final listJson = prefs.getStringList(_key) ?? [];
    final articles = <Article>[];
    for (final item in listJson) {
      try {
        final decoded = jsonDecode(item);
        articles.add(Article.fromJson(decoded));
      } catch (e) {
        debugPrint('Error decoding bookmark: $e');
      }
    }
    bookmarksNotifier.value = articles;
    _isInitialized = true;
  }

  bool isBookmarked(String articleId) {
    return bookmarksNotifier.value.any((a) => a.id == articleId);
  }

  Future<bool> toggleBookmark(Article article) async {
    await init();
    final prefs = await SharedPreferences.getInstance();
    final currentList = List<Article>.from(bookmarksNotifier.value);
    final index = currentList.indexWhere((a) => a.id == article.id);

    bool newlyBookmarked;
    if (index >= 0) {
      currentList.removeAt(index);
      newlyBookmarked = false;
    } else {
      currentList.insert(0, article);
      newlyBookmarked = true;
    }

    bookmarksNotifier.value = currentList;
    final rawList = currentList.map((a) => jsonEncode(a.toJson())).toList();
    await prefs.setStringList(_key, rawList);
    return newlyBookmarked;
  }

  List<Article> getBookmarkedArticles() {
    return bookmarksNotifier.value;
  }
}
