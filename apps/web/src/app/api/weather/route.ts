
import { getPatchstackProtection, screenPatchstackResponse } from "../../../patchstack.next";
import { NextResponse } from "next/server";
import { prisma } from "@rayalaseema/db";
import { resolveRequestTenant } from "@/lib/request-tenant";

const DEFAULT_DISTRICTS = [
  { name: "కర్నూలు", nameEn: "Kurnool", lat: 15.83, lon: 78.04, slug: "kurnool" },
  { name: "నంద్యాల", nameEn: "Nandyal", lat: 15.48, lon: 78.48, slug: "nandyal" },
  { name: "అనంతపురం", nameEn: "Anantapur", lat: 14.68, lon: 77.60, slug: "ananthapuramu" },
  { name: "శ్రీ సత్యసాయి", nameEn: "Sri Sathya Sai", lat: 14.46, lon: 77.34, slug: "sri-sathya-sai" },
  { name: "వై.యస్.ఆర్ కడప", nameEn: "YSR Kadapa", lat: 14.47, lon: 78.82, slug: "ysr-kadapa" },
  { name: "అన్నమయ్య", nameEn: "Annamayya", lat: 14.22, lon: 79.08, slug: "annamayya" },
  { name: "తిరుపతి", nameEn: "Tirupati", lat: 13.63, lon: 79.42, slug: "tirupati" },
  { name: "చిత్తూరు", nameEn: "Chittoor", lat: 13.22, lon: 79.10, slug: "chittoor" },
];

// Cache weather per tenant for 10 minutes
const tenantWeatherCache = new Map<string, { data: any; time: number }>();
const CACHE_TTL = 10 * 60 * 1000;

export async function GET(psRequest: Request) {
  // #region patchstack-next-route
  const psProtection = await getPatchstackProtection();
  const psBlocked = psProtection && await psProtection.fetchGuard()(psRequest);
  if (psBlocked) return psBlocked;
  // #endregion

  const reqTenant = await resolveRequestTenant();
  const cacheKey = reqTenant.tenantId || reqTenant.slug || "platform";
  const cached = tenantWeatherCache.get(cacheKey);
  if (cached && Date.now() - cached.time < CACHE_TTL) {
    return screenPatchstackResponse((NextResponse.json(cached.data)), psRequest, psProtection);
  }

  try {
    const dbDistricts = await prisma.district.findMany({
      where: { active: true, lat: { not: null }, lng: { not: null } },
      orderBy: { sortOrder: "asc" },
      select: { name: true, nameEn: true, slug: true, lat: true, lng: true },
      take: 12,
    }).catch(() => []);

    const districts = dbDistricts.length > 0
      ? dbDistricts.map((d) => ({ name: d.name, nameEn: d.nameEn, slug: d.slug, lat: d.lat!, lon: d.lng! }))
      : DEFAULT_DISTRICTS;
    const results = await Promise.all(
      districts.map(async (d) => {
        const res = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${d.lat}&longitude=${d.lon}&current=temperature_2m,weather_code,relative_humidity_2m,wind_speed_10m,uv_index&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=Asia/Kolkata&forecast_days=7`,
          { next: { revalidate: 600 } }
        );
        const data = await res.json();
        return {
          name: d.name,
          nameEn: d.nameEn,
          slug: d.slug,
          current: {
            temp: Math.round(data.current.temperature_2m),
            weatherCode: data.current.weather_code,
            humidity: data.current.relative_humidity_2m,
            windSpeed: Math.round(data.current.wind_speed_10m),
            uvIndex: Math.round(data.current.uv_index || 0),
          },
          daily: {
            tempMax: data.daily.temperature_2m_max.map((t: number) => Math.round(t)),
            tempMin: data.daily.temperature_2m_min.map((t: number) => Math.round(t)),
            precipitation: data.daily.precipitation_sum,
          },
        };
      })
    );

    const payload = { districts: results, updatedAt: new Date().toISOString() };
    tenantWeatherCache.set(cacheKey, { data: payload, time: Date.now() });

    return screenPatchstackResponse((NextResponse.json(payload, {
      headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=300" },
    })), psRequest, psProtection);
  } catch (err: any) {
    // Return stale cache if available
    if (cached) return screenPatchstackResponse((NextResponse.json(cached.data)), psRequest, psProtection);
    return screenPatchstackResponse((NextResponse.json({ error: "Weather unavailable" }, { status: 500 })), psRequest, psProtection);
  }
}
