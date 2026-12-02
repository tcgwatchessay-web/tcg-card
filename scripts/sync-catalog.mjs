import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/rest\/v1\/?$/, '');
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('Error: Isi NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di .env.local');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });

const FETCH_HEADERS = {
  'User-Agent': 'TCGVaultApp/3.1 (https://tcgvault.vercel.app; contact@tcgvault.app)',
  'Accept': 'application/json',
};

// Lengkap 100% Katalog TCGCSV: Pokemon EN (3), Pokemon JP (85), One Piece (68), Yu-Gi-Oh! (2)
const TCGCSV_SOURCES = [
  { game: 'POKEMON', label: 'Pokémon English', categoryId: 3 },
  { game: 'POKEMON', label: 'Pokémon Japanese', categoryId: 85 },
  { game: 'ONE_PIECE', label: 'One Piece Card Game', categoryId: 68 },
  { game: 'YUGIOH', label: 'Yu-Gi-Oh!', categoryId: 2 },
];

const FILTER_GAMES = process.env.SYNC_GAMES
  ? process.env.SYNC_GAMES.split(',').map((s) => s.trim().toUpperCase())
  : null;

async function getUsdToIdr() {
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD');
    const json = await res.json();
    return Number(json?.rates?.IDR || 16000);
  } catch {
    return 16000;
  }
}

async function upsertChunks(rows, label) {
  let saved = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    const { error } = await supabase
      .from('catalog_cards')
      .upsert(chunk, { onConflict: 'tcgcsv_category_id,tcgcsv_product_id' });
    if (error) {
      console.error(`  [DB Error] ${label}: ${error.message}`);
    } else {
      saved += chunk.length;
    }
  }
  return saved;
}

function stableId(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % 2000000000;
}

async function syncCategoryTCGCSV(source, usdRate) {
  console.log(`\n========================================`);
  console.log(`Mulai Sync: ${source.label} (Category ${source.categoryId})`);
  console.log(`========================================`);

  const grpRes = await fetch(`https://tcgcsv.com/tcgplayer/${source.categoryId}/groups`, {
    headers: FETCH_HEADERS,
  }).catch(() => null);

  if (!grpRes || !grpRes.ok) {
    console.warn(`TCGCSV menolak akses (${grpRes ? grpRes.status : 'network error'}) untuk ${source.label}. Beralih ke API cadangan...`);
    return -1;
  }

  const grpJson = await grpRes.json();
  const groups = (grpJson.results || []).sort(
    (a, b) => new Date(b.publishedOn || 0).getTime() - new Date(a.publishedOn || 0).getTime()
  );

  console.log(`Ditemukan ${groups.length} set/ekspansi. Menyinkronkan semua kartu & harga...`);
  let totalInserted = 0;

  for (let i = 0; i < groups.length; i += 4) {
    const batchGroups = groups.slice(i, i + 4);
    await Promise.all(
      batchGroups.map(async (grp) => {
        try {
          const [prodRes, priceRes] = await Promise.all([
            fetch(`https://tcgcsv.com/tcgplayer/${source.categoryId}/${grp.groupId}/products`, { headers: FETCH_HEADERS }),
            fetch(`https://tcgcsv.com/tcgplayer/${source.categoryId}/${grp.groupId}/prices`, { headers: FETCH_HEADERS }),
          ]);
          if (!prodRes.ok) return;

          const prodJson = await prodRes.json();
          const priceJson = priceRes.ok ? await priceRes.json() : { results: [] };

          const priceMap = new Map();
          for (const p of priceJson.results || []) {
            const mp = Number(p.marketPrice || p.midPrice || 0);
            if (mp > 0 && (!priceMap.has(p.productId) || mp > priceMap.get(p.productId))) {
              priceMap.set(p.productId, mp);
            }
          }

          const rows = (prodJson.results || [])
            .filter((p) => p.name)
            .map((p) => {
              const numObj = (p.extendedData || []).find((d) => d.name === 'Number');
              const usd = priceMap.get(p.productId) || 0;
              return {
                game: source.game,
                tcgcsv_category_id: source.categoryId,
                tcgcsv_group_id: grp.groupId,
                tcgcsv_product_id: p.productId,
                name: p.name,
                set_name: grp.name,
                card_number: numObj?.value || '',
                image_url: p.imageUrl || '',
                market_price_usd: usd,
                market_price_idr: Math.round(usd * usdRate),
                updated_at: new Date().toISOString(),
              };
            });

          const saved = await upsertChunks(rows, grp.name);
          totalInserted += saved;
          console.log(`  ✓ [${source.label}] ${grp.name} (${saved} item)`);
        } catch (err) {
          console.warn(`  ✗ Skip ${grp.name}: ${err.message}`);
        }
      })
    );
  }

  return totalInserted;
}

