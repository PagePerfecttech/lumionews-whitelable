import Link from "next/link";
import Image from "next/image";
import { getVideos } from "@/lib/video-queries";
import { resolveRequestTenant } from "@/lib/request-tenant";
import { tenantPublicHref } from "@/lib/tenant-links";
import "@/styles/sidebar-shorts.css";

export async function SidebarShorts({ take = 3 }: { take?: number }) {
  const [reqTenant, shorts] = await Promise.all([
    resolveRequestTenant(),
    getVideos({ kind: "short", take }),
  ]);
  if (shorts.length === 0) return null;

  return (
    <aside className="sbs">
      <h3 className="sbs-head">
        <Link href={tenantPublicHref("/videos/shorts", reqTenant.pathPrefix)}>షార్ట్స్</Link>
      </h3>
      <ul className="sbs-list">
        {shorts.map((v) => (
          <li key={v.id}>
            <Link href={v.href} className="sbs-item">
              <span className="sbs-thumb">
                {v.thumbnail && (
                  <Image src={v.thumbnail} alt={v.title} fill sizes="72px" quality={55} className="sbs-img" />
                )}
                <span className="sbs-play" aria-hidden="true" />
              </span>
              <span className="sbs-title">{v.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}
