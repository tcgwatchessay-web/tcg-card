import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const USD_TO_IDR = 16200;

export interface CatalogCard {
  id: string;
  name: string;
  game: "pokemon" | "onepiece" | "yugioh";
  tcg: "Pokémon" | "One Piece" | "Yu-Gi-Oh!";
  language: "EN" | "JP";
  lang: "EN" | "JP";
  set_name: string;
  set: string;
  card_number: string;
  number: string;
  rarity?: string;
  image_url: string;
  imageUrl: string;
  market_price_usd: number;
  rawPrice: number;
  source?: string;
}

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

function normalizeText(str: string): string {
  return (str || "").toLowerCase().trim();
}

function normalizeGameParam(raw: string): "all" | "pokemon" | "onepiece" | "yugioh" {
  const g = normalizeText(raw).replace(/[^a-z]/g, "");
  if (g.includes("onepiece")) return "onepiece";
  if (g.includes("yugioh")) return "yugioh";
  if (g.includes("pokemon")) return "pokemon";
  return "all";
}

function gameToTcgLabel(game: "pokemon" | "onepiece" | "yugioh"): "Pokémon" | "One Piece" | "Yu-Gi-Oh!" {
  if (game === "onepiece") return "One Piece";
  if (game === "yugioh") return "Yu-Gi-Oh!";
  return "Pokémon";
}

function looksLikeJapanese(str: string): boolean {
  return /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(str);
}

function makeCard(params: {
  id: string;
  name: string;
  game: "pokemon" | "onepiece" | "yugioh";
  language: "EN" | "JP";
  set_name: string;
  card_number: string;
  rarity?: string;
  image_url: string;
  market_price_usd: number;
  raw_price_idr?: number;
  source?: string;
}): CatalogCard {
  const usd = Number((params.market_price_usd || 0).toFixed(2));
  const idr =
    params.raw_price_idr && params.raw_price_idr > 0
      ? Math.round(params.raw_price_idr)
      : Math.round(usd * USD_TO_IDR);

  return {
    id: params.id,
    name: params.name,
    game: params.game,
    tcg: gameToTcgLabel(params.game),
    language: params.language,
    lang: params.language,
    set_name: params.set_name || "Unknown Set",
    set: params.set_name || "Unknown Set",
    card_number: params.card_number || "",
    number: params.card_number || "",
    rarity: params.rarity || "",
    image_url: params.image_url || "",
    imageUrl: params.image_url || "",
    market_price_usd: usd,
    rawPrice: idr,
    source: params.source,
  };
}

function matchesAllTokens(card: CatalogCard, tokens: string[]): boolean {
  const haystack = normalizeText(
    `${card.name} ${card.set_name} ${card.card_number} ${card.game} ${card.tcg} ${card.language}`
  );
  const compactNumber = normalizeText(card.card_number).replace(/[^a-z0-9]/g, "");
  return tokens.every((t) => {
    if (haystack.includes(t)) return true;
    const cleanT = t.replace(/[^a-z0-9]/g, "");
    if (cleanT && compactNumber.includes(cleanT)) return true;
    return false;
  });
}

