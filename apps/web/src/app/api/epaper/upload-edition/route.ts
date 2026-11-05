import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { requireAuth, isAuthError, apiError } from "@/lib/api-utils";
import { uploadBuffer, blobConfigured } from "@/lib/blob";

export const dynamic = "force-dynamic";

interface UploadPageInput {
  pageNumber: number;
  label?: string;
  imageUrl: string;
  pdfUrl?: string;
}

/**
 * POST /api/epaper/upload-edition
 * Allows publishers to directly upload/create an E-Paper Edition from print PDFs or page images.
 * Automatically marks the edition as "ready" and "PUBLISHED" for immediate live viewing on /epaper.
 */
export async function POST(req: NextRequest) {
  const session = await requireAuth(["ADMIN", "EDITOR"]);
  if (isAuthError(session)) return session;

  try {
    const contentType = req.headers.get("content-type") || "";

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
      if (pageFiles.length > 0 && blobConfigured()) {
        for (let i = 0; i < pageFiles.length; i++) {
          const file = pageFiles[i];
          const buf = Buffer.from(await file.arrayBuffer());
          const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
          const uploadedUrl = await uploadBuffer(buf, ext, file.type || "image/jpeg");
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
        } catch {}
      }
    }

    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return NextResponse.json(
        { error: "Valid date in YYYY-MM-DD format is required." },
        { status: 400 }
      );
    }

    if (pages.length === 0) {
      return NextResponse.json(
        { error: "At least one page image or PDF URL must be provided." },
        { status: 400 }
      );
    }

    const editionDate = new Date(`${dateStr}T00:00:00.000Z`);

    // Upsert EpaperEdition
    const edition = await prisma.epaperEdition.upsert({
      where: {
        date_edition: {
          date: editionDate,
          edition: editionKey,
        },
      },
      update: {
        title: title || `${dateStr} Edition`,
        pdfUrl: pdfUrl || pages[0]?.imageUrl || "",
        thumbnailUrl: pages[0]?.imageUrl || "",
        pageCount: pages.length,
        status: "ready",
        workflowState: "PUBLISHED",
        active: true,
      },
      create: {
        date: editionDate,
        edition: editionKey,
        title: title || `${dateStr} Edition`,
        pdfUrl: pdfUrl || pages[0]?.imageUrl || "",
        thumbnailUrl: pages[0]?.imageUrl || "",
        pageCount: pages.length,
        status: "ready",
        workflowState: "PUBLISHED",
        active: true,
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

    return NextResponse.json({
      success: true,
      message: `E-Paper edition (${pages.length} pages) published successfully!`,
      editionId: edition.id,
      date: dateStr,
      edition: editionKey,
      pageCount: pages.length,
      viewUrl: `/epaper?date=${dateStr}&edition=${editionKey}`,
    });
  } catch (err: any) {
    console.error("[Upload E-Paper Edition Error]:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to upload and publish e-paper edition." },
      { status: 500 }
    );
  }
}

