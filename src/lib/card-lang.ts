const JP_CHAR_REGEX = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/;

// Unambiguously Japanese TCG set-code prefixes (carefully excluding English SV01..SV10, SWSH01..SWSH12, XY - ...)
const JP_SET_CODE_PATTERNS: RegExp[] = [
  // Scarlet & Violet JP sets: SV1S, SV1V, SV1a, SV2P, SV2D, SV2a, SV3, SV3a, SV4K, SV4M, SV4a, SV5K, SV5M, SV5a, SV6, SV6a, SV7, SV7a, SV8, SV8a, SV9, SV9a, SV11B, SV11W
  /^sv[1-9](?:[a-z]{1,2})?(?:\s*[:\-]|$)/i,
  /^sv1\d[a-z]{1,2}(?:\s*[:\-]|$)/i,
  // Sword & Shield JP sets: S1W, S1H, S1a..S12a
  /^s(?:1[0-2]|[1-9])[a-z]{1,2}(?:\s*[:\-]|$)/i,
  // Sun & Moon JP sets: SM1S, SM1M, SM1+..SM12a
  /^sm(?:1[0-2]|[1-9])(?:[a-z+]|\s*[:\-]|$)/i,
  // XY / BW / DP / PCG / ADV JP sets & Concept Packs (CP1..CP6)
  /^xy(?:1[0-1]|[1-9])[a-z]?(?:\s*[:\-]|$)/i,
  /^bw[1-9][a-z]?(?:\s*[:\-]|$)/i,
  /^cp[1-6](?:\s*[:\-]|$)/i,
  // MEGA JP sets (e.g. M1L, M1S, M2a)
  /^m[1-9][a-z]{1,2}(?:\s*[:\-]|$)/i,
  // Japanese Promotional lines: SV-P, S-P, SM-P, XY-P, BW-P, DP-P, PCG-P, ADV-P, L-P
  /\b(?:sv|s|sm|xy|bw|dp|dpt|pcg|adv|l)-p\b/i,
  // Explicit JP markers in set name
  /\(\s*jpn?\s*\)/i,
  /\b(?:japanese|jpn|ocg)\b/i,
  /\bjp\s+exclusive\b/i,
  /\bjp\s+promo\b/i,
  // One Piece / Yu-Gi-Oh JP markers
  /\b(?:eb|op|prb|st)\d+\s*\(?jp\)?/i,
];

// Known Japanese-exclusive Pokémon set titles (as named in TCGplayer/TCGCSV category 85)
const JP_SET_KEYWORDS: string[] = [
  "terastal fest",
  "shiny treasure",
  "vstar universe",
  "vmax climax",
  "eevee heroes",
  "pokemon card 151",
  "battle partners",
  "heat wave arena",
  "glory of team rocket",
  "black bolt",
  "white flare",
  "super electric breaker",
  "paradise dragona",
  "stellar miracle",
  "night wanderer",
  "mask of change",
  "crimson haze",
  "cyber judge",
  "wild force",
  "ancient roar",
  "future flash",
  "raging surf",
  "ruler of the black flame",
  "clay burst",
  "snow hazard",
  "triplet beat",
  "scarlet ex",
  "violet ex",
  "paradigm trigger",
  "incandescent arcana",
  "lost abyss",
  "dark phantasma",
  "space juggler",
  "time gazer",
  "battle region",
  "star birth",
  "fusion arts",
  "blue sky stream",
  "towering perfection",
  "skyscraping perfection",
  "jet-black spirit",
  "silver lance",
  "matchless fighters",
  "rapid strike master",
  "single strike master",
  "shiny star v",
  "amazing volt tackle",
  "legendary heartbeat",
  "infinity zone",
  "explosive walker",
  "rebellious clash",
  "tag all stars",
  "alter genesis",
  "dream league",
  "remix bout",
  "miracle twin",
  "gg end",
  "double blaze",
  "full metal wall",
  "night unison",
  "tag bolt",
  "gx ultra shiny",
  "dark order",
  "super-burst impact",
  "fairy rise",
  "thunderclap spark",
  "sky-splitting charisma",
  "champion road",
  "dragon storm",
  "forbidden light",
  "ultra force",
  "ultra moon",
  "ultra sun",
  "gx battle boost",
  "high class pack",
  "pokemon go jp",
  "25th anniversary collection",
  "mega symphonia",
  "mega brave",
  "inferno x",
];

