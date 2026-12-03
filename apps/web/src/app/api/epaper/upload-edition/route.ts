
import { getPatchstackProtection, screenPatchstackResponse } from "../../../../patchstack.next";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { uploadBuffer, blobConfigured, resolveTenantStorageOverrides } from "@/lib/blob";
import { isFeatureAllowed } from "@/lib/saas-license";

export const dynamic = "force-dynamic";

interface UploadPageInput {
    pageNumber: number;
    label?: string;
    imageUrl: string;
    pdfUrl?: string;
}

/**
 * Verify file magic bytes to prevent MIME type spoofing
 */
function verifyMagicBytes(buffer: Buffer, ext: string): boolean {
    const magic = buffer.slice(0, 4);

    const checks: Record<string, (m: Buffer) => boolean> = {
        jpg: (m) => m[0] === 0xFF && m[1] === 0xD8 && m[2] === 0xFF,
        jpeg: (m) => m[0] === 0xFF && m[1] === 0xD8 && m[2] === 0xFF,
        png: (m) => m[0] === 0x89 && m[1] === 0x50 && m[2] === 0x4E && m[3] === 0x47,
        webp: (m) => m[0] === 0x52 && m[1] === 0x49 && m[2] === 0x46 && m[3] === 0x46,
        pdf: (m) => m[0] === 0x25 && m[1] === 0x50 && m[2] === 0x44 && m[3] === 0x46, // %PDF
    };

    const checker = checks[ext];
    return checker ? checker(magic) : true; // If no checker, assume valid
}

/**
 * POST /api/epaper/upload-edition
 * Allows publishers to directly upload/create an E-Paper Edition from print PDFs or page images.
 * Automatically marks the edition as "ready" and "PUBLISHED" for immediate live viewing on /epaper.
 */
