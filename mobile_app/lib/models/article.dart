class Article {
  final String id;
  final String title;
  final String summary;
  final String? body;
  final String? imageUrl;
  final String categoryName;
  final String? categorySlug;
  final DateTime publishedAt;
  final String? sourceUrl;
  final bool isBreaking;
  final int viewCount;

  Article({
    required this.id,
    required this.title,
    required this.summary,
    this.body,
    this.imageUrl,
    required this.categoryName,
    this.categorySlug,
    required this.publishedAt,
    this.sourceUrl,
    this.isBreaking = false,
    this.viewCount = 0,
  });

  factory Article.fromJson(Map<String, dynamic> json) {
    final rawBody = json['body'] ?? json['content'] ?? '';
    final cleanBody = rawBody
        .toString()
        .replaceAll(RegExp(r'<[^>]*>'), ' ')
        .replaceAll('&nbsp;', ' ')
        .replaceAll('&amp;', '&')
        .replaceAll('&quot;', '"')
        .replaceAll(RegExp(r'\s+'), ' ')
        .trim();

    final rawSummary = json['summary'] ?? '';
    final cleanSummary = rawSummary
        .toString()
        .replaceAll(RegExp(r'<[^>]*>'), ' ')
        .replaceAll('&nbsp;', ' ')
        .replaceAll('&amp;', '&')
        .replaceAll('&quot;', '"')
        .replaceAll(RegExp(r'\s+'), ' ')
        .trim();

    return Article(
      id: json['id']?.toString() ?? '',
      title: (json['title'] ?? '').toString().trim(),
      summary: cleanSummary.isNotEmpty
          ? cleanSummary
          : (cleanBody.length > 200 ? '${cleanBody.substring(0, 200)}...' : cleanBody),
      body: cleanBody.isNotEmpty ? cleanBody : cleanSummary,
      imageUrl: json['featuredImage'] ?? json['imageUrl'],
      categoryName: json['category']?['name'] ?? json['categoryName'] ?? 'తాజా వార్తలు',
      categorySlug: json['category']?['slug'] ?? json['categorySlug'] ?? 'all',
      publishedAt: json['publishedAt'] != null
          ? DateTime.tryParse(json['publishedAt']) ?? DateTime.now()
          : DateTime.now(),
      sourceUrl: json['slug'] != null
          ? 'https://acps.smsinfotek.in/telugu-news/${json['slug']}'
          : (json['sourceUrl'] ?? 'https://acps.smsinfotek.in'),
      isBreaking: json['isBreaking'] ?? json['breaking'] ?? json['featured'] ?? false,
      viewCount: json['viewCount'] ?? 0,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'title': title,
      'summary': summary,
      'body': body,
      'imageUrl': imageUrl,
      'categoryName': categoryName,
      'categorySlug': categorySlug,
      'publishedAt': publishedAt.toIso8601String(),
      'sourceUrl': sourceUrl,
      'isBreaking': isBreaking,
      'viewCount': viewCount,
    };
  }
}

class NewsCategory {
  final String id;
  final String name;
  final String slug;
  final String icon;

  NewsCategory({
    required this.id,
    required this.name,
    required this.slug,
    required this.icon,
  });

  factory NewsCategory.fromJson(Map<String, dynamic> json) {
    return NewsCategory(
      id: json['id']?.toString() ?? '',
      name: json['name'] ?? '',
      slug: json['slug'] ?? '',
      icon: _resolveIcon(json['slug'] ?? ''),
    );
  }

  static String _resolveIcon(String slug) {
    switch (slug) {
      case 'politics':
        return 'how_to_vote';
      case 'crime':
        return 'security';
      case 'entertainment':
      case 'cinema':
        return 'movie';
      case 'sports':
        return 'sports_cricket';
      case 'business':
        return 'trending_up';
      case 'devotional':
        return 'temple_hindu';
      case 'andhra-pradesh':
      case 'rayalaseema':
        return 'account_balance';
      case 'telangana':
        return 'location_city';
      case 'national':
        return 'public';
      default:
        return 'newspaper';
    }
  }
}