async function searchSupabase(
  q: string,
  game: string,
  lang: string
): Promise<CatalogCard[]> {
  const supabase = getSupabase();
  if (!supabase) return [];

  try {
    const tokens = normalizeText(q)
      .split(/\s+/)
      .filter((t) => t.length > 0);
    if (tokens.length === 0) return [];

    let query = supabase.from("catalog_cards").select("*").limit(200);

    if (game && game !== "all") {
      query = query.ilike("game", `%${game}%`);
    }

    const primary = tokens[0].replace(/[%_,()]/g, "");
    if (primary) {
      query = query.or(
        `name.ilike.%${primary}%,set_name.ilike.%${primary}%,card_number.ilike.%${primary}%`
      );
    }

    const { data, error } = await query;
    if (error || !data) return [];

    const mapped: CatalogCard[] = data.map((row: Record<string, unknown>) => {
      const rawGame = normalizeText(String(row.game || row.tcg || "pokemon"));
      const normalizedGame: "pokemon" | "onepiece" | "yugioh" =
        rawGame.includes("one")
          ? "onepiece"
          : rawGame.includes("yu")
          ? "yugioh"
          : "pokemon";

      const rawName = String(row.name || "");
      const rawSet = String(row.set_name || row.set || "");
      const rawLang = String(row.language || row.lang || "").toUpperCase();
      const detectedLang: "EN" | "JP" =
        rawLang === "JP" ||
        rawLang === "JA" ||
        looksLikeJapanese(rawName) ||
        normalizeText(rawSet).includes("japanese") ||
        normalizeText(rawSet).includes("(jp)") ||
        normalizeText(String(row.id || "")).includes("-jp")
          ? "JP"
          : "EN";

      const priceIdr = Number(row.market_price_idr || row.raw_price || row.rawPrice || 0);
      const priceUsd =
        Number(row.market_price_usd) ||
        (priceIdr > 0 ? priceIdr / USD_TO_IDR : 0) ||
        0;

      return makeCard({
        id: String(row.id || `${normalizedGame}-${rawName}-${row.card_number}`),
        name: rawName,
        game: normalizedGame,
        language: detectedLang,
        set_name: rawSet || "Unknown Set",
        card_number: String(row.card_number || row.number || ""),
        rarity: String(row.rarity || ""),
        image_url: String(row.image_url || row.imageUrl || ""),
        market_price_usd: priceUsd,
        raw_price_idr: priceIdr,
        source: "supabase",
      });
    });

    return mapped.filter((c) => {
      if (lang && lang !== "all" && c.language !== lang.toUpperCase()) {
        return false;
      }
      return matchesAllTokens(c, tokens);
    });
  } catch {
    return [];
  }
}

async function searchTCGdex(
  q: string,
  langCode: "en" | "ja"
): Promise<CatalogCard[]> {
  try {
    const trimmed = q.trim();
    const isNumberQuery = /^[0-9]+(\/[0-9]+)?$/.test(trimmed);
    const localNum = trimmed.split("/")[0].replace(/^0+/, "") || trimmed;

    const endpoints: string[] = [];
    if (isNumberQuery) {
      endpoints.push(
        `https://api.tcgdex.net/v2/${langCode}/cards?localId=${encodeURIComponent(trimmed)}`,
        `https://api.tcgdex.net/v2/${langCode}/cards?localId=${encodeURIComponent(localNum)}`
      );
      if (localNum.length < 3) {
        endpoints.push(
          `https://api.tcgdex.net/v2/${langCode}/cards?localId=${encodeURIComponent(localNum.padStart(3, "0"))}`
        );
      }
    } else {
      const tokens = trimmed.split(/\s+/);
      const namePart = tokens.filter((t) => !/^[0-9]+(\/[0-9]+)?$/.test(t)).join(" ");
      const numPart = tokens.find((t) => /^[0-9]+(\/[0-9]+)?$/.test(t));

      if (namePart) {
        endpoints.push(
          `https://api.tcgdex.net/v2/${langCode}/cards?name=${encodeURIComponent(namePart)}`
        );
      }
      if (numPart) {
        const cleanNum = numPart.split("/")[0];
        endpoints.push(
          `https://api.tcgdex.net/v2/${langCode}/cards?localId=${encodeURIComponent(cleanNum)}`
        );
      }
    }

    const responses = await Promise.allSettled(
      endpoints.map((url) =>
        fetch(url, {
          headers: { "User-Agent": "TCGVault/3.1" },
          signal: AbortSignal.timeout(6500),
        }).then((r) => (r.ok ? r.json() : []))
      )
    );

    const seen = new Set<string>();
    const results: CatalogCard[] = [];

    for (const res of responses) {
      if (res.status !== "fulfilled" || !Array.isArray(res.value)) continue;
      for (const item of res.value.slice(0, 80)) {
        if (!item?.id || seen.has(item.id)) continue;
        seen.add(item.id);

        const setPrefix = String(item.id).split("-")[0] || "Pokémon";
        const imageBase = item.image ? `${item.image}/high.webp` : "";

        results.push(
          makeCard({
            id: `tcgdex-${langCode}-${item.id}`,
            name: String(item.name || "Unknown Card"),
            game: "pokemon",
            language: langCode === "ja" ? "JP" : "EN",
            set_name:
              langCode === "ja"
                ? `${setPrefix.toUpperCase()} (JP)`
                : setPrefix.toUpperCase(),
            card_number: String(item.localId || ""),
            image_url: imageBase,
            market_price_usd: 0,
            source: `tcgdex-${langCode}`,
          })
        );
      }
    }

    const tokens = normalizeText(q).split(/\s+/).filter(Boolean);
    if (tokens.length > 1) {
      const strict = results.filter((c) => matchesAllTokens(c, tokens));
      if (strict.length > 0) return strict;
    }

    return results;
  } catch {
    return [];
  }
}

