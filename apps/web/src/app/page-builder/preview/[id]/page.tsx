// Page Builder (Spec #2) - public iframe preview route for the admin
// editor. apps/admin loads this URL inside the canvas iframe with
// ?draft=1 so the operator sees the in-progress draftLayout (falling
// back to the published layout when no draft exists). The page emits
// `data-block-id` attributes on each rendered block so the editor can
// draw insertion lines + selection outlines via postMessage.
//
// Polish in H1 (#171): hide the global chrome (WhatsApp float / cookie
// banner) when this page renders inside the editor frame.

import "@/styles/route-page-builder-preview-id-page.css";
import { prisma } from "@rayalaseema/db";
import { TemplateRenderer } from "@/components/blocks/template-renderer";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { resolveRequestTenant, getTenantContentWhere } from "@/lib/request-tenant";

export const dynamic = "force-dynamic";

export default async function PreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ draft?: string; url?: string }>;
}) {
  const [{ id }, sp, reqTenant] = await Promise.all([params, searchParams, resolveRequestTenant()]);
  const draft = sp.draft === "1" || sp.draft === "true";

  const tpl = await prisma.template.findFirst({
    where: { id, ...getTenantContentWhere(reqTenant) },
    select: { id: true, name: true, layout: true, draftLayout: true },
  });
  if (!tpl) return notFound();

  // Default URL context = "/" - the editor can override (E5+) via the
  // ?url= query so the operator can preview a category template against
  // a real category slug.
  const urlPath = sp.url || "/";

  return (
    <div data-pb-preview style={{ maxWidth: 1280, margin: "0 auto", padding: "8px" }}>
      <Suspense fallback={<div style={{ padding: 40, color: "#9ca3af" }}>Loading preview…</div>}>
        <TemplateRenderer
          urlPath={urlPath}
          templateOverride={{ layout: tpl.layout, draftLayout: tpl.draftLayout }}
          draft={draft}
        />
      </Suspense>
      {/* Editor ↔ preview postMessage bridge (E3 #165).
          - up:    page-builder:ready / page-builder:select / page-builder:blocks
          - down:  page-builder:highlight / page-builder:scroll-to */}
      <script
        dangerouslySetInnerHTML={{
          __html: `
            (function () {
              var ALLOWED_ORIGINS = ${JSON.stringify(
                Array.from(
                  new Set(
                    [process.env.ADMIN_URL, process.env.NEXT_PUBLIC_ADMIN_URL, "http://localhost:3001"]
                      .filter(Boolean)
                      .map((u) => {
                        try { return new URL(String(u)).origin; } catch { return ""; }
                      })
                      .filter(Boolean)
                  )
                )
              )};
              var PARENT_ORIGIN = (document.referrer && (function(){ try { return new URL(document.referrer).origin; } catch { return ""; } })()) || window.location.origin;
              var SAFE_PARENT_ORIGIN = (ALLOWED_ORIGINS.indexOf(PARENT_ORIGIN) !== -1 || PARENT_ORIGIN === window.location.origin) ? PARENT_ORIGIN : window.location.origin;
              function isValidBlockId(id) { return typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id); }
              var HL_ID = '__pb_highlight__';
              function clearHl() {
                document.querySelectorAll('[data-block-id]').forEach(function (el) {
                  el.style.outline = '';
                  el.style.outlineOffset = '';
                });
              }
              function highlight(id) {
                clearHl();
                if (!isValidBlockId(id)) return;
                var el = document.querySelector('[data-block-id="' + id + '"]');
                if (!el) return;
                el.style.outline = '2px solid #FF2C2C';
                el.style.outlineOffset = '2px';
              }
              function reportBlocks() {
                var ids = Array.prototype.map.call(
                  document.querySelectorAll('[data-block-id]'),
                  function (el) { return el.getAttribute('data-block-id'); }
                );
                window.parent && window.parent.postMessage(
                  { type: 'page-builder:blocks', ids: ids },
                  SAFE_PARENT_ORIGIN
                );
              }

              document.addEventListener('click', function (e) {
                var t = e.target;
                while (t && t !== document.body && !t.getAttribute('data-block-id')) {
                  t = t.parentElement;
                }
                if (!t || !t.getAttribute) return;
                var id = t.getAttribute('data-block-id');
                if (!isValidBlockId(id)) return;
                e.preventDefault();
                e.stopPropagation();
                window.parent && window.parent.postMessage(
                  { type: 'page-builder:select', blockId: id },
                  SAFE_PARENT_ORIGIN
                );
                highlight(id);
              }, true);

              window.addEventListener('message', function (ev) {
                if (ev.origin !== window.location.origin && ALLOWED_ORIGINS.indexOf(ev.origin) === -1) return;
                var d = ev.data || {};
                if (d.type === 'page-builder:highlight') highlight(d.blockId);
                if (d.type === 'page-builder:scroll-to' && isValidBlockId(d.blockId)) {
                  var el = document.querySelector('[data-block-id="' + d.blockId + '"]');
                  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  highlight(d.blockId);
                }
              });

              window.parent && window.parent.postMessage({ type: 'page-builder:ready' }, SAFE_PARENT_ORIGIN);
              reportBlocks();
            })();
          `,
        }}
      />
    </div>
  );
}
