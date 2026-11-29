// Page Builder (Spec #2) - top-level renderer for a URL path.
//
// Looks up the winning Template via the assignment table (priority DESC +
// pattern-length DESC tie-break), validates the stored layout JSON with the
// shared Zod schema, and renders each block via BlockRenderer.
//
// `?draft=1` query - when present, the iframe preview route (E1) uses the
// template's draftLayout instead of the published layout. The public entry
// points never set this.

import "@/styles/template-renderer.css";
import { Suspense } from "react";
import { headers } from "next/headers";
import { prisma, layoutSchema, resolveAssignment, runWithTenant } from "@rayalaseema/db";
import type { PageContext } from "./types";
import { BlockRenderer, type CompositeMap } from "./block-renderer";
import type { Block } from "@rayalaseema/db";
import { getPresetHomepageLayout } from "@/lib/preset-layouts";

// Cheap composite map: one query that grabs everything referenced (or
// likely to be referenced) by the rendered template. We pull all
// composites unconditionally - the row count is small (curated by
// editors, not bulk-imported), so a single query beats N round-trips
// for individual Composite blocks.
async function fetchComposites(): Promise<CompositeMap> {
  const map: CompositeMap = new Map();
  try {
    const rows = await prisma.compositeBlock.findMany({
      select: { id: true, slug: true, name: true, blocks: true },
    });
    for (const r of rows) map.set(r.id, r);
  } catch (err) {
    console.error("[TemplateRenderer] fetchComposites error:", err);
  }
  return map;
}

function deriveCategorySlug(urlPath: string): string | undefined {
  const m = urlPath.match(/^\/category\/([^/]+)\/?$/);
  return m ? m[1] : undefined;
}

async function resolveTemplate(urlPath: string) {
  try {
    const rows = await prisma.templateAssignment.findMany({
      where: { active: true, template: { isPublished: true } },
      include: { template: true },
    });
    const winner = resolveAssignment(
      rows.map((r) => ({
        pattern: r.pattern,
        priority: r.priority,
        active: r.active,
        template: { isPublished: r.template.isPublished },
        _row: r,
      })),
      urlPath,
    );
    return (winner as { _row: typeof rows[number] } | null)?._row.template ?? null;
  } catch (err) {
    console.error("[TemplateRenderer] resolveTemplate error:", err);
    return null;
  }
}

export function EmptyTemplate({ urlPath }: { urlPath: string }) {
  return (
    <div
      style={{
        padding: "80px 16px",
        textAlign: "center",
        background: "#fff",
        border: "1px solid #eee",
        borderRadius: 8,
        margin: "24px auto",
        maxWidth: 720,
      }}
    >
      <h2 style={{ fontSize: 22, fontWeight: 700, color: "#111", marginBottom: 8 }}>
        Layout coming soon…
      </h2>
      <p style={{ fontSize: 13, color: "#666" }}>
        No template assigned to <code>{urlPath}</code>.
      </p>
    </div>
  );
}

interface TemplateRendererProps {
  urlPath: string;
  ctx?: Partial<Omit<PageContext, "urlPath">>;
  // Optional override - when supplied the renderer skips assignment lookup
  // and renders this template directly. Used by the editor preview route.
  templateOverride?: { layout: unknown; draftLayout?: unknown } | null;
  draft?: boolean;
}

export async function TemplateRenderer({
  urlPath,
  ctx,
  templateOverride,
  draft = false,
}: TemplateRendererProps) {
  const tpl = templateOverride ?? (await resolveTemplate(urlPath));
  let rawLayout: unknown = null;

  if (urlPath === "/" && !draft && !templateOverride) {
    // When rendering the public homepage, resolve the layout preset configured in Settings:
    const configRows = await prisma.siteConfig.findMany({
      where: { key: { in: ["homepage_layout", "theme_template"] } },
    }).catch(() => []);
    const configMap = Object.fromEntries(configRows.map((r) => [r.key, r.value]));
    const activePreset = (configMap["homepage_layout"] || configMap["theme_template"] || "broadsheet").toLowerCase().trim();

    // If a custom template is assigned and activePreset is explicitly "custom" (or a non-default custom template is assigned to /), let the DB template win.
    // Otherwise, render the active preset layout chosen in Settings (broadsheet, digital_first, video_hub, magazine, hyperlocal).
    if (activePreset === "custom" && tpl) {
      rawLayout = tpl.layout;
    } else if (tpl && (tpl as any).slug !== "default-homepage") {
      rawLayout = tpl.layout;
    } else if (activePreset && activePreset !== "custom") {
      rawLayout = getPresetHomepageLayout(activePreset);
    } else if (tpl) {
      rawLayout = tpl.layout;
    } else {
      rawLayout = getPresetHomepageLayout("broadsheet");
    }
  } else if (tpl) {
    rawLayout = draft && tpl.draftLayout ? tpl.draftLayout : tpl.layout;
  } else if (urlPath === "/") {
    const configRow = await prisma.siteConfig.findFirst({
      where: { key: { in: ["homepage_layout", "theme_template"] } },
    }).catch(() => null);
    const theme = configRow?.value || "broadsheet";
    rawLayout = getPresetHomepageLayout(theme);
  } else {
    return <EmptyTemplate urlPath={urlPath} />;
  }

  const parsed = layoutSchema.safeParse(rawLayout);
  if (!parsed.success) {
    return <EmptyTemplate urlPath={urlPath} />;
  }

  const pageCtx: PageContext = {
    urlPath,
    categorySlug: ctx?.categorySlug ?? deriveCategorySlug(urlPath),
  };

  // Only pay the composite query when the layout actually references one.
  const needsComposites = parsed.data.blocks.some((b) => b.type === "Composite");
  const composites = needsComposites ? await fetchComposites() : undefined;

  // Stream blocks via <Suspense> instead of awaiting them all in a
  // Promise.all then flushing in one go. Each block becomes an async
  // RSC the runtime can flush independently: AboveFold (the LCP) ships
  // out the door as soon as its fetcher resolves, while heavier blocks
  // (SectionBand / CinemaBand fetching dozens of articles) finish in
  // the background and arrive on the wire later. PSI's "Maximum
  // critical path latency" was bound by the slowest single block;
  // streaming unbinds it.
  // Resolve active tenantId once so every streamed block fetcher runs inside runWithTenant
  let tenantId: string | null = null;
  try {
    const slug = (await headers()).get("x-tenant-slug");
    if (slug) {
      const t = await prisma.tenant.findUnique({ where: { slug }, select: { id: true } });
      tenantId = t?.id ?? null;
    }
  } catch {}

  return (
    <>
      {parsed.data.blocks.map((block) => (
        <Suspense key={block.id} fallback={null}>
          <SafeBlock block={block} ctx={pageCtx} composites={composites} preview={draft} tenantId={tenantId} />
        </Suspense>
      ))}
    </>
  );
}

// Per-block error boundary: a crashing fetcher inside the Suspense
// must not bubble up and break the whole page render. Mirrors the
// previous try/catch in the awaited loop.
async function SafeBlock({
  block,
  ctx,
  composites,
  preview,
  tenantId,
}: {
  block: Block;
  ctx: PageContext;
  composites?: CompositeMap;
  preview: boolean;
  tenantId: string | null;
}) {
  try {
    const el = await (tenantId
      ? runWithTenant(tenantId, () => BlockRenderer({ block, ctx, composites, preview }))
      : BlockRenderer({ block, ctx, composites, preview }));
    return <div>{el}</div>;
  } catch (err) {
    console.error(`[TemplateRenderer] block ${block.id} (${block.type}) crashed:`, err);
    return null;
  }
}
