-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'EDITOR', 'SUB_EDITOR', 'REPORTER', 'USER');

-- CreateEnum
CREATE TYPE "ArticleStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'IN_REVIEW', 'APPROVED', 'SCHEDULED', 'PUBLISHED', 'REJECTED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "IndexTier" AS ENUM ('FLAGSHIP', 'STANDARD', 'BRIEF');

-- CreateEnum
CREATE TYPE "Language" AS ENUM ('TELUGU', 'ENGLISH');

-- CreateEnum
CREATE TYPE "TagSuggestionSource" AS ENUM ('CURATED', 'MANUAL');

-- CreateEnum
CREATE TYPE "TagKind" AS ENUM ('PERSON', 'PARTY', 'ORG', 'SCHEME', 'EVENT', 'FILM', 'PLACE', 'ISSUE', 'CRIME', 'OTHER');

-- CreateEnum
CREATE TYPE "TagStatus" AS ENUM ('CANDIDATE', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "TagSource" AS ENUM ('GAZETTEER', 'LLM', 'MANUAL');

-- CreateEnum
CREATE TYPE "MediaType" AS ENUM ('IMAGE', 'VIDEO', 'PDF', 'DOCUMENT');

-- CreateEnum
CREATE TYPE "EpaperWorkflowState" AS ENUM ('DRAFT', 'SUB_REVIEW', 'CHIEF_REVIEW', 'APPROVED', 'PUBLISHED', 'REJECTED', 'KILLED');

-- CreateEnum
CREATE TYPE "EpaperImageAssetCategory" AS ENUM ('CARTOON', 'CLASSIFIED', 'MASTHEAD', 'PHOTO', 'GRAPHIC', 'OTHER');

-- CreateEnum
CREATE TYPE "EpaperTemplateType" AS ENUM ('FRONT', 'DISTRICT', 'SECTION', 'BACK');

-- CreateEnum
CREATE TYPE "SocialPlatform" AS ENUM ('FACEBOOK', 'TWITTER', 'INSTAGRAM', 'WHATSAPP', 'TELEGRAM', 'YOUTUBE');

-- CreateEnum
CREATE TYPE "SocialPostStatus" AS ENUM ('QUEUED', 'POSTED', 'FAILED');

-- CreateEnum
CREATE TYPE "DeskBranch" AS ENUM ('TOPICAL', 'GEOGRAPHIC', 'EDITORIAL');

-- CreateEnum
CREATE TYPE "AdPosition" AS ENUM ('HEADER_LEFT', 'HEADER_RIGHT', 'HEADER_LEADERBOARD', 'BANNER_MID', 'SIDEBAR_SQUARE', 'SIDEBAR_TALL', 'LEADERBOARD', 'IN_FEED', 'VERTICAL_STRIP', 'MOBILE_ANCHOR');

-- CreateEnum
CREATE TYPE "KycStatus" AS ENUM ('PENDING', 'SUBMITTED', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ProfileUpdateRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('CALCULATED', 'APPROVED', 'PROCESSING', 'PAID', 'CANCELLED', 'DISPUTED');

-- CreateEnum
CREATE TYPE "ContentType" AS ENUM ('ARTICLE', 'VIDEO', 'REEL', 'WEB_STORY', 'PHOTO_GALLERY', 'CARTOON', 'BREAKING_NEWS');

-- CreateEnum
CREATE TYPE "MenuLocation" AS ENUM ('HEADER', 'FOOTER', 'MOBILE');

-- CreateEnum
CREATE TYPE "MenuItemTargetType" AS ENUM ('CATEGORY', 'INTERNAL_URL', 'EXTERNAL_URL', 'CONTENT', 'NONE');

-- CreateEnum
CREATE TYPE "LocationType" AS ENUM ('DISTRICT', 'CONSTITUENCY', 'MANDAL');

-- CreateEnum
CREATE TYPE "LocationConfidence" AS ENUM ('HIGH', 'MEDIUM', 'LOW');

-- CreateEnum
CREATE TYPE "PreciousMetal" AS ENUM ('GOLD', 'SILVER', 'PLATINUM');

-- CreateEnum
CREATE TYPE "HoroscopePeriod" AS ENUM ('DAILY', 'WEEKLY');

-- CreateEnum
CREATE TYPE "PressCardStatus" AS ENUM ('ACTIVE', 'REVOKED');

-- CreateEnum
CREATE TYPE "VideoIqSource" AS ENUM ('BLOB', 'YOUTUBE');

-- CreateEnum
CREATE TYPE "VideoIqStatus" AS ENUM ('QUEUED', 'EXTRACTING', 'TRANSCRIBING', 'ANALYZING', 'READY', 'APPROVED', 'PUBLISHING', 'APPLIED', 'FAILED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
    "role" "Role" NOT NULL DEFAULT 'REPORTER',
    "avatar" TEXT,
    "bio" TEXT,
    "phone" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "userCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "publicProfileSlug" TEXT,
    "twitterHandle" TEXT,
    "linkedinUrl" TEXT,
    "facebookUrl" TEXT,
    "expertise" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "affiliations" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "yearsExperience" INTEGER,
    "joinedAt" TIMESTAMP(3),
    "lastWorkingDate" TIMESTAMP(3),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_categories" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,

    CONSTRAINT "user_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "actorEmail" TEXT,
    "actorRole" TEXT,
    "action" TEXT NOT NULL,
    "resource" TEXT,
    "resourceId" TEXT,
    "meta" JSONB,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameEn" TEXT,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "color" TEXT DEFAULT '#DC2626',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "parentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "category_tag_suggestions" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,
    "source" "TagSuggestionSource" NOT NULL DEFAULT 'CURATED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "category_tag_suggestions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_categories" (
    "contentId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_categories_pkey" PRIMARY KEY ("contentId","categoryId")
);

-- CreateTable
CREATE TABLE "tags" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameEn" TEXT,
    "kind" "TagKind" NOT NULL DEFAULT 'OTHER',
    "description" TEXT,
    "status" "TagStatus" NOT NULL DEFAULT 'CANDIDATE',
    "articleCount" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tag_aliases" (
    "id" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,
    "alias" TEXT NOT NULL,
    "script" TEXT NOT NULL DEFAULT 'te',

    CONSTRAINT "tag_aliases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media" (
    "id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "altText" TEXT,
    "type" "MediaType" NOT NULL DEFAULT 'IMAGE',
    "size" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "image_focal" (
    "id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "focalX" DOUBLE PRECISION NOT NULL,
    "focalY" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "image_focal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "epaper_spell_ignore" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "deskId" TEXT,
    "note" TEXT,
    "addedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "epaper_spell_ignore_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dialect_glosses" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "standardTelugu" TEXT NOT NULL,
    "region" TEXT,
    "note" TEXT,
    "addedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dialect_glosses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "headline_tests" (
    "id" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "variantA" TEXT NOT NULL,
    "variantB" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3),
    "clicksA" INTEGER NOT NULL DEFAULT 0,
    "clicksB" INTEGER NOT NULL DEFAULT 0,
    "winnerVariant" TEXT,
    "winnerAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "headline_tests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "article_read_events" (
    "id" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "articleSlug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "article_read_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "epaper_render_jobs" (
    "id" TEXT NOT NULL,
    "editionId" TEXT NOT NULL,
    "triggeredById" TEXT,
    "status" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "durationMs" INTEGER,
    "retries" INTEGER NOT NULL DEFAULT 0,
    "pageCount" INTEGER,
    "pdfSizeBytes" INTEGER,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "epaper_render_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "epaper_editions" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "edition" TEXT NOT NULL DEFAULT 'main',
    "title" TEXT,
    "pdfUrl" TEXT,
    "thumbnailUrl" TEXT,
    "pageCount" INTEGER NOT NULL DEFAULT 0,
    "layout" JSONB,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "workflowState" "EpaperWorkflowState" NOT NULL DEFAULT 'DRAFT',
    "workflowNote" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "killedAt" TIMESTAMP(3),
    "killedReason" TEXT,
    "killedById" TEXT,
    "volumeNumber" INTEGER,
    "issueNumber" INTEGER,
    "priceInPaise" INTEGER DEFAULT 400,
    "pageGeometry" JSONB,
    "mastheadAds" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "epaper_editions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "epaper_ads" (
    "id" TEXT NOT NULL,
    "editionId" TEXT NOT NULL,
    "pageNumber" INTEGER NOT NULL,
    "slot" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "linkUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "epaper_ads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "epaper_image_assets" (
    "id" TEXT NOT NULL,
    "category" "EpaperImageAssetCategory" NOT NULL DEFAULT 'OTHER',
    "title" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "caption" TEXT,
    "tags" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "licenseType" TEXT,
    "licenseSource" TEXT,
    "licenseExpiresAt" TIMESTAMP(3),
    "copyrightHolder" TEXT,
    "attributionText" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "epaper_image_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "epaper_ad_assets" (
    "id" TEXT NOT NULL,
    "advertiser" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "linkUrl" TEXT,
    "validFrom" TIMESTAMP(3),
    "validTo" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "price" INTEGER,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "epaper_ad_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "epaper_pages" (
    "id" TEXT NOT NULL,
    "editionId" TEXT NOT NULL,
    "pageNumber" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "templateSlug" TEXT,
    "layout" JSONB,
    "imageUrl" TEXT NOT NULL,
    "pdfUrl" TEXT,
    "hotspots" JSONB,
    "version" INTEGER NOT NULL DEFAULT 1,
    "ocrText" TEXT,
    "ocrAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "epaper_pages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "epaper_page_views" (
    "id" TEXT NOT NULL,
    "editionId" TEXT NOT NULL,
    "pageNumber" INTEGER NOT NULL,
    "articleSlug" TEXT,
    "referrer" TEXT,
    "ipHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "epaper_page_views_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "epaper_comments" (
    "id" TEXT NOT NULL,
    "editionId" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "blockId" TEXT,
    "text" TEXT NOT NULL,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "authorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "epaper_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "epaper_edition_snapshots" (
    "id" TEXT NOT NULL,
    "editionId" TEXT NOT NULL,
    "pages" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
    "note" TEXT,
    "snappedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "epaper_edition_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "epaper_templates" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "EpaperTemplateType" NOT NULL,
    "defaultLabel" TEXT,
    "fillRules" JSONB,
    "layout" JSONB NOT NULL,
    "masterSlug" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "epaper_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "epaper_masters" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "geometryOverride" JSONB,
    "layout" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "epaper_masters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_posts" (
    "id" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "platform" "SocialPlatform" NOT NULL,
    "status" "SocialPostStatus" NOT NULL DEFAULT 'QUEUED',
    "postUrl" TEXT,
    "error" TEXT,
    "postedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "site_config" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "description" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "site_config_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "districts" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "loksabhaSeats" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "population" INTEGER,
    "metaDescription" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "districts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "constituencies" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "acNumber" INTEGER,
    "type" TEXT NOT NULL DEFAULT 'ASSEMBLY',
    "districtId" TEXT NOT NULL,
    "loksabha" TEXT,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "population" INTEGER,
    "metaDescription" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "constituencies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "desks" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "branch" "DeskBranch" NOT NULL,
    "parentId" TEXT,
    "categoryId" TEXT,
    "districtId" TEXT,
    "constituencyId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "desks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mandals" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "code" INTEGER,
    "constituencyId" TEXT NOT NULL,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "population" INTEGER,
    "metaDescription" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mandals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ads" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" "AdPosition" NOT NULL,
    "targetPath" TEXT,
    "imageUrl" TEXT,
    "linkUrl" TEXT,
    "htmlContent" TEXT,
    "bgColor" TEXT,
    "textColor" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comments" (
    "id" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "content" TEXT NOT NULL,
    "approved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mandi_prices" (
    "id" TEXT NOT NULL,
    "commodity" TEXT NOT NULL,
    "commodityEn" TEXT NOT NULL,
    "market" TEXT NOT NULL,
    "marketEn" TEXT NOT NULL,
    "price" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'క్వింటల్',
    "change" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "mandi_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "polls" (
    "id" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "allowMultiple" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),

    CONSTRAINT "polls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "poll_options" (
    "id" TEXT NOT NULL,
    "pollId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "votes" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "poll_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "poll_votes" (
    "id" TEXT NOT NULL,
    "pollId" TEXT NOT NULL,
    "optionId" TEXT NOT NULL,
    "voterKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "poll_votes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journalist_profiles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "fatherName" TEXT,
    "dateOfBirth" TIMESTAMP(3),
    "gender" TEXT,
    "address" TEXT,
    "city" TEXT,
    "pincode" TEXT,
    "primaryDistrict" TEXT,
    "secondaryDistricts" TEXT[],
    "kycStatus" "KycStatus" NOT NULL DEFAULT 'PENDING',
    "aadhaarNumber" TEXT,
    "aadhaarFrontUrl" TEXT,
    "aadhaarBackUrl" TEXT,
    "panNumber" TEXT,
    "panCardUrl" TEXT,
    "idCardUrl" TEXT,
    "photoUrl" TEXT,
    "upiId" TEXT,
    "bankName" TEXT,
    "bankAccount" TEXT,
    "bankIfsc" TEXT,
    "bankBranch" TEXT,
    "experience" TEXT,
    "languages" TEXT[],
    "specialization" TEXT,
    "deviceToken" TEXT,
    "lastActiveAt" TIMESTAMP(3),
    "kycRejectionNote" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "journalist_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "profile_update_requests" (
    "id" TEXT NOT NULL,
    "journalistProfileId" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "oldValue" TEXT,
    "newValue" TEXT,
    "status" "ProfileUpdateRequestStatus" NOT NULL DEFAULT 'PENDING',
    "previousKycStatus" "KycStatus",
    "reviewerNote" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "profile_update_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_configs" (
    "id" TEXT NOT NULL,
    "articleType" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameTE" TEXT,
    "rate" DOUBLE PRECISION NOT NULL,
    "minWords" INTEGER NOT NULL DEFAULT 0,
    "requiresImage" BOOLEAN NOT NULL DEFAULT false,
    "requiresVideo" BOOLEAN NOT NULL DEFAULT false,
    "bonusRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_batches" (
    "id" TEXT NOT NULL,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "totalAmount" DOUBLE PRECISION NOT NULL,
    "totalArticles" INTEGER NOT NULL,
    "totalJournalists" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payout_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contents" (
    "id" TEXT NOT NULL,
    "type" "ContentType" NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT,
    "summary" TEXT,
    "body" TEXT,
    "featuredImage" TEXT,
    "payload" JSONB,
    "categoryId" TEXT,
    "authorId" TEXT NOT NULL,
    "deskId" TEXT,
    "constituencyId" TEXT,
    "status" "ArticleStatus" NOT NULL DEFAULT 'DRAFT',
    "indexTier" "IndexTier" NOT NULL DEFAULT 'STANDARD',
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "breaking" BOOLEAN NOT NULL DEFAULT false,
    "language" "Language" NOT NULL DEFAULT 'TELUGU',
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "publishedAt" TIMESTAMP(3),
    "scheduledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "needsPibApproval" BOOLEAN NOT NULL DEFAULT false,
    "pibApprovedAt" TIMESTAMP(3),
    "pibReferenceNumber" TEXT,
    "sourceUrl" TEXT,
    "deletedAt" TIMESTAMP(3),
    "deletedById" TEXT,
    "rejectionNote" TEXT,
    "editorNote" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "assignedReviewerId" TEXT,

    CONSTRAINT "contents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_tags" (
    "contentId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,
    "source" "TagSource" NOT NULL DEFAULT 'MANUAL',
    "confidence" TEXT,

    CONSTRAINT "content_tags_pkey" PRIMARY KEY ("contentId","tagId")
);

-- CreateTable
CREATE TABLE "content_revisions" (
    "id" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT,
    "summary" TEXT,
    "body" TEXT,
    "featuredImage" TEXT,
    "categoryId" TEXT,
    "payload" JSONB,
    "status" "ArticleStatus" NOT NULL,
    "editedById" TEXT NOT NULL,
    "editNote" TEXT,
    "bodyLength" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_payments" (
    "id" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "journalistId" TEXT NOT NULL,
    "configId" TEXT,
    "baseAmount" DOUBLE PRECISION NOT NULL,
    "bonusAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "deductions" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalAmount" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "PaymentStatus" NOT NULL DEFAULT 'CALCULATED',
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "transactionId" TEXT,
    "paymentMethod" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "content_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "templates" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "layout" JSONB NOT NULL,
    "draftLayout" JSONB,
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "template_versions" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "layout" JSONB NOT NULL,
    "editedById" TEXT NOT NULL,
    "editNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "template_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "template_assignments" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "pattern" TEXT NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 10,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "template_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "composite_blocks" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "blocks" JSONB NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "composite_blocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "visual_pages" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "projectData" JSONB,
    "html" TEXT,
    "css" TEXT,
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "visual_pages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "visual_blocks" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'Saved',
    "content" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "visual_blocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menus" (
    "id" TEXT NOT NULL,
    "location" "MenuLocation" NOT NULL,
    "name" TEXT NOT NULL,
    "items" JSONB NOT NULL,
    "draftItems" JSONB,
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "menus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_versions" (
    "id" TEXT NOT NULL,
    "menuId" TEXT NOT NULL,
    "items" JSONB NOT NULL,
    "editedById" TEXT NOT NULL,
    "editNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "menu_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "redirects" (
    "id" TEXT NOT NULL,
    "fromPath" TEXT NOT NULL,
    "toPath" TEXT NOT NULL,
    "statusCode" INTEGER NOT NULL DEFAULT 308,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "redirects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_locations" (
    "contentId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "locationType" "LocationType" NOT NULL,
    "confidence" "LocationConfidence" NOT NULL DEFAULT 'MEDIUM',
    "primary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_locations_pkey" PRIMARY KEY ("contentId","locationId","locationType")
);

-- CreateTable
CREATE TABLE "horoscopes" (
    "id" TEXT NOT NULL,
    "rashi" TEXT NOT NULL,
    "period" "HoroscopePeriod" NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "predictionTe" TEXT NOT NULL,
    "predictionEn" TEXT,
    "source" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "horoscopes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "precious_metal_rates" (
    "id" TEXT NOT NULL,
    "metal" "PreciousMetal" NOT NULL,
    "city" TEXT NOT NULL,
    "cityTe" TEXT,
    "purity" TEXT,
    "pricePerGram" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'per gram',
    "source" TEXT,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "precious_metal_rates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_live_blogs" (
    "contentId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "entries" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "content_live_blogs_pkey" PRIMARY KEY ("contentId")
);

-- CreateTable
CREATE TABLE "media_mirrors" (
    "id" TEXT NOT NULL,
    "blobUrl" TEXT NOT NULL,
    "spDriveId" TEXT,
    "spItemId" TEXT,
    "spWebUrl" TEXT,
    "spFolderPath" TEXT,
    "spFileName" TEXT,
    "contentId" TEXT,
    "role" TEXT NOT NULL,
    "roleIndex" INTEGER NOT NULL DEFAULT 1,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "lastError" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "mirroredAt" TIMESTAMP(3),

    CONSTRAINT "media_mirrors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_users" (
    "id" TEXT NOT NULL,
    "googleSub" TEXT NOT NULL,
    "email" TEXT,
    "name" TEXT NOT NULL,
    "avatarUrl" TEXT,
    "blocked" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "app_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_comments" (
    "id" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "parentId" TEXT,
    "body" TEXT NOT NULL,
    "likeCount" INTEGER NOT NULL DEFAULT 0,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "app_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_comment_likes" (
    "commentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "app_comment_likes_pkey" PRIMARY KEY ("commentId","userId")
);

-- CreateTable
CREATE TABLE "app_comment_reports" (
    "id" TEXT NOT NULL,
    "commentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "app_comment_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "press_cards" (
    "id" TEXT NOT NULL,
    "cardNo" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "designation" TEXT NOT NULL,
    "photoUrl" TEXT NOT NULL,
    "validFrom" TIMESTAMP(3) NOT NULL,
    "validTill" TIMESTAMP(3) NOT NULL,
    "status" "PressCardStatus" NOT NULL DEFAULT 'ACTIVE',
    "revokedAt" TIMESTAMP(3),
    "revokeNote" TEXT,
    "userId" TEXT,
    "issuedById" TEXT,
    "renewedFromId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "press_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "video_optimizations" (
    "id" TEXT NOT NULL,
    "contentId" TEXT,
    "source" "VideoIqSource" NOT NULL,
    "blobUrl" TEXT,
    "videoId" TEXT,
    "status" "VideoIqStatus" NOT NULL DEFAULT 'QUEUED',
    "deskTitle" TEXT NOT NULL DEFAULT '',
    "deskNotes" TEXT,
    "breaking" BOOLEAN NOT NULL DEFAULT false,
    "district" TEXT,
    "visibility" TEXT NOT NULL DEFAULT 'public',
    "publishAt" TIMESTAMP(3),
    "durationSec" INTEGER,
    "events" JSONB,
    "lastPollAt" TIMESTAMP(3),
    "transcript" JSONB,
    "suggestions" JSONB,
    "scores" JSONB,
    "frames" JSONB,
    "thumbnails" JSONB,
    "chosen" JSONB,
    "applied" JSONB,
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "video_optimizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "channel_videos" (
    "videoId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "durationSec" INTEGER NOT NULL DEFAULT 0,
    "isShort" BOOLEAN NOT NULL DEFAULT false,
    "privacy" TEXT NOT NULL DEFAULT 'public',
    "views" INTEGER NOT NULL DEFAULT 0,
    "likes" INTEGER NOT NULL DEFAULT 0,
    "comments" INTEGER NOT NULL DEFAULT 0,
    "thumbnailUrl" TEXT,
    "categoryId" TEXT,
    "scores" JSONB,
    "rank" INTEGER,
    "rankQuery" TEXT,
    "rankCheckedAt" TIMESTAMP(3),
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "channel_videos_pkey" PRIMARY KEY ("videoId")
);

-- CreateTable
CREATE TABLE "keyword_volumes" (
    "term" TEXT NOT NULL,
    "volume" INTEGER,
    "competition" TEXT,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "keyword_volumes_pkey" PRIMARY KEY ("term")
);

-- CreateTable
CREATE TABLE "youtube_quota_days" (
    "date" TEXT NOT NULL,
    "units" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "youtube_quota_days_pkey" PRIMARY KEY ("date")
);

-- CreateTable
CREATE TABLE "competitor_channels" (
    "id" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tier" INTEGER NOT NULL DEFAULT 2,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "competitor_channels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competitor_videos" (
    "videoId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "durationSec" INTEGER,
    "isShort" BOOLEAN NOT NULL DEFAULT false,
    "views" INTEGER NOT NULL DEFAULT 0,
    "viewSnapshots" JSONB,
    "velocity" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "outlier" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "towns" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "topicKey" TEXT,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "competitor_videos_pkey" PRIMARY KEY ("videoId")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_userCode_key" ON "users"("userCode");

-- CreateIndex
CREATE UNIQUE INDEX "users_publicProfileSlug_key" ON "users"("publicProfileSlug");

-- CreateIndex
CREATE INDEX "users_role_active_idx" ON "users"("role", "active");

-- CreateIndex
CREATE INDEX "users_active_idx" ON "users"("active");

-- CreateIndex
CREATE INDEX "users_createdAt_idx" ON "users"("createdAt");

-- CreateIndex
CREATE INDEX "user_categories_userId_idx" ON "user_categories"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "user_categories_userId_categoryId_key" ON "user_categories"("userId", "categoryId");

-- CreateIndex
CREATE INDEX "audit_logs_actorId_createdAt_idx" ON "audit_logs"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_resource_resourceId_idx" ON "audit_logs"("resource", "resourceId");

-- CreateIndex
CREATE INDEX "audit_logs_action_idx" ON "audit_logs"("action");

-- CreateIndex
CREATE INDEX "audit_logs_createdAt_idx" ON "audit_logs"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "categories_slug_key" ON "categories"("slug");

-- CreateIndex
CREATE INDEX "category_tag_suggestions_categoryId_idx" ON "category_tag_suggestions"("categoryId");

-- CreateIndex
CREATE INDEX "category_tag_suggestions_tagId_idx" ON "category_tag_suggestions"("tagId");

-- CreateIndex
CREATE UNIQUE INDEX "category_tag_suggestions_categoryId_tagId_key" ON "category_tag_suggestions"("categoryId", "tagId");

-- CreateIndex
CREATE INDEX "content_categories_categoryId_idx" ON "content_categories"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "tags_name_key" ON "tags"("name");

-- CreateIndex
CREATE UNIQUE INDEX "tags_slug_key" ON "tags"("slug");

-- CreateIndex
CREATE INDEX "tags_status_articleCount_idx" ON "tags"("status", "articleCount");

-- CreateIndex
CREATE INDEX "tag_aliases_tagId_idx" ON "tag_aliases"("tagId");

-- CreateIndex
CREATE UNIQUE INDEX "tag_aliases_alias_script_key" ON "tag_aliases"("alias", "script");

-- CreateIndex
CREATE UNIQUE INDEX "image_focal_url_key" ON "image_focal"("url");

-- CreateIndex
CREATE UNIQUE INDEX "epaper_spell_ignore_token_deskId_key" ON "epaper_spell_ignore"("token", "deskId");

-- CreateIndex
CREATE UNIQUE INDEX "dialect_glosses_token_key" ON "dialect_glosses"("token");

-- CreateIndex
CREATE INDEX "headline_tests_contentId_idx" ON "headline_tests"("contentId");

-- CreateIndex
CREATE INDEX "headline_tests_winnerVariant_idx" ON "headline_tests"("winnerVariant");

-- CreateIndex
CREATE INDEX "article_read_events_fingerprint_createdAt_idx" ON "article_read_events"("fingerprint", "createdAt");

-- CreateIndex
CREATE INDEX "article_read_events_articleSlug_idx" ON "article_read_events"("articleSlug");

-- CreateIndex
CREATE INDEX "epaper_render_jobs_editionId_idx" ON "epaper_render_jobs"("editionId");

-- CreateIndex
CREATE INDEX "epaper_render_jobs_status_idx" ON "epaper_render_jobs"("status");

-- CreateIndex
CREATE INDEX "epaper_render_jobs_createdAt_idx" ON "epaper_render_jobs"("createdAt");

-- CreateIndex
CREATE INDEX "epaper_editions_date_idx" ON "epaper_editions"("date");

-- CreateIndex
CREATE UNIQUE INDEX "epaper_editions_date_edition_key" ON "epaper_editions"("date", "edition");

-- CreateIndex
CREATE INDEX "epaper_ads_editionId_idx" ON "epaper_ads"("editionId");

-- CreateIndex
CREATE INDEX "epaper_image_assets_category_active_idx" ON "epaper_image_assets"("category", "active");

-- CreateIndex
CREATE INDEX "epaper_image_assets_licenseType_idx" ON "epaper_image_assets"("licenseType");

-- CreateIndex
CREATE INDEX "epaper_ad_assets_active_validFrom_validTo_idx" ON "epaper_ad_assets"("active", "validFrom", "validTo");

-- CreateIndex
CREATE INDEX "epaper_pages_editionId_idx" ON "epaper_pages"("editionId");

-- CreateIndex
CREATE UNIQUE INDEX "epaper_pages_editionId_pageNumber_key" ON "epaper_pages"("editionId", "pageNumber");

-- CreateIndex
CREATE INDEX "epaper_page_views_editionId_createdAt_idx" ON "epaper_page_views"("editionId", "createdAt");

-- CreateIndex
CREATE INDEX "epaper_page_views_editionId_pageNumber_idx" ON "epaper_page_views"("editionId", "pageNumber");

-- CreateIndex
CREATE INDEX "epaper_page_views_articleSlug_idx" ON "epaper_page_views"("articleSlug");

-- CreateIndex
CREATE INDEX "epaper_comments_editionId_resolved_idx" ON "epaper_comments"("editionId", "resolved");

-- CreateIndex
CREATE INDEX "epaper_comments_pageId_idx" ON "epaper_comments"("pageId");

-- CreateIndex
CREATE INDEX "epaper_edition_snapshots_editionId_createdAt_idx" ON "epaper_edition_snapshots"("editionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "epaper_templates_slug_key" ON "epaper_templates"("slug");

-- CreateIndex
CREATE INDEX "epaper_templates_type_idx" ON "epaper_templates"("type");

-- CreateIndex
CREATE INDEX "epaper_templates_masterSlug_idx" ON "epaper_templates"("masterSlug");

-- CreateIndex
CREATE UNIQUE INDEX "epaper_masters_slug_key" ON "epaper_masters"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "social_posts_contentId_platform_key" ON "social_posts"("contentId", "platform");

-- CreateIndex
CREATE UNIQUE INDEX "site_config_key_key" ON "site_config"("key");

-- CreateIndex
CREATE UNIQUE INDEX "districts_slug_key" ON "districts"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "constituencies_slug_key" ON "constituencies"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "constituencies_acNumber_key" ON "constituencies"("acNumber");

-- CreateIndex
CREATE INDEX "constituencies_districtId_idx" ON "constituencies"("districtId");

-- CreateIndex
CREATE UNIQUE INDEX "desks_slug_key" ON "desks"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "desks_categoryId_key" ON "desks"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "desks_districtId_key" ON "desks"("districtId");

-- CreateIndex
CREATE UNIQUE INDEX "desks_constituencyId_key" ON "desks"("constituencyId");

-- CreateIndex
CREATE INDEX "desks_branch_idx" ON "desks"("branch");

-- CreateIndex
CREATE INDEX "desks_parentId_idx" ON "desks"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "mandals_slug_key" ON "mandals"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "mandals_code_key" ON "mandals"("code");

-- CreateIndex
CREATE INDEX "mandals_constituencyId_idx" ON "mandals"("constituencyId");

-- CreateIndex
CREATE INDEX "ads_position_active_idx" ON "ads"("position", "active");

-- CreateIndex
CREATE INDEX "ads_position_targetPath_active_idx" ON "ads"("position", "targetPath", "active");

-- CreateIndex
CREATE INDEX "comments_contentId_approved_idx" ON "comments"("contentId", "approved");

-- CreateIndex
CREATE INDEX "comments_approved_createdAt_idx" ON "comments"("approved", "createdAt");

-- CreateIndex
CREATE INDEX "mandi_prices_date_active_idx" ON "mandi_prices"("date", "active");

-- CreateIndex
CREATE INDEX "poll_options_pollId_idx" ON "poll_options"("pollId");

-- CreateIndex
CREATE INDEX "poll_votes_pollId_voterKey_idx" ON "poll_votes"("pollId", "voterKey");

-- CreateIndex
CREATE UNIQUE INDEX "poll_votes_pollId_optionId_voterKey_key" ON "poll_votes"("pollId", "optionId", "voterKey");

-- CreateIndex
CREATE UNIQUE INDEX "journalist_profiles_userId_key" ON "journalist_profiles"("userId");

-- CreateIndex
CREATE INDEX "journalist_profiles_kycStatus_idx" ON "journalist_profiles"("kycStatus");

-- CreateIndex
CREATE INDEX "journalist_profiles_primaryDistrict_idx" ON "journalist_profiles"("primaryDistrict");

-- CreateIndex
CREATE INDEX "profile_update_requests_journalistProfileId_status_idx" ON "profile_update_requests"("journalistProfileId", "status");

-- CreateIndex
CREATE INDEX "profile_update_requests_status_createdAt_idx" ON "profile_update_requests"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "payment_configs_articleType_key" ON "payment_configs"("articleType");

-- CreateIndex
CREATE UNIQUE INDEX "payout_batches_month_year_key" ON "payout_batches"("month", "year");

-- CreateIndex
CREATE UNIQUE INDEX "contents_slug_key" ON "contents"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "contents_sourceUrl_key" ON "contents"("sourceUrl");

-- CreateIndex
CREATE INDEX "contents_type_status_publishedAt_idx" ON "contents"("type", "status", "publishedAt");

-- CreateIndex
CREATE INDEX "contents_categoryId_status_publishedAt_idx" ON "contents"("categoryId", "status", "publishedAt");

-- CreateIndex
CREATE INDEX "contents_status_publishedAt_idx" ON "contents"("status", "publishedAt");

-- CreateIndex
CREATE INDEX "contents_authorId_idx" ON "contents"("authorId");

-- CreateIndex
CREATE INDEX "contents_constituencyId_idx" ON "contents"("constituencyId");

-- CreateIndex
CREATE INDEX "contents_deskId_idx" ON "contents"("deskId");

-- CreateIndex
CREATE INDEX "contents_deletedAt_idx" ON "contents"("deletedAt");

-- CreateIndex
CREATE INDEX "contents_deletedAt_createdAt_idx" ON "contents"("deletedAt", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "contents_status_deletedAt_createdAt_idx" ON "contents"("status", "deletedAt", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "content_tags_tagId_idx" ON "content_tags"("tagId");

-- CreateIndex
CREATE INDEX "content_revisions_contentId_createdAt_idx" ON "content_revisions"("contentId", "createdAt");

-- CreateIndex
CREATE INDEX "content_revisions_editedById_idx" ON "content_revisions"("editedById");

-- CreateIndex
CREATE UNIQUE INDEX "content_payments_contentId_key" ON "content_payments"("contentId");

-- CreateIndex
CREATE INDEX "content_payments_journalistId_status_idx" ON "content_payments"("journalistId", "status");

-- CreateIndex
CREATE INDEX "content_payments_status_idx" ON "content_payments"("status");

-- CreateIndex
CREATE UNIQUE INDEX "templates_slug_key" ON "templates"("slug");

-- CreateIndex
CREATE INDEX "templates_slug_idx" ON "templates"("slug");

-- CreateIndex
CREATE INDEX "template_versions_templateId_createdAt_idx" ON "template_versions"("templateId", "createdAt");

-- CreateIndex
CREATE INDEX "template_assignments_active_priority_idx" ON "template_assignments"("active", "priority");

-- CreateIndex
CREATE UNIQUE INDEX "template_assignments_pattern_templateId_key" ON "template_assignments"("pattern", "templateId");

-- CreateIndex
CREATE UNIQUE INDEX "composite_blocks_slug_key" ON "composite_blocks"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "visual_pages_slug_key" ON "visual_pages"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "menus_location_key" ON "menus"("location");

-- CreateIndex
CREATE INDEX "menu_versions_menuId_createdAt_idx" ON "menu_versions"("menuId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "redirects_fromPath_key" ON "redirects"("fromPath");

-- CreateIndex
CREATE INDEX "redirects_createdAt_idx" ON "redirects"("createdAt");

-- CreateIndex
CREATE INDEX "content_locations_locationId_locationType_idx" ON "content_locations"("locationId", "locationType");

-- CreateIndex
CREATE INDEX "content_locations_contentId_primary_idx" ON "content_locations"("contentId", "primary");

-- CreateIndex
CREATE INDEX "horoscopes_period_date_idx" ON "horoscopes"("period", "date");

-- CreateIndex
CREATE UNIQUE INDEX "horoscopes_rashi_period_date_key" ON "horoscopes"("rashi", "period", "date");

-- CreateIndex
CREATE INDEX "precious_metal_rates_metal_city_date_idx" ON "precious_metal_rates"("metal", "city", "date");

-- CreateIndex
CREATE INDEX "precious_metal_rates_date_active_idx" ON "precious_metal_rates"("date", "active");

-- CreateIndex
CREATE INDEX "content_live_blogs_endedAt_idx" ON "content_live_blogs"("endedAt");

-- CreateIndex
CREATE UNIQUE INDEX "media_mirrors_blobUrl_key" ON "media_mirrors"("blobUrl");

-- CreateIndex
CREATE INDEX "media_mirrors_contentId_role_roleIndex_idx" ON "media_mirrors"("contentId", "role", "roleIndex");

-- CreateIndex
CREATE INDEX "media_mirrors_status_createdAt_idx" ON "media_mirrors"("status", "createdAt");

-- CreateIndex
CREATE INDEX "media_mirrors_spFolderPath_idx" ON "media_mirrors"("spFolderPath");

-- CreateIndex
CREATE UNIQUE INDEX "app_users_googleSub_key" ON "app_users"("googleSub");

-- CreateIndex
CREATE INDEX "app_users_blocked_createdAt_idx" ON "app_users"("blocked", "createdAt");

-- CreateIndex
CREATE INDEX "app_comments_contentId_hidden_createdAt_idx" ON "app_comments"("contentId", "hidden", "createdAt");

-- CreateIndex
CREATE INDEX "app_comments_parentId_hidden_createdAt_idx" ON "app_comments"("parentId", "hidden", "createdAt");

-- CreateIndex
CREATE INDEX "app_comments_userId_idx" ON "app_comments"("userId");

-- CreateIndex
CREATE INDEX "app_comment_likes_userId_idx" ON "app_comment_likes"("userId");

-- CreateIndex
CREATE INDEX "app_comment_reports_commentId_idx" ON "app_comment_reports"("commentId");

-- CreateIndex
CREATE UNIQUE INDEX "app_comment_reports_commentId_userId_key" ON "app_comment_reports"("commentId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "press_cards_cardNo_key" ON "press_cards"("cardNo");

-- CreateIndex
CREATE UNIQUE INDEX "press_cards_token_key" ON "press_cards"("token");

-- CreateIndex
CREATE INDEX "press_cards_userId_idx" ON "press_cards"("userId");

-- CreateIndex
CREATE INDEX "video_optimizations_status_createdAt_idx" ON "video_optimizations"("status", "createdAt");

-- CreateIndex
CREATE INDEX "video_optimizations_contentId_createdAt_idx" ON "video_optimizations"("contentId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "channel_videos_publishedAt_idx" ON "channel_videos"("publishedAt" DESC);

-- CreateIndex
CREATE INDEX "channel_videos_isShort_publishedAt_idx" ON "channel_videos"("isShort", "publishedAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "competitor_channels_channelId_key" ON "competitor_channels"("channelId");

-- CreateIndex
CREATE INDEX "competitor_videos_publishedAt_idx" ON "competitor_videos"("publishedAt" DESC);

-- CreateIndex
CREATE INDEX "competitor_videos_velocity_idx" ON "competitor_videos"("velocity" DESC);

-- CreateIndex
CREATE INDEX "competitor_videos_topicKey_idx" ON "competitor_videos"("topicKey");

-- AddForeignKey
ALTER TABLE "user_categories" ADD CONSTRAINT "user_categories_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_categories" ADD CONSTRAINT "user_categories_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "categories" ADD CONSTRAINT "categories_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "category_tag_suggestions" ADD CONSTRAINT "category_tag_suggestions_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "category_tag_suggestions" ADD CONSTRAINT "category_tag_suggestions_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_categories" ADD CONSTRAINT "content_categories_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "contents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_categories" ADD CONSTRAINT "content_categories_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tag_aliases" ADD CONSTRAINT "tag_aliases_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media" ADD CONSTRAINT "media_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "epaper_ads" ADD CONSTRAINT "epaper_ads_editionId_fkey" FOREIGN KEY ("editionId") REFERENCES "epaper_editions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "epaper_pages" ADD CONSTRAINT "epaper_pages_editionId_fkey" FOREIGN KEY ("editionId") REFERENCES "epaper_editions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "epaper_comments" ADD CONSTRAINT "epaper_comments_editionId_fkey" FOREIGN KEY ("editionId") REFERENCES "epaper_editions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "epaper_comments" ADD CONSTRAINT "epaper_comments_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "epaper_pages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "epaper_comments" ADD CONSTRAINT "epaper_comments_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "epaper_edition_snapshots" ADD CONSTRAINT "epaper_edition_snapshots_editionId_fkey" FOREIGN KEY ("editionId") REFERENCES "epaper_editions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "epaper_edition_snapshots" ADD CONSTRAINT "epaper_edition_snapshots_snappedById_fkey" FOREIGN KEY ("snappedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_posts" ADD CONSTRAINT "social_posts_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "contents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "constituencies" ADD CONSTRAINT "constituencies_districtId_fkey" FOREIGN KEY ("districtId") REFERENCES "districts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "desks" ADD CONSTRAINT "desks_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "desks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "desks" ADD CONSTRAINT "desks_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "desks" ADD CONSTRAINT "desks_districtId_fkey" FOREIGN KEY ("districtId") REFERENCES "districts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "desks" ADD CONSTRAINT "desks_constituencyId_fkey" FOREIGN KEY ("constituencyId") REFERENCES "constituencies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mandals" ADD CONSTRAINT "mandals_constituencyId_fkey" FOREIGN KEY ("constituencyId") REFERENCES "constituencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "contents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "poll_options" ADD CONSTRAINT "poll_options_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "polls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "poll_votes" ADD CONSTRAINT "poll_votes_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "polls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "poll_votes" ADD CONSTRAINT "poll_votes_optionId_fkey" FOREIGN KEY ("optionId") REFERENCES "poll_options"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journalist_profiles" ADD CONSTRAINT "journalist_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_update_requests" ADD CONSTRAINT "profile_update_requests_journalistProfileId_fkey" FOREIGN KEY ("journalistProfileId") REFERENCES "journalist_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_update_requests" ADD CONSTRAINT "profile_update_requests_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contents" ADD CONSTRAINT "contents_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contents" ADD CONSTRAINT "contents_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contents" ADD CONSTRAINT "contents_deskId_fkey" FOREIGN KEY ("deskId") REFERENCES "desks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contents" ADD CONSTRAINT "contents_constituencyId_fkey" FOREIGN KEY ("constituencyId") REFERENCES "constituencies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contents" ADD CONSTRAINT "contents_assignedReviewerId_fkey" FOREIGN KEY ("assignedReviewerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_tags" ADD CONSTRAINT "content_tags_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "contents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_tags" ADD CONSTRAINT "content_tags_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_revisions" ADD CONSTRAINT "content_revisions_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "contents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_revisions" ADD CONSTRAINT "content_revisions_editedById_fkey" FOREIGN KEY ("editedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_payments" ADD CONSTRAINT "content_payments_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "contents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_payments" ADD CONSTRAINT "content_payments_journalistId_fkey" FOREIGN KEY ("journalistId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_payments" ADD CONSTRAINT "content_payments_configId_fkey" FOREIGN KEY ("configId") REFERENCES "payment_configs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "templates" ADD CONSTRAINT "templates_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "template_versions" ADD CONSTRAINT "template_versions_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "template_versions" ADD CONSTRAINT "template_versions_editedById_fkey" FOREIGN KEY ("editedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "template_assignments" ADD CONSTRAINT "template_assignments_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "composite_blocks" ADD CONSTRAINT "composite_blocks_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_versions" ADD CONSTRAINT "menu_versions_menuId_fkey" FOREIGN KEY ("menuId") REFERENCES "menus"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_versions" ADD CONSTRAINT "menu_versions_editedById_fkey" FOREIGN KEY ("editedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_locations" ADD CONSTRAINT "content_locations_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "contents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_live_blogs" ADD CONSTRAINT "content_live_blogs_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "contents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_mirrors" ADD CONSTRAINT "media_mirrors_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "contents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app_comments" ADD CONSTRAINT "app_comments_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "contents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app_comments" ADD CONSTRAINT "app_comments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "app_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app_comments" ADD CONSTRAINT "app_comments_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "app_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app_comment_likes" ADD CONSTRAINT "app_comment_likes_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "app_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app_comment_likes" ADD CONSTRAINT "app_comment_likes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "app_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app_comment_reports" ADD CONSTRAINT "app_comment_reports_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "app_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app_comment_reports" ADD CONSTRAINT "app_comment_reports_userId_fkey" FOREIGN KEY ("userId") REFERENCES "app_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "press_cards" ADD CONSTRAINT "press_cards_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "video_optimizations" ADD CONSTRAINT "video_optimizations_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "contents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "video_optimizations" ADD CONSTRAINT "video_optimizations_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competitor_videos" ADD CONSTRAINT "competitor_videos_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "competitor_channels"("channelId") ON DELETE CASCADE ON UPDATE CASCADE;