// English-only set prefixes that must NOT be misclassified as JP by loose matching
const STRICT_EN_SET_PATTERNS: RegExp[] = [
  /^sv0[1-9]\s*:/i,
  /^sv:\s*/i,
  /^swsh\d+/i,
  /^sm\s*-\s*/i,
  /^xy\s*-\s*/i,
  /^bw\s*-\s*/i,
  /\b(?:prismatic evolutions|surging sparks|stellar crown|shrouded fable|twilight masquerade|temporal forces|paldean fates|paradox rift|obsidian flames|paldea evolved|scarlet & violet|journey together|destined rivals|crown zenith|silver tempest|lost origin|astral radiance|brilliant stars|fusion strike|evolving skies|chilling reign|battle styles|shining fates|vivid voltage|darkness ablaze|rebel clash|cosmic eclipse|hidden fates|unified minds|unbroken bonds|team up)\b/i,
];

export function hasJapaneseChars(str: string): boolean {
  return JP_CHAR_REGEX.test(str || "");
}

export interface CardLangInput {
  lang?: unknown;
  language?: unknown;
  name?: unknown;
  set?: unknown;
  set_name?: unknown;
  card_number?: unknown;
  number?: unknown;
  id?: unknown;
  image_url?: unknown;
  imageUrl?: unknown;
  tcgcsv_category_id?: unknown;
  source?: unknown;
}

export function detectCardLanguage(card: CardLangInput): "EN" | "JP" {
  const rawLang = String(card.language || card.lang || "").trim().toUpperCase();
  const rawName = String(card.name || "").trim();
  const rawSet = String(card.set_name || card.set || "").trim();
  const rawNumber = String(card.card_number || card.number || "").trim();
  const rawId = String(card.id || "").trim().toLowerCase();
  const rawImg = String(card.image_url || card.imageUrl || "").trim().toLowerCase();
  const rawSource = String(card.source || "").trim().toLowerCase();
  const catId = Number(card.tcgcsv_category_id || 0);

  // 1. Authoritative database/source flags
  if (catId === 85) return "JP"; // TCGCSV Pokémon Japan
  if (rawSource === "tcgdex-ja") return "JP";
  if (rawImg.includes("assets.tcgdex.net/ja/")) return "JP";
  if (rawId.startsWith("tcgdex-ja-") || rawId.includes("-jp")) return "JP";

  // 2. Japanese characters anywhere in name or set
  if (hasJapaneseChars(rawName) || hasJapaneseChars(rawSet)) return "JP";

  // 3. Explicit language tag if already JP/JA
  if (rawLang === "JP" || rawLang === "JA" || rawLang === "JPN") return "JP";

  // 4. Card number with Japanese promo line (e.g. "001/SV-P", "227/S-P", "365/SM-P")
  if (/\/(?:sv|s|sm|xy|bw|dp|dpt|pcg|adv|l)-p\b/i.test(rawNumber)) return "JP";

  // 5. If explicitly TCGCSV English Pokémon (category 3) and no JP chars, trust EN
  if (catId === 3) return "EN";

  // 6. Check unambiguous English sets before fuzzy set-name keywords
  const setLower = rawSet.toLowerCase();
  if (STRICT_EN_SET_PATTERNS.some((rx) => rx.test(rawSet))) {
    // Unless explicitly tagged Japanese
    if (!/\b(?:japanese|jpn)\b|\(\s*jp\s*\)/i.test(rawSet)) {
      return "EN";
    }
  }

  // 7. Japanese set code prefixes & explicit markers
  if (JP_SET_CODE_PATTERNS.some((rx) => rx.test(rawSet))) return "JP";
  if (JP_SET_CODE_PATTERNS.some((rx) => rx.test(rawName))) return "JP";

  // 8. Known Japanese-exclusive set titles
  if (JP_SET_KEYWORDS.some((kw) => setLower.includes(kw))) return "JP";

  return "EN";
}
