import 'dart:io';
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:share_plus/share_plus.dart';
import 'package:path_provider/path_provider.dart';
import 'package:intl/intl.dart';
import '../models/article.dart';
import '../theme/app_theme.dart';
import '../services/bookmarks_service.dart';
import '../screens/article_detail_screen.dart';

class NewsCardItem extends StatefulWidget {
  final Article article;
  final VoidCallback? onArticleTap;

  const NewsCardItem({
    super.key,
    required this.article,
    this.onArticleTap,
  });

  @override
  State<NewsCardItem> createState() => _NewsCardItemState();
}

class _NewsCardItemState extends State<NewsCardItem> {
  final GlobalKey _cardKey = GlobalKey();
  final BookmarksService _bookmarks = BookmarksService();
  bool _isSharing = false;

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

  void _openDetail() {
    if (widget.onArticleTap != null) {
      widget.onArticleTap!();
    } else {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (context) => ArticleDetailScreen(article: widget.article),
        ),
      );
    }
  }

  Future<void> _shareWithScreenshot() async {
    if (_isSharing) return;
    setState(() => _isSharing = true);

    try {
      final boundary = _cardKey.currentContext?.findRenderObject() as RenderRepaintBoundary?;
      if (boundary != null) {
        final image = await boundary.toImage(pixelRatio: 2.2);
        final byteData = await image.toByteData(format: ui.ImageByteFormat.png);
        if (byteData != null) {
          final pngBytes = byteData.buffer.asUint8List();
          final tempDir = await getTemporaryDirectory();
          final file = File('${tempDir.path}/acps_news_${widget.article.id}.png');
          await file.writeAsBytes(pngBytes);

          final shareUrl = widget.article.sourceUrl ?? 'https://acps.smsinfotek.in';
          final text = '${widget.article.title}\n\nపూర్తి వివరాలు: $shareUrl\n\nACPS News యాప్‌లో చదవండి';

          await SharePlus.instance.share(
            ShareParams(
              files: [XFile(file.path)],
              text: text,
            ),
          );
          if (mounted) setState(() => _isSharing = false);
          return;
        }
      }
    } catch (e) {
      debugPrint('Error generating screenshot for sharing: $e');
    }

    // Fallback: text sharing
    final shareUrl = widget.article.sourceUrl ?? 'https://acps.smsinfotek.in';
    final text = '${widget.article.title}\n\n${widget.article.summary}\n\nపూర్తి కథనం: $shareUrl\n\nACPS News యాప్';
    await SharePlus.instance.share(ShareParams(text: text));
    if (mounted) setState(() => _isSharing = false);
  }

  @override
  Widget build(BuildContext context) {
    final article = widget.article;

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12.0, vertical: 8.0),
      child: RepaintBoundary(
        key: _cardKey,
        child: Container(
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(18),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.07),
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
                flex: 4,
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
                            color: AppTheme.primaryRed.withValues(alpha: 0.95),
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

              // Headline & 7-9 Lines Short News Summary Section
              Expanded(
                flex: 7,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 6),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Headline (Bold, prominent)
                      InkWell(
                        onTap: _openDetail,
                        child: Text(
                          article.title,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontFamily: AppTheme.fontFamily,
                            fontSize: 19.0,
                            fontWeight: FontWeight.w700,
                            color: AppTheme.darkSlate,
                            height: 1.35,
                          ),
                        ),
                      ),
                      const SizedBox(height: 8),

                      // Short News Summary: 7 to 9 lines of readable Telugu prose
                      Expanded(
                        child: InkWell(
                          onTap: _openDetail,
                          child: Text(
                            article.summary,
                            maxLines: 9,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontFamily: AppTheme.fontFamily,
                              fontSize: 15.0,
                              fontWeight: FontWeight.w400,
                              color: Color(0xFF334155),
                              height: 1.50,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),

              const Divider(height: 1, thickness: 0.8, color: AppTheme.dividerColor),

              // Bottom Action Bar: Full Story link + Screenshot Share + Bookmark
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 14.0, vertical: 5.0),
                child: Row(
                  children: [
                    // "పూర్తి కథనం..."
                    InkWell(
                      onTap: _openDetail,
                      borderRadius: BorderRadius.circular(6),
                      child: const Padding(
                        padding: EdgeInsets.symmetric(vertical: 6.0, horizontal: 2.0),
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

                    // 📤 Share with Screenshot & Headline & Short URL
                    IconButton(
                      icon: _isSharing
                          ? const SizedBox(
                              width: 20,
                              height: 20,
                              child: CircularProgressIndicator(strokeWidth: 2, color: AppTheme.primaryCyan),
                            )
                          : const Icon(
                              Icons.share_outlined,
                              color: Color(0xFF475569),
                              size: 22,
                            ),
                      tooltip: 'కార్డ్ స్క్రీన్‌షాట్ షేర్ చేయండి',
                      onPressed: _shareWithScreenshot,
                    ),

                    // 🔖 Bookmark Toggle Button
                    ValueListenableBuilder<List<Article>>(
                      valueListenable: _bookmarks.bookmarksNotifier,
                      builder: (context, _, child) {
                        final isSaved = _bookmarks.isBookmarked(article.id);
                        return IconButton(
                          icon: Icon(
                            isSaved ? Icons.bookmark : Icons.bookmark_border,
                            color: isSaved ? AppTheme.primaryRed : const Color(0xFF475569),
                            size: 23,
                          ),
                          tooltip: isSaved ? 'సేవ్ చేయబడింది' : 'బుక్‌మార్క్ చేయండి',
                          onPressed: () async {
                            final saved = await _bookmarks.toggleBookmark(article);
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
    );
  }
}
