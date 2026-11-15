import 'package:flutter/material.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:share_plus/share_plus.dart';
import 'package:intl/intl.dart';
import '../models/article.dart';
import '../theme/app_theme.dart';
import '../services/tts_service.dart';
import '../services/bookmarks_service.dart';
import '../screens/article_detail_screen.dart';

class NewsCardItem extends StatelessWidget {
  final Article article;
  final VoidCallback? onArticleTap;

  const NewsCardItem({
    super.key,
    required this.article,
    this.onArticleTap,
  });

  String _formatTimeAgo(DateTime dateTime) {
    final now = DateTime.now();
    final difference = now.difference(dateTime);

    if (difference.inMinutes < 60) {
      return '${difference.inMinutes > 0 ? difference.inMinutes : 1} నిమిషాల క్రితం';
    } else if (difference.inHours < 24) {
      return '${difference.inHours} గంటల క్రితం';
    } else {
      return DateFormat('d MMM').format(dateTime);
    }
  }

  void _openDetail(BuildContext context) {
    if (onArticleTap != null) {
      onArticleTap!();
    } else {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (context) => ArticleDetailScreen(article: article),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final tts = TtsService();
    final bookmarks = BookmarksService();

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12.0, vertical: 8.0),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(18),
          onTap: () => _openDetail(context),
          child: Container(
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(18),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.06),
                  blurRadius: 12,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Top Hero Image Section with Badges
                Expanded(
                  flex: 5,
                  child: ClipRRect(
                    borderRadius: const BorderRadius.vertical(top: Radius.circular(18)),
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        if (article.imageUrl != null && article.imageUrl!.isNotEmpty)
                          CachedNetworkImage(
                            imageUrl: article.imageUrl!,
                            fit: BoxFit.cover,
                            placeholder: (context, url) => Container(
                              color: const Color(0xFFF1F5F9),
                              child: const Center(
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: AppTheme.primaryRed,
                                ),
                              ),
                            ),
                            errorWidget: (context, url, error) => Container(
                              color: const Color(0xFFE2E8F0),
                              child: const Icon(Icons.broken_image, size: 48, color: Colors.grey),
                            ),
                          )
                        else
                          Container(
                            color: const Color(0xFFE2E8F0),
                            child: const Icon(Icons.image, size: 48, color: Colors.grey),
                          ),

                        // Gradient overlay at bottom of image
                        Positioned(
                          left: 0,
                          right: 0,
                          bottom: 0,
                          height: 60,
                          child: Container(
                            decoration: BoxDecoration(
                              gradient: LinearGradient(
                                begin: Alignment.bottomCenter,
                                end: Alignment.topCenter,
                                colors: [
                                  Colors.black.withValues(alpha: 0.7),
                                  Colors.transparent,
                                ],
                              ),
                            ),
                          ),
                        ),

                        // Top Left: Category Badge
                        Positioned(
                          top: 12,
                          left: 12,
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                            decoration: BoxDecoration(
                              color: AppTheme.primaryRed.withValues(alpha: 0.92),
                              borderRadius: BorderRadius.circular(6),
                              boxShadow: [
                                BoxShadow(
                                  color: Colors.black.withValues(alpha: 0.2),
                                  blurRadius: 4,
                                  offset: const Offset(0, 2),
                                ),
                              ],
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
                        ),

                        // Top Right: ACPS App Branding Badge with IconKitchen Logo
                        Positioned(
                          top: 12,
                          right: 12,
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                            decoration: BoxDecoration(
                              color: Colors.black.withValues(alpha: 0.65),
                              borderRadius: BorderRadius.circular(6),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                ClipRRect(
                                  borderRadius: BorderRadius.circular(3),
                                  child: Image.asset(
                                    'assets/images/app_logo.png',
                                    width: 15,
                                    height: 15,
                                    fit: BoxFit.cover,
                                    errorBuilder: (context, error, stackTrace) => const SizedBox.shrink(),
                                  ),
                                ),
                                const SizedBox(width: 4),
                                const Text(
                                  'ACPS',
                                  style: TextStyle(
                                    fontFamily: AppTheme.fontFamily,
                                    color: Colors.white,
                                    fontSize: 12,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                                const SizedBox(width: 3),
                                const Icon(Icons.verified, color: Colors.amber, size: 12),
                              ],
                            ),
                          ),
                        ),

                        // Bottom Left: Time Ago badge
                        Positioned(
                          bottom: 8,
                          left: 12,
                          child: Row(
                            children: [
                              const Icon(Icons.access_time_filled, color: Colors.white70, size: 14),
                              const SizedBox(width: 4),
                              Text(
                                _formatTimeAgo(article.publishedAt),
                                style: const TextStyle(
                                  fontFamily: AppTheme.fontFamily,
                                  color: Colors.white,
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ),
                        ),

                        // Bottom Right: Breaking Pulse Badge if applicable
                        if (article.isBreaking)
                          Positioned(
                            bottom: 8,
                            right: 12,
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                              decoration: BoxDecoration(
                                color: AppTheme.liveBadge,
                                borderRadius: BorderRadius.circular(4),
                              ),
                              child: const Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(Icons.flash_on, color: Colors.white, size: 13),
                                  SizedBox(width: 2),
                                  Text(
                                    'బ్రేకింగ్',
                                    style: TextStyle(
                                      fontFamily: AppTheme.fontFamily,
                                      color: Colors.white,
                                      fontSize: 11,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),

                // Headline & Summary Section
                Expanded(
                  flex: 6,
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        // Headline
                        Text(
                          article.title,
                          maxLines: 3,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontFamily: AppTheme.fontFamily,
                            fontSize: 19.5,
                            fontWeight: FontWeight.w700,
                            color: AppTheme.darkSlate,
                            height: 1.35,
                          ),
                        ),
                        const SizedBox(height: 8),

                        // Article Summary
                        Expanded(
                          child: Text(
                            article.summary,
                            maxLines: 5,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontFamily: AppTheme.fontFamily,
                              fontSize: 15.5,
                              fontWeight: FontWeight.w400,
                              color: Color(0xFF334155),
                              height: 1.55,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),

                const Divider(height: 1, thickness: 0.8, color: AppTheme.dividerColor),

                // Bottom Action Bar matching Sakshi Layout
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 14.0, vertical: 6.0),
                  child: Row(
                    children: [
                      // "పూర్తి కథనం చదవండి..."
                      InkWell(
                        onTap: () => _openDetail(context),
                        borderRadius: BorderRadius.circular(6),
                        child: const Padding(
                          padding: EdgeInsets.symmetric(vertical: 4.0, horizontal: 2.0),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(
                                'పూర్తి కథనం...',
                                style: TextStyle(
                                  fontFamily: AppTheme.fontFamily,
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.w700,
                                  color: AppTheme.primaryCyan,
                                ),
                              ),
                              SizedBox(width: 4),
                              Icon(
                                Icons.arrow_forward_ios,
                                size: 12,
                                color: AppTheme.primaryCyan,
                              ),
                            ],
                          ),
                        ),
                      ),

                      const Spacer(),

                      // 🎙️ Voice Audio Reader Button
                      ValueListenableBuilder<String?>(
                        valueListenable: tts.currentPlayingId,
                        builder: (context, playingId, child) {
                          final isCurrentlyPlaying = playingId == article.id;
                          return IconButton(
                            icon: Icon(
                              isCurrentlyPlaying ? Icons.stop_circle : Icons.volume_up_outlined,
                              color: isCurrentlyPlaying ? AppTheme.primaryRed : const Color(0xFF475569),
                              size: 24,
                            ),
                            tooltip: isCurrentlyPlaying ? 'ఆపు' : 'వార్త వినండి',
                            onPressed: () {
                              tts.speakArticle(
                                articleId: article.id,
                                title: article.title,
                                summary: article.summary,
                              );
                            },
                          );
                        },
                      ),

                      // 📤 Share Button
                      IconButton(
                        icon: const Icon(
                          Icons.share_outlined,
                          color: Color(0xFF475569),
                          size: 22,
                        ),
                        tooltip: 'షేర్ చేయండి',
                        onPressed: () {
                          final shareUrl = article.sourceUrl ?? 'https://acps.smsinfotek.in';
                          final text = '${article.title}\n\n${article.summary}\n\nACPS News యాప్ ద్వారా చదవండి: $shareUrl';
                          SharePlus.instance.share(ShareParams(text: text));
                        },
                      ),

                      // 🔖 Bookmark Toggle Button
                      ValueListenableBuilder<List<Article>>(
                        valueListenable: bookmarks.bookmarksNotifier,
                        builder: (context, _, child) {
                          final isSaved = bookmarks.isBookmarked(article.id);
                          return IconButton(
                            icon: Icon(
                              isSaved ? Icons.bookmark : Icons.bookmark_border,
                              color: isSaved ? AppTheme.primaryRed : const Color(0xFF475569),
                              size: 23,
                            ),
                            tooltip: isSaved ? 'సేవ్ చేయబడింది' : 'బుక్‌మార్క్ చేయండి',
                            onPressed: () async {
                              final saved = await bookmarks.toggleBookmark(article);
                              if (context.mounted) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(
                                    content: Text(
                                      saved ? 'బుక్‌మార్క్‌లలో సేవ్ చేయబడింది' : 'బుక్‌మార్క్‌ల నుండి తొలగించబడింది',
                                      style: const TextStyle(fontFamily: AppTheme.fontFamily),
                                    ),
                                    duration: const Duration(seconds: 1),
                                    behavior: SnackBarBehavior.floating,
                                  ),
                                );
                              }
                            },
                          );
                        },
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