export async function POST(req: NextRequest) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(req);
  if (psBlocked) return psBlocked;
  // #endregion

    const session = await requireAuth(["ADMIN", "EDITOR"]);
    if (isAuthError(session)) return screenPatchstackResponse((session), req, psProtection);

    const headerTenantSlug = req.headers.get("x-tenant-slug");
    const userTenantId = (session.user as any).tenantId as string | undefined;
    let resolvedFeatureSlug = headerTenantSlug || undefined;
    if (!resolvedFeatureSlug && userTenantId) {
        const tRow = await prisma.tenant.findUnique({ where: { id: userTenantId }, select: { slug: true } }).catch(() => null);
        resolvedFeatureSlug = tRow?.slug;
    }

    const isEpaperAllowed = await isFeatureAllowed("enableEpaper", resolvedFeatureSlug);
    if (!isEpaperAllowed) {
        return screenPatchstackResponse((NextResponse.json(
            {
                success: false,
                error: "Digital ePaper publishing is not enabled on your current subscription plan. Upgrade to Website Pro (₹599/mo).",
                code: "FEATURE_LOCKED",
            },
            { status: 403 }
        )), req, psProtection);
    }

    try {
        const contentType = req.headers.get("content-type") || "";

        const tenantSlug = headerTenantSlug;
        const tenantOverrides = await resolveTenantStorageOverrides(userTenantId || tenantSlug);

        let dateStr = "";
        let editionKey = "main";
        let title = "";
        let pdfUrl = "";
        let pages: UploadPageInput[] = [];

        if (contentType.includes("application/json")) {
            const body = await req.json();
            dateStr = body.date;
            editionKey = body.edition || "main";
            title = body.title || "";
            pdfUrl = body.pdfUrl || "";
            pages = Array.isArray(body.pages) ? body.pages : [];
        } else if (contentType.includes("multipart/form-data")) {
            const formData = await req.formData();
            dateStr = (formData.get("date") as string) || "";
            editionKey = (formData.get("edition") as string) || "main";
            title = (formData.get("title") as string) || "";
            pdfUrl = (formData.get("pdfUrl") as string) || "";

            // Check if page files were attached
            const pageFiles = formData.getAll("pageFiles") as File[];
            if (pageFiles.length > 0 && (blobConfigured() || !!tenantOverrides)) {
                const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
                const ALLOWED_EXT = new Set(["jpg", "jpeg", "png", "webp", "pdf"]);
                const MAX_PAGE_SIZE = 25 * 1024 * 1024; // 25MB per page

                for (let i = 0; i < pageFiles.length; i++) {
                    const file = pageFiles[i];
                    if (file.size > MAX_PAGE_SIZE) {
                        return screenPatchstackResponse((NextResponse.json(
                            { error: `Page file ${file.name} exceeds max allowed size of 25MB` },
                            { status: 400 }
                        )), req, psProtection);
                    }
                    const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
                    if (!ALLOWED_EXT.has(ext)) {
                        return screenPatchstackResponse((NextResponse.json(
                            { error: `File type .${ext} is not allowed. Only JPEG, PNG, WebP, and PDF are supported.` },
                            { status: 400 }
                        )), req, psProtection);
                    }
                    if (file.type && !ALLOWED_MIME.has(file.type)) {
                        return screenPatchstackResponse((NextResponse.json(
                            { error: `Invalid MIME type ${file.type} for file ${file.name}.` },
                            { status: 400 }
                        )), req, psProtection);
                    }

                    const buf = Buffer.from(await file.arrayBuffer());

                    // Verify magic bytes to prevent MIME spoofing
                    if (!verifyMagicBytes(buf, ext)) {
                        return screenPatchstackResponse((NextResponse.json(
                            { error: `File signature mismatch for ${file.name}. The file extension (${ext}) does not match its actual content. Possible file spoofing detected.` },
                            { status: 400 }
                        )), req, psProtection);
                    }

                    const uploadedUrl = await uploadBuffer(buf, ext, file.type || "image/jpeg", tenantOverrides);
                    pages.push({
                        pageNumber: i + 1,
                        label: `పేజీ ${i + 1}`,
                        imageUrl: uploadedUrl,
                    });
                }
            }

            // Check if a raw JSON pages string was also provided
            const rawPagesJson = formData.get("pages") as string;
            if (rawPagesJson && pages.length === 0) {
                try {
                    pages = JSON.parse(rawPagesJson);
                } catch { }
            }
        }

        if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
            return screenPatchstackResponse((NextResponse.json(
                { error: "Valid date in YYYY-MM-DD format is required." },
                { status: 400 }
            )), req, psProtection);
        }

        if (pages.length === 0) {
            return screenPatchstackResponse((NextResponse.json(
                { error: "At least one page image or PDF URL must be provided." },
                { status: 400 }
            )), req, psProtection);
        }

        const editionDate = new Date(`${dateStr}T00:00:00.000Z`);

        // Resolve tenant assignment preferring authenticated session tenantId
        let resolvedTenantId: string | null = userTenantId || null;
        let namespacedEditionKey = editionKey;

    if (resolvedTenantId || tenantSlug) {
        const tenant = resolvedTenantId
            ? await prisma.tenant.findUnique({ where: { id: resolvedTenantId }, select: { id: true, slug: true } }).catch(() => null)
            : tenantSlug
                ? await prisma.tenant.findUnique({ where: { slug: tenantSlug }, select: { id: true, slug: true } }).catch(() => null)
                : null;

        if (tenant) {
            resolvedTenantId = tenant.id;
            if (!editionKey.startsWith(`${tenant.slug}_`)) {
                namespacedEditionKey = `${tenant.slug}_${editionKey}`;
            }
        }
    }

        // Upsert EpaperEdition scoped to tenantId
        const existingEd = await prisma.epaperEdition.findFirst({
            where: {
                date: editionDate,
                edition: namespacedEditionKey,
                tenantId: resolvedTenantId,
            },
            select: { id: true },
        });
        const edition = existingEd
            ? await prisma.epaperEdition.update({
                where: { id: existingEd.id },
                data: {
                    title: title || `${dateStr} Edition`,
                    pdfUrl: pdfUrl || pages[0]?.imageUrl || "",
                    thumbnailUrl: pages[0]?.imageUrl || "",
                    pageCount: pages.length,
                    status: "ready",
                    workflowState: "PUBLISHED",
                    active: true,
                    tenantId: resolvedTenantId,
                },
            })
            : await prisma.epaperEdition.create({
                data: {
                    date: editionDate,
                    edition: namespacedEditionKey,
                    title: title || `${dateStr} Edition`,
                    pdfUrl: pdfUrl || pages[0]?.imageUrl || "",
                    thumbnailUrl: pages[0]?.imageUrl || "",
                    pageCount: pages.length,
                    status: "ready",
                    workflowState: "PUBLISHED",
                    active: true,
                    tenantId: resolvedTenantId,
                },
            });

    // Delete existing pages for this edition to allow clean re-upload
    await prisma.epaperPage.deleteMany({
        where: { editionId: edition.id },
    });

    // Insert new pages
    for (let idx = 0; idx < pages.length; idx++) {
        const p = pages[idx];
        const pageNum = p.pageNumber || idx + 1;
        await prisma.epaperPage.create({
            data: {
                editionId: edition.id,
                pageNumber: pageNum,
                label: p.label || `పేజీ ${pageNum}`,
                imageUrl: p.imageUrl,
                pdfUrl: p.pdfUrl || pdfUrl || null,
                layout: { coordSystem: "grid-v1", blocks: [] },
                hotspots: [],
            },
        });
    }

    return screenPatchstackResponse((NextResponse.json({
        success: true,
        message: `E-Paper edition (${pages.length} pages) published successfully!`,
        editionId: edition.id,
        date: dateStr,
        edition: editionKey,
        pageCount: pages.length,
        viewUrl: `/epaper?date=${dateStr}&edition=${editionKey}`,
    })), req, psProtection);
} catch (err: any) {
    console.error("[Upload E-Paper Edition Error]:", err);
    return screenPatchstackResponse((NextResponse.json(
        { error: err?.message || "Failed to upload and publish e-paper edition." },
        { status: 500 }
    )), req, psProtection);
}
}

