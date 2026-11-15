import 'package:flutter/material.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:share_plus/share_plus.dart';
import 'package:intl/intl.dart';
import '../models/article.dart';
import '../theme/app_theme.dart';
import '../services/tts_service.dart';
import '../services/bookmarks_service.dart';
import '../services/api_service.dart';

class ArticleDetailScreen extends StatefulWidget {
  final Article article;

  const ArticleDetailScreen({super.key, required this.article});

  @override
  State<ArticleDetailScreen> createState() => _ArticleDetailScreenState();
}

class _ArticleDetailScreenState extends State<ArticleDetailScreen> {
  double _fontSize = 17.0;
  final tts = TtsService();
  final bookmarks = BookmarksService();
  List<Article> _relatedArticles = [];
  bool _isLoadingRelated = true;

  @override
  void initState() {
    super.initState();
    _loadRelatedArticles();
  }

  Future<void> _loadRelatedArticles() async {
    final list = await ApiService().fetchArticles(categorySlug: widget.article.categorySlug);
    if (mounted) {
      setState(() {
        _relatedArticles = list.where((a) => a.id != widget.article.id).take(3).toList();
        _isLoadingRelated = false;
      });
    }
  }

  String _formatDate(DateTime dt) {
    return DateFormat('dd MMMM yyyy, hh:mm a').format(dt);
  }

