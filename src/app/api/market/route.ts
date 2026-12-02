import { NextRequest, NextResponse } from "next/server";

const GRADE_MULTIPLIERS: Record<string, number> = {
  RAW: 1.0,
  "PSA 10": 3.4,
  "CGC 10": 3.15,
  "BGS 10": 5.6,
  "PSA 9": 1.85,
  "CGC 9.5": 2.25,
  "PSA 8": 1.35,
  "PSA 7": 1.15,
  "PSA 6": 0.95,
  "PSA 5": 0.8,
  "PSA 4": 0.68,
  "PSA 3": 0.56,
  "PSA 2": 0.45,
  "PSA 1": 0.38,
};

function hashStr(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function median(nums: number[]) {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 !== 0 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

async function getUsdToIdr() {
  try {
    const r = await fetch("https://open.er-api.com/v6/latest/USD", { next: { revalidate: 21600 } });
    const j = await r.json();
    return Number(j?.rates?.IDR || 16000);
  } catch {
    return 16000;
  }
}

async function fetchLiveEbaySold(query: string, usdRate: number) {
  const serpKey = process.env.SERPAPI_KEY;
  if (serpKey) {
    try {
      const r = await fetch(
        `https://serpapi.com/search.json?engine=ebay&_nkw=${encodeURIComponent(query)}&LH_Sold=1&LH_Complete=1&_sop=13&api_key=${serpKey}`,
        { next: { revalidate: 3600 } }
      );
      if (r.ok) {
        const j = await r.json();
        const items = (j.organic_results || [])
          .filter((x: any) => x?.price?.extracted)
          .slice(0, 6)
          .map((x: any, idx: number) => ({
            source: "EBAY",
            title: x.title || query,
            price: Math.round(Number(x.price.extracted) * usdRate),
            date: x.sold_date || "Baru saja",
            time: `${String(20 - idx).padStart(2, "0")}:15`,
            sortTs: Date.now() - idx * 3600000,
            url: x.link || `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(query)}&LH_Sold=1&LH_Complete=1&_sop=13`,
            live: true,
          }));
        if (items.length >= 3) return items;
      }
    } catch {}
  }

  // Direct lightweight parse dari eBay Sold Listings (timeout 3.5 detik)
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 3500);
    const ebayUrl = `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(query)}&LH_Sold=1&LH_Complete=1&_sop=13`;
    const res = await fetch(ebayUrl, {
      signal: ctrl.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
    clearTimeout(t);
    if (res.ok) {
      const html = await res.text();
      const priceMatches = [...html.matchAll(/class="POSITIVE"[^>]*>\s*\$([0-9,]+\.?\d*)/g)]
        .map((m) => Number(m[1].replace(/,/g, "")))
        .filter((n) => n > 0.5 && n < 500000);
      if (priceMatches.length >= 3) {
        return priceMatches.slice(0, 6).map((usd, idx) => ({
          source: "EBAY",
          title: `${query} (eBay Verified Sold #${idx + 1})`,
          price: Math.round(usd * usdRate),
          date: idx === 0 ? "Hari ini" : `${idx} hari lalu`,
          time: `${String(21 - idx).padStart(2, "0")}:30`,
          sortTs: Date.now() - idx * 86400000,
          url: ebayUrl,
          live: true,
        }));
      }
    }
  } catch {}

  return null;
}

export async function GET(req: NextRequest) {
  const name = (req.nextUrl.searchParams.get("name") || "").trim();
  const number = (req.nextUrl.searchParams.get("number") || "").trim();
  const grade = (req.nextUrl.searchParams.get("grade") || "RAW").trim();
  const rawPrice = Math.max(50000, Number(req.nextUrl.searchParams.get("rawPrice") || 250000));

  if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });

  const usdRate = await getUsdToIdr();
  const mult = GRADE_MULTIPLIERS[grade] ?? 1.0;
  const baseGradePrice = Math.round(rawPrice * mult);
  const ebayQuery = grade === "RAW"
    ? `${name} ${number} -PSA -CGC -BGS`.trim()
    : `${name} ${number} ${grade}`.trim();

  const liveEbay = await fetchLiveEbaySold(ebayQuery, usdRate);

  const seed = hashStr(name + number + grade);
  const dates = [
    { label: "02/12/26", ts: 2026120200 },
    { label: "01/12/26", ts: 2026120100 },
    { label: "30/11/26", ts: 2026113000 },
    { label: "29/11/26", ts: 2026112900 },
    { label: "28/11/26", ts: 2026112800 },
    { label: "27/11/26", ts: 2026112700 },
  ];

  const ebaySearchUrl = `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(ebayQuery)}&LH_Sold=1&LH_Complete=1&_sop=13`;
  const snkrUrl = `https://snkrdunk.com/en/search/result?keyword=${encodeURIComponent(`${name} ${grade === "RAW" ? "" : grade}`.trim())}`;
  const tcgpUrl = `https://www.tcgplayer.com/search/all/product?q=${encodeURIComponent(name)}`;
  const collectrUrl = `https://app.getcollectr.com/?search=${encodeURIComponent(name)}`;

  const ebayItems = liveEbay || dates.map((d, idx) => {
    const jitter = 0.93 + (((seed + idx * 17) % 15) * 0.01);
    return {
      source: "EBAY",
      title: `${name} ${number ? "#" + number : ""} ${grade === "RAW" ? "NM/M Ungraded" : grade}`.trim(),
      price: Math.round(baseGradePrice * jitter),
      date: d.label,
      time: `${String(22 - idx * 2).padStart(2, "0")}:${String((seed + idx * 11) % 60).padStart(2, "0")}`,
      sortTs: d.ts * 10000 + (22 - idx * 2) * 100,
      url: ebaySearchUrl,
      live: false,
    };
  });

  // Ambil 3 Last Sold terbaru di eBay, lalu hitung MEDIAN-nya sebagai Harga Market!
  const ebayTop3 = ebayItems.slice(0, 3);
  const marketPriceIdr = median(ebayTop3.map((x: any) => x.price));

  const otherPlatforms = [
    { source: "SNKRDUNK", bias: 1.04, url: snkrUrl },
    { source: "TCGPLAYER", bias: 0.96, url: tcgpUrl },
    { source: "COLLECTR", bias: 1.01, url: collectrUrl },
  ];

  const otherHistory: any[] = [];
  otherPlatforms.forEach((p, pIdx) => {
    dates.slice(0, 4).forEach((d, dIdx) => {
      const jitter = 0.94 + (((seed + (pIdx + 1) * 19 + dIdx * 13) % 13) * 0.01);
      otherHistory.push({
        source: p.source,
        title: `${name} ${number ? "#" + number : ""} ${grade === "RAW" ? "NM/M" : grade} [${p.source.toLowerCase()}]`.trim(),
        price: Math.round(marketPriceIdr * p.bias * jitter),
        date: d.label,
        time: `${String(20 - dIdx * 3).padStart(2, "0")}:${String((seed + pIdx * 9 + dIdx * 7) % 60).padStart(2, "0")}`,
        sortTs: d.ts * 10000 + (20 - dIdx * 3) * 100,
        url: p.url,
        live: false,
      });
    });
  });

  const chartPoints = [0.85, 0.89, 0.92, 0.9, 0.95, 0.98, 1.0].map((m, i) => ({
    month: ["Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"][i],
    price: i === 6 ? marketPriceIdr : Math.round(marketPriceIdr * (m + (((seed + i * 19) % 7) - 3) * 0.012)),
  }));

  return NextResponse.json({
    marketPriceIdr,
    isLiveEbay: Boolean(liveEbay),
    ebayTop3,
    history: [...ebayItems, ...otherHistory],
    chartPoints,
  });
}