async function searchPokemonTCGEn(q: string): Promise<CatalogCard[]> {
  try {
    const trimmed = q.trim();
    const isNumberOnly = /^[0-9]+(\/[0-9]+)?$/.test(trimmed);
    const numOnly = trimmed.split("/")[0];

    let lucene = "";
    if (isNumberOnly) {
      lucene = `number:"${numOnly}" OR number:"${numOnly.replace(/^0+/, "")}"`;
    } else {
      const tokens = trimmed.split(/\s+/);
      const numToken = tokens.find((t) => /^[0-9]+(\/[0-9]+)?$/.test(t));
      const nameTokens = tokens.filter((t) => !/^[0-9]+(\/[0-9]+)?$/.test(t));
      const parts: string[] = [];
      if (nameTokens.length > 0) {
        parts.push(`name:"*${nameTokens.join(" ")}*"`);
      }
      if (numToken) {
        parts.push(`number:"${numToken.split("/")[0]}"`);
      }
      lucene = parts.join(" ");
    }

    const url = `https://api.pokemontcg.io/v2/cards?q=${encodeURIComponent(
      lucene
    )}&pageSize=60&orderBy=-set.releaseDate`;

    const res = await fetch(url, {
      headers: { "User-Agent": "TCGVault/3.1" },
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return [];
    const json = await res.json();
    const list = Array.isArray(json?.data) ? json.data : [];

    return list.map((c: Record<string, unknown>) => {
      const setObj = (c.set as Record<string, unknown>) || {};
      const images = (c.images as Record<string, string>) || {};
      const tcgp = (c.tcgplayer as Record<string, unknown>) || {};
      const prices = (tcgp.prices as Record<string, Record<string, number>>) || {};
      const firstPriceBucket = Object.values(prices)[0];
      const market =
        firstPriceBucket?.market ||
        firstPriceBucket?.mid ||
        firstPriceBucket?.low ||
        0;

      const total = setObj.printedTotal ? `/${setObj.printedTotal}` : "";
      return makeCard({
        id: `ptcg-${String(c.id)}`,
        name: String(c.name || ""),
        game: "pokemon",
        language: "EN",
        set_name: String(setObj.name || "Pokémon"),
        card_number: `${String(c.number || "")}${total}`,
        rarity: String(c.rarity || ""),
        image_url: images.large || images.small || "",
        market_price_usd: Number(market || 0),
        source: "pokemontcg",
      });
    });
  } catch {
    return [];
  }
}

async function searchOnePiece(q: string): Promise<CatalogCard[]> {
  try {
    const res = await fetch("https://optcgapi.com/api/allSetCards/", {
      headers: { "User-Agent": "TCGVault/3.1" },
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return [];
    const list = await res.json();
    if (!Array.isArray(list)) return [];

    const tokens = normalizeText(q).split(/\s+/).filter(Boolean);
    const matched: CatalogCard[] = [];

    for (const item of list) {
      const card = makeCard({
        id: `op-${item.card_set_id || item.card_image_id || Math.random()}`,
        name: String(item.card_name || ""),
        game: "onepiece",
        language: "EN",
        set_name: String(item.set_name || item.set_id || "One Piece"),
        card_number: String(item.card_set_id || ""),
        rarity: String(item.rarity || ""),
        image_url: String(item.card_image || ""),
        market_price_usd: Number(item.market_price || 0),
        source: "optcgapi",
      });
      if (matchesAllTokens(card, tokens)) {
        matched.push(card);
        if (matched.length >= 80) break;
      }
    }
    return matched;
  } catch {
    return [];
  }
}

async function searchYugioh(q: string): Promise<CatalogCard[]> {
  try {
    const trimmed = q.trim();
    const isCode = /^[A-Za-z0-9]+-[A-Za-z0-9]+$/.test(trimmed);
    const url = isCode
      ? `https://db.ygoprodeck.com/api/v7/cardinfo.php?cardset=${encodeURIComponent(trimmed)}`
      : `https://db.ygoprodeck.com/api/v7/cardinfo.php?fname=${encodeURIComponent(trimmed)}&num=60&offset=0`;

    const res = await fetch(url, {
      headers: { "User-Agent": "TCGVault/3.1" },
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return [];
    const json = await res.json();
    const list = Array.isArray(json?.data) ? json.data : [];

    return list.slice(0, 60).map((c: Record<string, unknown>) => {
      const sets = Array.isArray(c.card_sets) ? c.card_sets : [];
      const firstSet = (sets[0] as Record<string, string>) || {};
      const imgs = Array.isArray(c.card_images) ? c.card_images : [];
      const firstImg = (imgs[0] as Record<string, string>) || {};
      const prices = Array.isArray(c.card_prices) ? c.card_prices : [];
      const firstPrice = (prices[0] as Record<string, string>) || {};
      const market =
        Number(firstPrice.tcgplayer_price) ||
        Number(firstPrice.ebay_price) ||
        0;

      return makeCard({
        id: `ygo-${String(c.id)}`,
        name: String(c.name || ""),
        game: "yugioh",
        language: "EN",
        set_name: firstSet.set_name || "Yu-Gi-Oh!",
        card_number: firstSet.set_code || String(c.id || ""),
        rarity: firstSet.set_rarity || "",
        image_url: firstImg.image_url || firstImg.image_url_small || "",
        market_price_usd: market,
        source: "ygoprodeck",
      });
    });
  } catch {
    return [];
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();
  const game = normalizeGameParam(searchParams.get("game") || "all");
  const lang = normalizeText(searchParams.get("lang") || "all");

  if (!q) {
    return NextResponse.json({ results: [], total: 0 });
  }

  const tasks: Promise<CatalogCard[]>[] = [searchSupabase(q, game, lang)];

  const wantPokemon = game === "all" || game === "pokemon";
  const wantOnePiece = game === "all" || game === "onepiece";
  const wantYugioh = game === "all" || game === "yugioh";

  const wantEN = lang === "all" || lang === "en";
  const wantJP = lang === "all" || lang === "jp" || looksLikeJapanese(q);

  if (wantPokemon) {
    if (wantEN) {
      tasks.push(searchPokemonTCGEn(q));
      tasks.push(searchTCGdex(q, "en"));
    }
    if (wantJP) {
      tasks.push(searchTCGdex(q, "ja"));
    }
  }
  if (wantOnePiece && wantEN) {
    tasks.push(searchOnePiece(q));
  }
  if (wantYugioh && wantEN) {
    tasks.push(searchYugioh(q));
  }

  const settled = await Promise.allSettled(tasks);
  const combined: CatalogCard[] = [];
  const seenKeys = new Set<string>();

  for (const s of settled) {
    if (s.status !== "fulfilled") continue;
    for (const card of s.value) {
      if (lang !== "all" && card.language.toLowerCase() !== lang) continue;
      if (game !== "all" && card.game !== game) continue;

      const dedupeKey = `${card.game}|${card.language}|${normalizeText(
        card.name
      )}|${normalizeText(card.card_number)}|${normalizeText(card.set_name)}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);
      combined.push(card);
    }
  }

  const qLower = normalizeText(q);
  combined.sort((a, b) => {
    const aExactNum = normalizeText(a.card_number).includes(qLower) ? 1 : 0;
    const bExactNum = normalizeText(b.card_number).includes(qLower) ? 1 : 0;
    if (aExactNum !== bExactNum) return bExactNum - aExactNum;

    const aHasImg = a.image_url ? 1 : 0;
    const bHasImg = b.image_url ? 1 : 0;
    if (aHasImg !== bHasImg) return bHasImg - aHasImg;

    return (b.rawPrice || 0) - (a.rawPrice || 0);
  });

  const sliced = combined.slice(0, 200);
  return NextResponse.json({
    results: sliced,
    total: combined.length,
  });
}