  @override
  Widget build(BuildContext context) {
    final article = widget.article;

    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        title: Text(
          article.categoryName,
          style: const TextStyle(
            fontFamily: AppTheme.fontFamily,
            fontWeight: FontWeight.w700,
            fontSize: 18,
          ),
        ),
        actions: [
          // Text size adjuster
          IconButton(
            icon: const Icon(Icons.format_size),
            tooltip: 'అక్షర పరిమాణం',
            onPressed: () {
              setState(() {
                if (_fontSize >= 23.0) {
                  _fontSize = 15.0;
                } else {
                  _fontSize += 2.0;
                }
              });
            },
          ),
          // Bookmark
          ValueListenableBuilder<List<Article>>(
            valueListenable: bookmarks.bookmarksNotifier,
            builder: (context, _, child) {
              final isSaved = bookmarks.isBookmarked(article.id);
              return IconButton(
                icon: Icon(
                  isSaved ? Icons.bookmark : Icons.bookmark_border,
                  color: isSaved ? AppTheme.primaryRed : null,
                ),
                onPressed: () async {
                  final saved = await bookmarks.toggleBookmark(article);
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text(
                          saved ? 'బుక్‌మార్క్‌లలో సేవ్ చేయబడింది' : 'తొలగించబడింది',
                          style: const TextStyle(fontFamily: AppTheme.fontFamily),
                        ),
                        duration: const Duration(seconds: 1),
                      ),
                    );
                  }
                },
              );
            },
          ),
          // Share
          IconButton(
            icon: const Icon(Icons.share_outlined),
            onPressed: () {
              final shareUrl = article.sourceUrl ?? 'https://acps.smsinfotek.in';
              SharePlus.instance.share(
                ShareParams(
                  text: '${article.title}\n\n${article.summary}\n\nACPS News: $shareUrl',
                ),
              );
            },
          ),
        ],
      ),
      body: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Top Image
            if (article.imageUrl != null && article.imageUrl!.isNotEmpty)
              CachedNetworkImage(
                imageUrl: article.imageUrl!,
                width: double.infinity,
                height: 240,
                fit: BoxFit.cover,
                placeholder: (context, url) => Container(
                  height: 240,
                  color: const Color(0xFFF1F5F9),
                  child: const Center(
                    child: CircularProgressIndicator(color: AppTheme.primaryRed),
                  ),
                ),
                errorWidget: (context, url, error) => Container(
                  height: 240,
                  color: const Color(0xFFE2E8F0),
                  child: const Icon(Icons.broken_image, size: 48, color: Colors.grey),
                ),
              ),

            Padding(
              padding: const EdgeInsets.all(16.0),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Category & Date Bar
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(
                          color: AppTheme.primaryRed,
                          borderRadius: BorderRadius.circular(4),
                        ),
                        child: Text(
                          article.categoryName,
                          style: const TextStyle(
                            fontFamily: AppTheme.fontFamily,
                            color: Colors.white,
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        _formatDate(article.publishedAt),
                        style: const TextStyle(
                          fontFamily: AppTheme.fontFamily,
                          color: AppTheme.textSecondary,
                          fontSize: 12,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),

                  // Headline
                  Text(
                    article.title,
                    style: const TextStyle(
                      fontFamily: AppTheme.fontFamily,
                      fontSize: 24,
                      fontWeight: FontWeight.w700,
                      color: AppTheme.darkSlate,
                      height: 1.35,
                    ),
                  ),
                  const SizedBox(height: 16),

                  // TTS Voice Narration Banner
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                    decoration: BoxDecoration(
                      color: const Color(0xFFF1F5F9),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: const Color(0xFFE2E8F0)),
                    ),
                    child: ValueListenableBuilder<String?>(
                      valueListenable: tts.currentPlayingId,
                      builder: (context, playingId, child) {
                        final isPlayingThis = playingId == article.id;
                        return Row(
                          children: [
                            Container(
                              padding: const EdgeInsets.all(8),
                              decoration: BoxDecoration(
                                color: isPlayingThis ? AppTheme.primaryRed : AppTheme.primaryCyan,
                                shape: BoxShape.circle,
                              ),
                              child: Icon(
                                isPlayingThis ? Icons.stop : Icons.play_arrow,
                                color: Colors.white,
                                size: 20,
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    isPlayingThis ? 'వార్త చదువుతోంది...' : 'వార్తను ఆడియోలో వినండి',
                                    style: const TextStyle(
                                      fontFamily: AppTheme.fontFamily,
                                      fontWeight: FontWeight.w700,
                                      fontSize: 14,
                                      color: AppTheme.darkSlate,
                                    ),
                                  ),
                                  Text(
                                    isPlayingThis ? 'ఆపడానికి నొక్కండి' : 'వాయిస్ రీడర్ (తెలుగు)',
                                    style: const TextStyle(
                                      fontFamily: AppTheme.fontFamily,
                                      fontSize: 12,
                                      color: AppTheme.textSecondary,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            ElevatedButton(
                              onPressed: () {
                                tts.speakArticle(
                                  articleId: article.id,
                                  title: article.title,
                                  summary: article.summary,
                                );
                              },
                              style: ElevatedButton.styleFrom(
                                backgroundColor: isPlayingThis ? AppTheme.primaryRed : Colors.white,
                                foregroundColor: isPlayingThis ? Colors.white : AppTheme.darkSlate,
                                elevation: 0,
                                side: BorderSide(
                                  color: isPlayingThis ? AppTheme.primaryRed : const Color(0xFFCBD5E1),
                                ),
                                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                              ),
                              child: Text(
                                isPlayingThis ? 'ఆపు' : 'వినండి',
                                style: const TextStyle(
                                  fontFamily: AppTheme.fontFamily,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                          ],
                        );
                      },
                    ),
                  ),

                  const SizedBox(height: 18),

                  // Article Summary in bold callout style
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: const BoxDecoration(
                      border: Border(
                        left: BorderSide(color: AppTheme.primaryCyan, width: 4),
                      ),
                      color: Color(0xFFF8FAFC),
                    ),
                    child: Text(
                      article.summary,
                      style: TextStyle(
                        fontFamily: AppTheme.fontFamily,
                        fontSize: _fontSize + 0.5,
                        fontWeight: FontWeight.w600,
                        color: AppTheme.darkSlate,
                        height: 1.55,
                      ),
                    ),
                  ),

                  const SizedBox(height: 16),

                  // Full Body text
                  Text(
                    article.body != null && article.body!.isNotEmpty ? article.body! : article.summary,
                    style: TextStyle(
                      fontFamily: AppTheme.fontFamily,
                      fontSize: _fontSize,
                      fontWeight: FontWeight.w400,
                      color: const Color(0xFF334155),
                      height: 1.65,
                    ),
                  ),

                  const SizedBox(height: 28),
                  const Divider(color: AppTheme.dividerColor),
                  const SizedBox(height: 14),

                  // Related Stories Section
                  const Text(
                    'సంబంధిత కథనాలు',
                    style: TextStyle(
                      fontFamily: AppTheme.fontFamily,
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: AppTheme.darkSlate,
                    ),
                  ),
                  const SizedBox(height: 12),

                  if (_isLoadingRelated)
                    const Center(child: CircularProgressIndicator(color: AppTheme.primaryRed))
                  else
                    ..._relatedArticles.map((rel) => InkWell(
                          onTap: () {
                            Navigator.pushReplacement(
                              context,
                              MaterialPageRoute(
                                builder: (context) => ArticleDetailScreen(article: rel),
                              ),
                            );
                          },
                          child: Container(
                            margin: const EdgeInsets.only(bottom: 12),
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(
                              color: const Color(0xFFF8FAFC),
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(color: const Color(0xFFE2E8F0)),
                            ),
                            child: Row(
                              children: [
                                if (rel.imageUrl != null)
                                  ClipRRect(
                                    borderRadius: BorderRadius.circular(8),
                                    child: CachedNetworkImage(
                                      imageUrl: rel.imageUrl!,
                                      width: 80,
                                      height: 60,
                                      fit: BoxFit.cover,
                                    ),
                                  ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Text(
                                    rel.title,
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontFamily: AppTheme.fontFamily,
                                      fontSize: 14,
                                      fontWeight: FontWeight.w700,
                                      color: AppTheme.darkSlate,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        )),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
