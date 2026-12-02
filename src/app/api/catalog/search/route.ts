import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

const FETCH_HEADERS = {
  "User-Agent": "TCGVaultApp/3.1 (https://tcgvault.vercel.app)",
  Accept: "application/json",
};

function isNumberToken(tok: string) {
  return /^#?\d+[a-z]?(\/\d+)?$/i.test(tok) || /^[a-z]{1,4}\d{1,3}-\d{2,4}$/i.test(tok);
}

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  const game = (req.nextUrl.searchParams.get("game") || "ALL").toUpperCase();
  const lang = (req.nextUrl.searchParams.get("lang") || "ALL").toUpperCase(); // ALL | EN | JP
  if (!q) return NextResponse.json({ results: [], total: 0 });

  const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
  const numberTokens = tokens.filter(isNumberToken).map((t) => t.replace(/^#/, ""));
  const textTokens = tokens.filter((t) => !isNumberToken(t));
  const firstWord = textTokens[0] || tokens[0] || q;
  const firstNum = numberTokens[0] || "";
  const isPureNumberSearch = textTokens.length === 0 && numberTokens.length > 0;

  const results: any[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: any) => {
    const itemLang = item.lang || (String(item.set || "").includes("(JP)") || item.categoryId === 85 ? "JP" : "EN");
    if (lang !== "ALL" && itemLang !== lang) return;
    const key = `${item.tcg}::${itemLang}::${(item.name || "").toLowerCase()}::${(item.set || "").toLowerCase()}::${(item.number || "").toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push({ ...item, lang: itemLang });
  };

  // 1. Cari di Database Supabase (mendukung multi-kata, angka/nomor kartu, EN & JP)
  try {
    const sb = getSupabaseAdmin();
    if (sb) {
      let query = sb
        .from("catalog_cards")
        .select("*")
        .order("market_price_idr", { ascending: false })
        .limit(200);

      if (game !== "ALL") query = query.eq("game", game);
      if (lang === "JP") query = query.eq("tcgcsv_category_id", 85);
      if (lang === "EN" && game === "POKEMON") query = query.eq("tcgcsv_category_id", 3);

      for (const tok of tokens) {
        const safeTok = tok.replace(/^#/, "").replace(/[,()]/g, "");
        if (safeTok) {
          query = query.or(`name.ilike.%${safeTok}%,set_name.ilike.%${safeTok}%,card_number.ilike.%${safeTok}%`);
        }
      }

      const { data } = await query;
      if (data && data.length > 0) {
        data.forEach((d: any) => {
          pushUnique({
            id: d.id,
            tcg: d.game === "ONE_PIECE" ? "One Piece" : d.game === "YUGIOH" ? "Yu-Gi-Oh!" : "Pokémon",
            lang: d.tcgcsv_category_id === 85 ? "JP" : "EN",
            name: d.name,
            set: d.set_name,
            number: d.card_number || "",
            rawPrice: Number(d.market_price_idr || 250000),
            imageUrl: d.image_url || "",
          });
        });
      }
    }
  } catch {}

  // 2. Live Multi-API Search paralel (EN + JP + pencarian nomor kartu/angka)
  if (results.length < 60) {
    const tasks: Promise<void>[] = [];

    if (game === "ALL" || game === "POKEMON") {
      // A. Pokémon TCG API v2 (mendukung search nama + angka nomor kartu!)
      if (lang === "ALL" || lang === "EN") {
        tasks.push((async () => {
          try {
            let apiQ = "";
            if (isPureNumberSearch) {
              const pureNum = firstNum.split("/")[0];
              apiQ = `number:${encodeURIComponent(pureNum)}*`;
            } else if (firstNum) {
              const pureNum = firstNum.split("/")[0];
              apiQ = `name:*${encodeURIComponent(firstWord)}* number:${encodeURIComponent(pureNum)}*`;
            } else {
              apiQ = `name:*${encodeURIComponent(firstWord)}*`;
            }
            const r1 = await fetch(`https://api.pokemontcg.io/v2/cards?q=${apiQ}&pageSize=100`, { headers: FETCH_HEADERS, next: { revalidate: 3600 } });
            if (!r1.ok) return;
            const j1 = await r1.json();
            (j1.data || []).forEach((c: any) => {
              const haystack = `${c.name} ${c.set?.name || ""} ${c.number || ""}/${c.set?.printedTotal || ""}`.toLowerCase();
              if (!tokens.every((t) => haystack.includes(t.replace(/^#/, "")))) return;
              const p = c.tcgplayer?.prices || {};
              const po = p.holofoil || p.reverseHolofoil || p.normal || (Object.values(p)[0] as any);
              const usd = Number(po?.market || po?.mid || 10);
              pushUnique({
                id: "pk-" + c.id,
                tcg: "Pokémon",
                lang: "EN",
                name: c.name,
                set: c.set?.name || "Pokémon TCG",
                number: c.number ? `${c.number}${c.set?.printedTotal ? "/" + c.set.printedTotal : ""}` : "",
                rawPrice: Math.max(50000, Math.round(usd * 16000)),
                imageUrl: c.images?.small || "",
              });
            });
          } catch {}
        })());
      }

      // B. TCGdex EN & JP (mendukung pencarian nama DAN localId/angka untuk kartu Jepang!)
      const dexLangs = lang === "JP" ? ["ja"] : lang === "EN" ? ["en"] : ["en", "ja"];
      for (const dl of dexLangs) {
        tasks.push((async () => {
          try {
            const urls: string[] = [];
            if (isPureNumberSearch) {
              const pureNum = firstNum.split("/")[0];
              urls.push(`https://api.tcgdex.net/v2/${dl}/cards?localId=${encodeURIComponent(pureNum)}`);
              urls.push(`https://api.tcgdex.net/v2/${dl}/cards?name=${encodeURIComponent(pureNum)}`);
            } else {
              urls.push(`https://api.tcgdex.net/v2/${dl}/cards?name=${encodeURIComponent(firstWord)}`);
              if (firstNum) {
                urls.push(`https://api.tcgdex.net/v2/${dl}/cards?localId=${encodeURIComponent(firstNum.split("/")[0])}`);
              }
            }
            const responses = await Promise.all(
              urls.map((u) => fetch(u, { headers: FETCH_HEADERS, next: { revalidate: 3600 } }).catch(() => null))
            );
            for (const r of responses) {
              if (!r || !r.ok) continue;
              const arr = await r.json();
              (Array.isArray(arr) ? arr : []).slice(0, 120).forEach((c: any) => {
                const setCode = (c.id || "").split("-")[0].toUpperCase();
                const haystack = `${c.name || ""} ${c.id || ""} ${setCode} ${c.localId || ""}`.toLowerCase();
                if (!tokens.every((t) => haystack.includes(t.replace(/^#/, "")))) return;
                pushUnique({
                  id: `pkx-${dl}-${c.id}`,
                  tcg: "Pokémon",
                  lang: dl === "ja" ? "JP" : "EN",
                  name: c.name,
                  set: `${setCode || "Pokémon TCG"}${dl === "ja" ? " (JP)" : ""}`,
                  number: c.localId || "",
                  rawPrice: 350000,
                  imageUrl: c.image ? `${c.image}/low.webp` : "",
                });
              });
            }
          } catch {}
        })());
      }
    }

    // C. Yu-Gi-Oh! (YGOPRODeck: nama + kode set)
    if (game === "ALL" || game === "YUGIOH") {
      tasks.push((async () => {
        try {
          const r = await fetch(`https://db.ygoprodeck.com/api/v7/cardinfo.php?fname=${encodeURIComponent(firstWord)}&num=100&offset=0`, { headers: FETCH_HEADERS, next: { revalidate: 3600 } });
          if (!r.ok) return;
          const j = await r.json();
          (j.data || []).forEach((c: any) => {
            const setCodes = (c.card_sets || []).map((s: any) => `${s.set_name} ${s.set_code}`).join(" ");
            const haystack = `${c.name} ${setCodes}`.toLowerCase();
            if (!tokens.every((t) => haystack.includes(t.replace(/^#/, "")))) return;
            const usd = Number(c.card_prices?.[0]?.tcgplayer_price || 5);
            pushUnique({
              id: "ygo-" + c.id,
              tcg: "Yu-Gi-Oh!",
              lang: "EN",
              name: c.name,
              set: c.card_sets?.[0]?.set_name || "Yu-Gi-Oh! TCG",
              number: c.card_sets?.[0]?.set_code || "",
              rawPrice: Math.max(50000, Math.round(usd * 16000)),
              imageUrl: c.card_images?.[0]?.image_url_small || "",
            });
          });
        } catch {}
      })());
    }

    // D. One Piece (OPTCGAPI: semua set, ST, promo — mendukung pencarian nama & kode OP05-119 / angka!)
    if (game === "ALL" || game === "ONE_PIECE") {
      tasks.push((async () => {
        try {
          const r = await fetch("https://optcgapi.com/api/allSetCards/", { headers: FETCH_HEADERS, next: { revalidate: 86400 } });
          if (!r.ok) return;
          const list = await r.json();
          (Array.isArray(list) ? list : []).forEach((c: any) => {
            const haystack = `${c.card_name || ""} ${c.set_name || ""} ${c.set_id || ""} ${c.card_set_id || ""}`.toLowerCase();
            if (!tokens.every((t) => haystack.includes(t.replace(/^#/, "")))) return;
            const usd = Number(c.market_price || c.inventory_price || 5);
            pushUnique({
              id: "op-" + (c.card_set_id || "") + "-" + (c.card_image_id || c.card_name),
              tcg: "One Piece",
              lang: "EN",
              name: c.card_name,
              set: c.set_name || c.set_id || "One Piece Card Game",
              number: c.card_set_id || "",
              rawPrice: Math.max(50000, Math.round(usd * 16000)),
              imageUrl: c.card_image || "",
            });
          });
        } catch {}
      })());
    }

    await Promise.allSettled(tasks);
  }

  return NextResponse.json({ results: results.slice(0, 200), total: results.length });
}
