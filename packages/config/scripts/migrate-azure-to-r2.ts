import { PrismaClient } from "@prisma/client";
import { uploadBufferToR2, getR2Config, isR2Configured } from "../src/storage";

const prisma = new PrismaClient();

interface MigrationStats {
  scanned: number;
  migrated: number;
  failed: number;
  skipped: number;
}

/**
 * Historical asset migrator: transfers legacy Azure Blob Storage images
 * (rayalaseemamedia.blob.core.windows.net) to tenant's Cloudflare R2 bucket.
 */
export async function migrateHistoricalAzureAssets(options: { dryRun?: boolean; limit?: number } = {}) {
  const { dryRun = false, limit = 50 } = options;

  if (!isR2Configured()) {
    throw new Error(
      "[Migration Error] Target Cloudflare R2 is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY."
    );
  }

  const r2Config = getR2Config()!;
  console.log(`Starting historical Azure Blob -> Cloudflare R2 migration (dryRun=${dryRun}, limit=${limit})...`);
  console.log(`Target R2 Bucket: ${r2Config.bucketName}`);
  console.log(`Target Public Base: ${r2Config.publicUrl}`);

  const stats: MigrationStats = { scanned: 0, migrated: 0, failed: 0, skipped: 0 };

  // 1. Scan contents with Azure Blob featured images
  const articles = await prisma.content.findMany({
    where: {
      featuredImage: { contains: ".blob.core.windows.net/" },
    },
    take: limit,
    select: { id: true, title: true, featuredImage: true },
  });

  console.log(`Found ${articles.length} article(s) with Azure Blob media.`);

  for (const article of articles) {
    stats.scanned++;
    const azureUrl = article.featuredImage;
    if (!azureUrl) continue;

    try {
      const urlObj = new URL(azureUrl);
      // Key is the pathname without the leading slash (e.g. "uploads/2026/08/sample.webp")
      const key = urlObj.pathname.replace(/^\/+/, "");

      console.log(`[Migrating] Article ${article.id}: ${azureUrl} -> key: ${key}`);

      if (dryRun) {
        stats.migrated++;
        continue;
      }

      // Download from Azure Blob (public read)
      const downloadRes = await fetch(azureUrl, { signal: AbortSignal.timeout(15000) });
      if (!downloadRes.ok) {
        console.warn(`  Failed to fetch ${azureUrl}: HTTP ${downloadRes.status}`);
        stats.failed++;
        continue;
      }

      const contentType = downloadRes.headers.get("content-type") || "image/jpeg";
      const buffer = Buffer.from(await downloadRes.arrayBuffer());

      // Upload to Cloudflare R2 preserving key structure
      const newR2Url = await uploadBufferToR2(buffer, key.split(".").pop() || "jpg", contentType, key);

      // Update database reference
      await prisma.content.update({
        where: { id: article.id },
        data: { featuredImage: newR2Url },
      });

      stats.migrated++;
      console.log(`  ✓ Updated DB record: ${newR2Url}`);
    } catch (err: any) {
      console.error(`  ✕ Error migrating ${azureUrl}:`, err.message || err);
      stats.failed++;
    }
  }

  console.log("\n================ MIGRATION SUMMARY ================");
  console.log(`Scanned:  ${stats.scanned}`);
  console.log(`Migrated: ${stats.migrated}`);
  console.log(`Failed:   ${stats.failed}`);
  console.log(`Skipped:  ${stats.skipped}`);
  console.log("===================================================");

  return stats;
}

if (import.meta.main || require.main === module) {
  const isDryRun = process.argv.includes("--dry-run");
  migrateHistoricalAzureAssets({ dryRun: isDryRun, limit: 100 })
    .catch(console.error)
    .finally(() => prisma.$disconnect());
}

