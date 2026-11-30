import fs from "fs/promises";
import path from "path";
import crypto from "crypto";

const SAFE_SEGMENT = /^[a-z0-9_-]+$/i;

export function getBrandingStorageRoot(): string {
  // Use process.cwd()/storage/branding so runtime uploads persist across Next.js builds
  return path.join(/*turbopackIgnore: true*/ process.cwd(), "storage", "branding");
}

export async function saveBrandingAssetToServer(opts: {
  buffer: Buffer;
  ext: string;
  tenantKey?: string | null;
  assetType?: string | null;
}): Promise<{ url: string; filePath: string }> {
  const safeTenant =
    opts.tenantKey && SAFE_SEGMENT.test(opts.tenantKey)
      ? opts.tenantKey.toLowerCase()
      : "platform";
  const safeType =
    opts.assetType && SAFE_SEGMENT.test(opts.assetType)
      ? opts.assetType.toLowerCase()
      : "brand";
  const safeExt = opts.ext.replace(/[^a-z0-9]/gi, "").toLowerCase() || "png";

  const dir = path.join(getBrandingStorageRoot(), safeTenant);
  await fs.mkdir(dir, { recursive: true });

  const fileName = `${safeType}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${safeExt}`;
  const fullPath = path.join(dir, fileName);
  await fs.writeFile(fullPath, opts.buffer);

  return {
    url: `/api/branding/${safeTenant}/${fileName}`,
    filePath: fullPath,
  };
}