async function syncFallbackPokemon(usdRate) {
  console.log('  -> Menarik seluruh kartu Pokémon dari TCGdex (EN & JP)...');
  let totalSaved = 0;

  const langs = [
    { lang: 'en', categoryId: 3, suffix: '' },
    { lang: 'ja', categoryId: 85, suffix: ' (JP)' },
  ];

  for (const cfg of langs) {
    try {
      const res = await fetch(`https://api.tcgdex.net/v2/${cfg.lang}/cards`, { headers: FETCH_HEADERS });
      if (!res.ok) continue;
      const list = await res.json();
      const rows = (list || [])
        .filter((c) => c.name && c.id)
        .map((c) => ({
          game: 'POKEMON',
          tcgcsv_category_id: cfg.categoryId,
          tcgcsv_group_id: stableId((c.id || '').split('-')[0]),
          tcgcsv_product_id: stableId(`pk-${cfg.lang}-${c.id}`),
          name: c.name,
          set_name: ((c.id || '').split('-')[0].toUpperCase() || 'Pokémon TCG') + cfg.suffix,
          card_number: c.localId || '',
          image_url: c.image ? `${c.image}/low.webp` : '',
          market_price_usd: 10,
          market_price_idr: Math.round(10 * usdRate),
          updated_at: new Date().toISOString(),
        }));
      const saved = await upsertChunks(rows, `Pokémon TCGdex (${cfg.lang.toUpperCase()})`);
      console.log(`  ✓ [Fallback Pokémon ${cfg.lang.toUpperCase()}] ${saved.toLocaleString('id-ID')} kartu masuk!`);
      totalSaved += saved;
    } catch (e) {
      console.warn(`  ✗ Fallback Pokémon ${cfg.lang.toUpperCase()} gagal:`, e.message);
    }
  }
  return totalSaved;
}
}

async function syncFallbackYugioh(usdRate) {
  console.log('  -> Menarik seluruh kartu Yu-Gi-Oh! dari YGOPRODeck...');
  try {
    const res = await fetch('https://db.ygoprodeck.com/api/v7/cardinfo.php', { headers: FETCH_HEADERS });
    if (!res.ok) return 0;
    const json = await res.json();
    const rows = (json.data || [])
      .filter((c) => c.name && c.id)
      .map((c) => {
        const usd = Number(c.card_prices?.[0]?.tcgplayer_price || 0);
        return {
          game: 'YUGIOH',
          tcgcsv_category_id: 2,
          tcgcsv_group_id: stableId(c.card_sets?.[0]?.set_name || 'ygo'),
          tcgcsv_product_id: Number(c.id) || stableId('ygo-' + c.name),
          name: c.name,
          set_name: c.card_sets?.[0]?.set_name || 'Yu-Gi-Oh! TCG',
          card_number: c.card_sets?.[0]?.set_code || '',
          image_url: c.card_images?.[0]?.image_url_small || '',
          market_price_usd: usd,
          market_price_idr: Math.round(usd * usdRate),
          updated_at: new Date().toISOString(),
        };
      });
    const saved = await upsertChunks(rows, 'Yu-Gi-Oh! YGOPRODeck');
    console.log(`  ✓ [Fallback Yu-Gi-Oh!] ${saved.toLocaleString('id-ID')} kartu masuk!`);
    return saved;
  } catch (e) {
    console.warn('  ✗ Fallback Yu-Gi-Oh! gagal:', e.message);
    return 0;
  }
}

async function syncFallbackOnePiece(usdRate) {
  console.log('  -> Menarik seluruh kartu One Piece dari OPTCGAPI...');
  const endpoints = [
    'https://optcgapi.com/api/allSetCards/',
    'https://optcgapi.com/api/allSTCards/',
    'https://optcgapi.com/api/allPromos/',
  ];
  let total = 0;
  for (const ep of endpoints) {
    try {
      const res = await fetch(ep, { headers: FETCH_HEADERS });
      if (!res.ok) continue;
      const list = await res.json();
      const rows = (Array.isArray(list) ? list : [])
        .filter((c) => c.card_name)
        .map((c) => {
          const usd = Number(c.market_price || c.inventory_price || 0);
          const uniqueKey = `${c.card_set_id || ''}-${c.card_name}-${c.card_image_id || ''}`;
          return {
            game: 'ONE_PIECE',
            tcgcsv_category_id: 68,
            tcgcsv_group_id: stableId(c.set_id || c.set_name || 'op'),
            tcgcsv_product_id: stableId('op-' + uniqueKey),
            name: c.card_name,
            set_name: c.set_name || c.set_id || 'One Piece Card Game',
            card_number: c.card_set_id || '',
            image_url: c.card_image || '',
            market_price_usd: usd,
            market_price_idr: Math.round(usd * usdRate),
            updated_at: new Date().toISOString(),
          };
        });
      const saved = await upsertChunks(rows, ep);
      total += saved;
    } catch {}
  }
  console.log(`  ✓ [Fallback One Piece] ${total.toLocaleString('id-ID')} kartu masuk!`);
  return total;
}

async function main() {
  const usdRate = await getUsdToIdr();
  console.log(`Kurs USD -> IDR aktif: Rp ${usdRate.toLocaleString('id-ID')}`);

  let grandTotal = 0;
  let pokemonFailed = false;
  let onePieceFailed = false;
  let yugiohFailed = false;

  for (const src of TCGCSV_SOURCES) {
    if (FILTER_GAMES && !FILTER_GAMES.includes(src.game)) continue;
    const count = await syncCategoryTCGCSV(src, usdRate);
    if (count === -1) {
      if (src.game === 'POKEMON' && src.categoryId === 3) pokemonFailed = true;
      if (src.game === 'ONE_PIECE') onePieceFailed = true;
      if (src.game === 'YUGIOH') yugiohFailed = true;
    } else {
      grandTotal += count;
    }
  }

  if (pokemonFailed) grandTotal += await syncFallbackPokemon(usdRate);
  if (onePieceFailed) grandTotal += await syncFallbackOnePiece(usdRate);
  if (yugiohFailed) grandTotal += await syncFallbackYugioh(usdRate);

  console.log(`\nSELESAI! Total ${grandTotal.toLocaleString('id-ID')} kartu/produk berhasil masuk ke database Supabase!`);
}

main();
