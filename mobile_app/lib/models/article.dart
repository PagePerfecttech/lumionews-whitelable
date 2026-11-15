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
    return Article(
      id: json['id']?.toString() ?? '',
      title: json['title'] ?? '',
      summary: json['summary'] ?? '',
      body: json['body'] ?? json['content'] ?? '',
      imageUrl: json['featuredImage'] ?? json['imageUrl'],
      categoryName: json['category']?['name'] ?? json['categoryName'] ?? 'తాజా వార్తలు',
      categorySlug: json['category']?['slug'] ?? json['categorySlug'] ?? 'news',
      publishedAt: json['publishedAt'] != null
          ? DateTime.tryParse(json['publishedAt']) ?? DateTime.now()
          : DateTime.now(),
      sourceUrl: json['slug'] != null ? '/telugu-news/${json['slug']}' : null,
      isBreaking: json['isBreaking'] ?? json['featured'] ?? false,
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
}
