"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";

type GameFilter = "all" | "pokemon" | "onepiece" | "yugioh";
type LangFilter = "all" | "EN" | "JP";
type TabView = "portfolio" | "search" | "analytics";
type SourceFilter = "Semua" | "eBay" | "SNKRDUNK" | "TCGplayer" | "Collectr";
type SortOrder = "newest" | "highest" | "lowest";

interface CatalogCard {
  id: string;
  name: string;
  game: "pokemon" | "onepiece" | "yugioh";
  language: "EN" | "JP";
  set_name: string;
  card_number: string;
  rarity?: string;
  image_url: string;
  market_price_usd: number;
  source?: string;
}

interface PortfolioItem {
  id: string;
  name: string;
  game: "pokemon" | "onepiece" | "yugioh";
  language: "EN" | "JP";
  set_name: string;
  card_number: string;
  grade: string;
  qty: number;
  buy_price_usd: number;
  market_price_usd: number;
  image_url: string;
  notes?: string;
  added_at: string;
}

interface SoldSale {
  id: string;
  source: "eBay" | "SNKRDUNK" | "TCGplayer" | "Collectr";
  title: string;
  price_usd: number;
  grade: string;
  date: string;
  url: string;
}

interface ChartPoint {
  date: string;
  price_usd: number;
}

interface GradePrice {
  grade: string;
  label: string;
  price_usd: number;
}

interface MarketData {
  query: string;
  market_price_usd: number;
  ebay_last_3: SoldSale[];
  live_ebay_count: number;
  psa_grades: GradePrice[];
  chart: ChartPoint[];
  sales: SoldSale[];
  links: {
    ebay: string;
    snkrdunk: string;
    tcgplayer: string;
    collectr: string;
    pricecharting: string;
  };
}

const GRADE_OPTIONS = [
  "Raw",
  "PSA 10",
  "PSA 9",
  "PSA 8",
  "PSA 7",
  "PSA 6",
  "PSA 5",
  "PSA 4",
  "PSA 3",
  "PSA 2",
  "PSA 1",
  "BGS 10",
  "BGS 9.5",
  "CGC 10",
  "Sealed",
];

const USD_TO_IDR = 16200;
const STORAGE_KEY = "tcgvault_v31_portfolio";

function formatMoney(usd: number, currency: "IDR" | "USD"): string {
  const safe = Number.isFinite(usd) ? usd : 0;
  if (currency === "IDR") {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(safe * USD_TO_IDR);
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

function PriceChartSVG({
  points,
  currency,
}: {
  points: ChartPoint[];
  currency: "IDR" | "USD";
}) {
  if (!points || points.length < 2) {
    return (
      <div className="flex h-44 items-center justify-center rounded-xl border border-white/10 bg-slate-900/60 text-xs text-slate-400">
        Data grafik belum tersedia
      </div>
    );
  }

  const width = 600;
  const height = 190;
  const padX = 16;
  const padY = 20;

  const prices = points.map((p) => p.price_usd);
  const minP = Math.min(...prices) * 0.94;
  const maxP = Math.max(...prices) * 1.04 || 1;
  const range = maxP - minP || 1;

  const coords = points.map((p, i) => {
    const x = padX + (i / (points.length - 1)) * (width - padX * 2);
    const y =
      height - padY - ((p.price_usd - minP) / range) * (height - padY * 2);
    return { x, y, ...p };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");

  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(
    1
  )} ${(height - padY).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(
    height - padY
  ).toFixed(1)} Z`;

  const first = points[0].price_usd;
  const last = points[points.length - 1].price_usd;
  const isUp = last >= first;
  const pct = first > 0 ? ((last - first) / first) * 100 : 0;
  const strokeColor = isUp ? "#34d399" : "#f87171";

  return (
    <div className="rounded-xl border border-white/10 bg-slate-900/70 p-4">
      <div className="mb-2 flex items-center justify-between">
        <div>
          <p className="text-xs font-medium text-slate-400">
            Tren Harga Market (6 Bulan)
          </p>
          <p className="text-lg font-bold text-white">
            {formatMoney(last, currency)}
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
            isUp
              ? "bg-emerald-500/15 text-emerald-300"
              : "bg-rose-500/15 text-rose-300"
          }`}
        >
          {isUp ? "+" : ""}
          {pct.toFixed(1)}%
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-44 w-full overflow-visible"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="priceAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.35" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {[0.25, 0.5, 0.75].map((ratio) => {
          const y = padY + ratio * (height - padY * 2);
          return (
            <line
              key={ratio}
              x1={padX}
              y1={y}
              x2={width - padX}
              y2={y}
              stroke="rgba(255,255,255,0.06)"
              strokeDasharray="4 4"
            />
          );
        })}

        <path d={areaPath} fill="url(#priceAreaGrad)" />
        <path
          d={linePath}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {coords.map((c, idx) => (
          <circle
            key={idx}
            cx={c.x}
            cy={c.y}
            r={idx === coords.length - 1 ? 4.5 : 2.5}
            fill={idx === coords.length - 1 ? "#ffffff" : strokeColor}
            stroke={strokeColor}
            strokeWidth="1.5"
          />
        ))}
      </svg>

      <div className="mt-1 flex justify-between text-[11px] text-slate-400">
        <span>{points[0].date}</span>
        <span>{points[Math.floor(points.length / 2)].date}</span>
        <span>{points[points.length - 1].date}</span>
      </div>
    </div>
  );
}

export default function TCGVaultPage() {
  const [activeTab, setActiveTab] = useState<TabView>("portfolio");
  const [currency, setCurrency] = useState<"IDR" | "USD">("IDR");
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>([]);
  const [portfolioSearch, setPortfolioSearch] = useState("");
  const [portfolioGame, setPortfolioGame] = useState<GameFilter>("all");

  // Catalog Search States
  const [query, setQuery] = useState("");
  const [gameFilter, setGameFilter] = useState<GameFilter>("all");
  const [langFilter, setLangFilter] = useState<LangFilter>("all");
  const [searchResults, setSearchResults] = useState<CatalogCard[]>([]);
  const [totalFound, setTotalFound] = useState(0);
  const [isSearching, setIsSearching] = useState(false);

  // Detail & Market Modal
  const [selectedCard, setSelectedCard] = useState<CatalogCard | null>(null);
  const [marketData, setMarketData] = useState<MarketData | null>(null);
  const [loadingMarket, setLoadingMarket] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("Semua");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");

  // Manual Add / Edit Modal
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formName, setFormName] = useState("");
  const [formGame, setFormGame] = useState<"pokemon" | "onepiece" | "yugioh">(
    "pokemon"
  );
  const [formLang, setFormLang] = useState<"EN" | "JP">("EN");
  const [formSet, setFormSet] = useState("");
  const [formNumber, setFormNumber] = useState("");
  const [formGrade, setFormGrade] = useState("Raw");
  const [formQty, setFormQty] = useState("1");
  const [formBuyUsd, setFormBuyUsd] = useState("");
  const [formMarketUsd, setFormMarketUsd] = useState("");
  const [formImageUrl, setFormImageUrl] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Load portfolio from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setPortfolio(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const persistPortfolio = useCallback((next: PortfolioItem[]) => {
    setPortfolio(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota error
    }
  }, []);

  // Catalog Search handler
  const runSearch = useCallback(
    async (qVal: string, gVal: GameFilter, lVal: LangFilter) => {
      const trimmed = qVal.trim();
      if (!trimmed) {
        setSearchResults([]);
        setTotalFound(0);
        return;
      }
      setIsSearching(true);
      try {
        const params = new URLSearchParams({
          q: trimmed,
          game: gVal,
          lang: lVal,
        });
        const res = await fetch(`/api/catalog/search?${params.toString()}`);
        const json = await res.json();
        setSearchResults(Array.isArray(json.results) ? json.results : []);
        setTotalFound(Number(json.total || 0));
      } catch {
        setSearchResults([]);
        setTotalFound(0);
      } finally {
        setIsSearching(false);
      }
    },
    []
  );

  // Debounced search on filter or query change
  useEffect(() => {
    if (activeTab !== "search") return;
    const timer = setTimeout(() => {
      if (query.trim().length >= 1) {
        runSearch(query, gameFilter, langFilter);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [query, gameFilter, langFilter, activeTab, runSearch]);

  // Open Card Detail & fetch Market Data (Median 3 eBay last sold + PSA 10-1 + Chart)
  const openCardDetail = useCallback(async (card: CatalogCard) => {
    setSelectedCard(card);
    setMarketData(null);
    setSourceFilter("Semua");
    setSortOrder("newest");
    setLoadingMarket(true);
    try {
      const params = new URLSearchParams({
        name: card.name,
        set: card.set_name,
        number: card.card_number,
        base: String(card.market_price_usd || 0),
      });
      const res = await fetch(`/api/market?${params.toString()}`);
      const json = await res.json();
      setMarketData(json);
    } catch {
      setMarketData(null);
    } finally {
      setLoadingMarket(false);
    }
  }, []);

  // Image file upload -> compressed base64 dataURL
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxW = 480;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setFormImageUrl(canvas.toDataURL("image/jpeg", 0.8));
        }
      };
      img.src = String(ev.target?.result || "");
    };
    reader.readAsDataURL(file);
  };

  const openManualForm = (prefill?: Partial<PortfolioItem>) => {
    setEditingId(prefill?.id || null);
    setFormName(prefill?.name || "");
    setFormGame(prefill?.game || "pokemon");
    setFormLang(prefill?.language || "EN");
    setFormSet(prefill?.set_name || "");
    setFormNumber(prefill?.card_number || "");
    setFormGrade(prefill?.grade || "Raw");
    setFormQty(String(prefill?.qty ?? 1));
    setFormBuyUsd(
      prefill?.buy_price_usd !== undefined ? String(prefill.buy_price_usd) : ""
    );
    setFormMarketUsd(
      prefill?.market_price_usd !== undefined
        ? String(prefill.market_price_usd)
        : ""
    );
    setFormImageUrl(prefill?.image_url || "");
    setFormNotes(prefill?.notes || "");
    setIsFormOpen(true);
  };

  const saveFormItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;

    const buyVal = Number(formBuyUsd) || 0;
    const marketVal = Number(formMarketUsd) || buyVal;
    const qtyVal = Math.max(1, Number(formQty) || 1);

    if (editingId) {
      const updated = portfolio.map((item) =>
        item.id === editingId
          ? {
              ...item,
              name: formName.trim(),
              game: formGame,
              language: formLang,
              set_name: formSet.trim() || "Custom Set",
              card_number: formNumber.trim(),
              grade: formGrade,
              qty: qtyVal,
              buy_price_usd: buyVal,
              market_price_usd: marketVal,
              image_url: formImageUrl.trim(),
              notes: formNotes.trim(),
            }
          : item
      );
      persistPortfolio(updated);
    } else {
      const newItem: PortfolioItem = {
        id: `item-${Date.now()}`,
        name: formName.trim(),
        game: formGame,
        language: formLang,
        set_name: formSet.trim() || "Custom Set",
        card_number: formNumber.trim(),
        grade: formGrade,
        qty: qtyVal,
        buy_price_usd: buyVal,
        market_price_usd: marketVal,
        image_url: formImageUrl.trim(),
        notes: formNotes.trim(),
        added_at: new Date().toISOString(),
      };
      persistPortfolio([newItem, ...portfolio]);
    }
    setIsFormOpen(false);
  };

  const deletePortfolioItem = (id: string) => {
    persistPortfolio(portfolio.filter((p) => p.id !== id));
  };

  const addSelectedCardToPortfolio = (grade = "Raw", gradePriceUsd?: number) => {
    if (!selectedCard) return;
    const price =
      gradePriceUsd ??
      marketData?.market_price_usd ??
      selectedCard.market_price_usd ??
      0;

    openManualForm({
      name: selectedCard.name,
      game: selectedCard.game,
      language: selectedCard.language,
      set_name: selectedCard.set_name,
      card_number: selectedCard.card_number,
      grade,
      qty: 1,
      buy_price_usd: price,
      market_price_usd: price,
      image_url: selectedCard.image_url,
    });
    setSelectedCard(null);
  };

  // Portfolio metrics
  const filteredPortfolio = useMemo(() => {
    const q = portfolioSearch.toLowerCase().trim();
    return portfolio.filter((item) => {
      if (portfolioGame !== "all" && item.game !== portfolioGame) return false;
      if (!q) return true;
      return `${item.name} ${item.set_name} ${item.card_number} ${item.grade}`
        .toLowerCase()
        .includes(q);
    });
  }, [portfolio, portfolioSearch, portfolioGame]);

  const stats = useMemo(() => {
    let totalMarket = 0;
    let totalBuy = 0;
    let totalCards = 0;
    const byGame: Record<string, number> = {
      pokemon: 0,
      onepiece: 0,
      yugioh: 0,
    };

    for (const item of portfolio) {
      const m = (item.market_price_usd || 0) * (item.qty || 1);
      const b = (item.buy_price_usd || 0) * (item.qty || 1);
      totalMarket += m;
      totalBuy += b;
      totalCards += item.qty || 1;
      byGame[item.game] = (byGame[item.game] || 0) + m;
    }

    const profit = totalMarket - totalBuy;
    const roi = totalBuy > 0 ? (profit / totalBuy) * 100 : 0;
    return { totalMarket, totalBuy, totalCards, profit, roi, byGame };
  }, [portfolio]);

  // Filtered & sorted sales in detail modal
  const filteredSales = useMemo(() => {
    if (!marketData?.sales) return [];
    const list =
      sourceFilter === "Semua"
        ? [...marketData.sales]
        : marketData.sales.filter((s) => s.source === sourceFilter);

    if (sortOrder === "highest") {
      list.sort((a, b) => b.price_usd - a.price_usd);
    } else if (sortOrder === "lowest") {
      list.sort((a, b) => a.price_usd - b.price_usd);
    } else {
      list.sort((a, b) => b.date.localeCompare(a.date));
    }
    return list;
  }, [marketData, sourceFilter, sortOrder]);

  return (
    <div className="min-h-screen bg-[#0b0f19] text-gray-100 pb-24 md:pb-12">
      {/* Sticky Top Navbar (Full Responsive Desktop & Mobile) */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0b0f19]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-400 font-black text-slate-950 shadow-lg shadow-indigo-500/20">
              TV
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white sm:text-lg">
                TCGVault <span className="text-xs font-semibold text-indigo-400">v3.1</span>
              </h1>
              <p className="hidden text-[11px] text-slate-400 sm:block">
                Multi-TCG Tracker • Median 3 eBay Sold • EN &amp; JP Catalog
              </p>
            </div>
          </div>

          {/* Desktop Navigation Tabs */}
          <nav className="hidden items-center gap-1 rounded-xl border border-white/10 bg-slate-900/80 p-1 md:flex">
            {(
              [
                { id: "portfolio", label: "Portofolio" },
                { id: "search", label: "Cari Kartu (EN / JP)" },
                { id: "analytics", label: "Analitik" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg px-4 py-1.5 text-sm font-medium transition ${
                  activeTab === tab.id
                    ? "bg-indigo-600 text-white shadow"
                    : "text-slate-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrency((c) => (c === "IDR" ? "USD" : "IDR"))}
              className="rounded-lg border border-white/10 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-indigo-400/50"
            >
              {currency}
            </button>
            <button
              onClick={() => openManualForm()}
              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow hover:bg-indigo-500 sm:px-4 sm:text-sm"
            >
              + Tambah Manual
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container (Wide Desktop max-w-7xl) */}
      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
        {/* PORTFOLIO TAB */}
        {activeTab === "portfolio" && (
          <div className="space-y-6">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-5">
                <p className="text-xs font-medium text-slate-400">
                  Total Nilai Market
                </p>
                <p className="mt-1 text-2xl font-bold text-white">
                  {formatMoney(stats.totalMarket, currency)}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {stats.totalCards} total item tersimpan
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-5">
                <p className="text-xs font-medium text-slate-400">
                  Total Modal Beli
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-200">
                  {formatMoney(stats.totalBuy, currency)}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Rata-rata per item
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-5">
                <p className="text-xs font-medium text-slate-400">
                  Unrealized P&amp;L
                </p>
                <p
                  className={`mt-1 text-2xl font-bold ${
                    stats.profit >= 0 ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  {stats.profit >= 0 ? "+" : ""}
                  {formatMoney(stats.profit, currency)}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  ROI: {stats.roi >= 0 ? "+" : ""}
                  {stats.roi.toFixed(1)}%
                </p>
              </div>
              <div className="flex flex-col justify-between rounded-2xl border border-indigo-500/20 bg-gradient-to-br from-indigo-950/60 to-slate-900 p-5">
                <div>
                  <p className="text-xs font-semibold text-indigo-300">
                    Cari Katalog Global
                  </p>
                  <p className="mt-1 text-xs text-slate-300">
                    Cek harga median 3 last sold eBay &amp; PSA 1–10 untuk kartu
                    EN &amp; JP.
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab("search")}
                  className="mt-3 w-full rounded-lg bg-indigo-600 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  Buka Pencarian Katalog →
                </button>
              </div>
            </div>

            {/* Filter Bar */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <input
                type="text"
                value={portfolioSearch}
                onChange={(e) => setPortfolioSearch(e.target.value)}
                placeholder="Filter koleksi kamu (nama, set, nomor, PSA)..."
                className="w-full rounded-xl border border-white/10 bg-slate-900 px-4 py-2.5 text-base text-white placeholder-slate-400 focus:border-indigo-500 focus:outline-none sm:max-w-md md:text-sm"
              />
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: "all", label: "Semua" },
                    { id: "pokemon", label: "Pokémon" },
                    { id: "onepiece", label: "One Piece" },
                    { id: "yugioh", label: "Yu-Gi-Oh!" },
                  ] as const
                ).map((g) => (
                  <button
                    key={g.id}
                    onClick={() => setPortfolioGame(g.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      portfolioGame === g.id
                        ? "bg-indigo-600 text-white"
                        : "border border-white/10 bg-slate-900 text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Portfolio Grid */}
            {filteredPortfolio.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 bg-slate-900/40 p-12 text-center">
                <p className="text-sm font-medium text-slate-300">
                  Koleksi masih kosong.
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Cari kartu di tab <strong>Cari Kartu</strong> atau klik{" "}
                  <strong>+ Tambah Manual</strong> di pojok kanan atas.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredPortfolio.map((item) => {
                  const pnl =
                    (item.market_price_usd - item.buy_price_usd) * item.qty;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900/80 transition hover:border-indigo-500/40"
                    >
                      <div className="flex gap-3 p-4">
                        <div className="h-28 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-800">
                          {item.image_url ? (
                            <img
                              src={item.image_url}
                              alt={item.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[10px] text-slate-500">
                              No Foto
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-indigo-300">
                              {item.grade}
                            </span>
                            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                              {item.language}
                            </span>
                            <span className="ml-auto text-xs text-slate-400">
                              x{item.qty}
                            </span>
                          </div>
                          <h3 className="mt-1.5 truncate text-sm font-bold text-white">
                            {item.name}
                          </h3>
                          <p className="truncate text-xs text-slate-400">
                            {item.set_name}{" "}
                            {item.card_number ? `• #${item.card_number}` : ""}
                          </p>
                          <div className="mt-2">
                            <p className="text-sm font-bold text-white">
                              {formatMoney(
                                item.market_price_usd * item.qty,
                                currency
                              )}
                            </p>
                            <p
                              className={`text-[11px] font-medium ${
                                pnl >= 0 ? "text-emerald-400" : "text-rose-400"
                              }`}
                            >
                              {pnl >= 0 ? "+" : ""}
                              {formatMoney(pnl, currency)}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-auto flex items-center justify-between border-t border-white/10 bg-slate-950/50 px-3 py-2 text-xs">
                        <button
                          onClick={() =>
                            openCardDetail({
                              id: item.id,
                              name: item.name,
                              game: item.game,
                              language: item.language,
                              set_name: item.set_name,
                              card_number: item.card_number,
                              image_url: item.image_url,
                              market_price_usd: item.market_price_usd,
                            })
                          }
                          className="font-semibold text-cyan-400 hover:text-cyan-300"
                        >
                          Grafik &amp; PSA
                        </button>
                        <div className="flex gap-3">
                          <button
                            onClick={() => openManualForm(item)}
                            className="text-slate-300 hover:text-white"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => deletePortfolioItem(item.id)}
                            className="text-rose-400 hover:text-rose-300"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* CATALOG SEARCH TAB */}
        {activeTab === "search" && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 sm:p-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runSearch(query, gameFilter, langFilter);
                }}
                className="flex flex-col gap-3 md:flex-row"
              >
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari nama kartu, nomor (199, 025, OP05-119), atau nama Jepang (ピカチュウ, リザードン)..."
                  className="flex-1 rounded-xl border border-white/15 bg-slate-950 px-4 py-3 text-base text-white placeholder-slate-400 focus:border-indigo-500 focus:outline-none md:text-sm"
                />
                <button
                  type="submit"
                  disabled={isSearching}
                  className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
                >
                  {isSearching ? "Mencari..." : "Cari"}
                </button>
              </form>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                {/* Game filter */}
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: "all", label: "Semua TCG" },
                      { id: "pokemon", label: "Pokémon" },
                      { id: "onepiece", label: "One Piece" },
                      { id: "yugioh", label: "Yu-Gi-Oh!" },
                    ] as const
                  ).map((g) => (
                    <button
                      key={g.id}
                      onClick={() => setGameFilter(g.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        gameFilter === g.id
                          ? "bg-indigo-600 text-white"
                          : "border border-white/10 bg-slate-950 text-slate-300 hover:bg-slate-800"
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>

                {/* Language Filter (EN / JP) */}
                <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-950 p-1">
                  {(
                    [
                      { id: "all", label: "Semua Bahasa" },
                      { id: "EN", label: "English (EN)" },
                      { id: "JP", label: "Japanese (JP)" },
                    ] as const
                  ).map((l) => (
                    <button
                      key={l.id}
                      onClick={() => setLangFilter(l.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                        langFilter === l.id
                          ? "bg-cyan-500 text-slate-950"
                          : "text-slate-300 hover:text-white"
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Search Result Counter */}
            {query.trim() && (
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>
                  {isSearching
                    ? "Menelusuri katalog EN, JP, & nomor kartu..."
                    : `Menampilkan ${searchResults.length} dari ${totalFound} hasil untuk "${query}"`}
                </span>
              </div>
            )}

            {/* Results Grid (Multi-column on Desktop) */}
            {!query.trim() ? (
              <div className="rounded-2xl border border-dashed border-white/15 bg-slate-900/40 p-12 text-center">
                <p className="text-sm font-medium text-slate-300">
                  Ketik nama kartu, nomor kartu, atau karakter Jepang untuk mulai mencari.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {[
                    "Charizard 199",
                    "Pikachu",
                    "ピカチュウ",
                    "Luffy OP05",
                    "Blue-Eyes",
                    "199",
                  ].map((sample) => (
                    <button
                      key={sample}
                      onClick={() => {
                        setQuery(sample);
                        runSearch(sample, gameFilter, langFilter);
                      }}
                      className="rounded-full border border-white/10 bg-slate-800/80 px-3 py-1 text-xs text-slate-200 hover:border-indigo-400"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {searchResults.map((card) => (
                  <button
                    key={card.id}
                    onClick={() => openCardDetail(card)}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900/80 text-left transition hover:-translate-y-0.5 hover:border-indigo-500/60"
                  >
                    <div className="relative aspect-[3/4] w-full overflow-hidden bg-slate-950">
                      {card.image_url ? (
                        <img
                          src={card.image_url}
                          alt={card.name}
                          loading="lazy"
                          className="h-full w-full object-contain p-2 transition duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-slate-500">
                          No Image
                        </div>
                      )}
                      <span
                        className={`absolute left-2 top-2 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          card.language === "JP"
                            ? "bg-rose-500/90 text-white"
                            : "bg-indigo-600/90 text-white"
                        }`}
                      >
                        {card.language}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col p-3">
                      <p className="line-clamp-2 text-xs font-bold text-white sm:text-sm">
                        {card.name}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-slate-400">
                        {card.set_name}
                        {card.card_number ? ` • #${card.card_number}` : ""}
                      </p>
                      <div className="mt-auto pt-2 text-xs font-bold text-emerald-400">
                        {card.market_price_usd > 0
                          ? formatMoney(card.market_price_usd, currency)
                          : "Cek Median eBay →"}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ANALYTICS TAB */}
        {activeTab === "analytics" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-6">
              <h2 className="text-base font-bold text-white">
                Alokasi Nilai Portofolio per TCG
              </h2>
              <div className="mt-5 space-y-4">
                {(
                  [
                    { key: "pokemon", label: "Pokémon TCG", color: "bg-amber-400" },
                    { key: "onepiece", label: "One Piece Card Game", color: "bg-rose-500" },
                    { key: "yugioh", label: "Yu-Gi-Oh!", color: "bg-indigo-500" },
                  ] as const
                ).map((row) => {
                  const val = stats.byGame[row.key] || 0;
                  const pct =
                    stats.totalMarket > 0 ? (val / stats.totalMarket) * 100 : 0;
                  return (
                    <div key={row.key}>
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-slate-200">
                          {row.label}
                        </span>
                        <span className="text-slate-300">
                          {formatMoney(val, currency)} ({pct.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full rounded-full ${row.color}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-6">
              <h2 className="text-base font-bold text-white">
                Top Item Termahal di Koleksi
              </h2>
              <div className="mt-4 space-y-3">
                {[...portfolio]
                  .sort(
                    (a, b) =>
                      b.market_price_usd * b.qty - a.market_price_usd * a.qty
                  )
                  .slice(0, 5)
                  .map((item, i) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-xl border border-white/5 bg-slate-950/60 px-3 py-2.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xs font-bold text-slate-500">
                          #{i + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-white">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {item.grade} • x{item.qty}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-emerald-400">
                        {formatMoney(item.market_price_usd * item.qty, currency)}
                      </span>
                    </div>
                  ))}
                {portfolio.length === 0 && (
                  <p className="text-xs text-slate-400">
                    Belum ada data koleksi untuk dianalisis.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* FIXED BOTTOM NAVIGATION FOR MOBILE (Stay saat scroll) */}
      <nav className="fixed bottom-0 inset-x-0 z-40 border-t border-white/10 bg-[#0b0f19]/95 backdrop-blur-lg md:hidden pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-3">
          {(
            [
              { id: "portfolio", label: "Portofolio", icon: "M3 7h18M3 12h18M3 17h18" },
              { id: "search", label: "Cari Kartu", icon: "M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z" },
              { id: "analytics", label: "Analitik", icon: "M4 19h16M7 15V9m5 6V5m5 10v-4" },
            ] as const
          ).map((nav) => {
            const active = activeTab === nav.id;
            return (
              <button
                key={nav.id}
                onClick={() => setActiveTab(nav.id)}
                className={`flex flex-col items-center justify-center gap-1 py-3 text-[11px] font-semibold transition ${
                  active ? "text-indigo-400" : "text-slate-400"
                }`}
              >
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d={nav.icon}
                  />
                </svg>
                <span>{nav.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* CARD DETAIL MODAL (Chart + Median 3 eBay Sold + PSA 10 to 1 + Sources) */}
      {selectedCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-6">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-white/15 bg-[#0f172a] shadow-2xl">
            {/* Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/10 bg-[#0f172a]/95 px-5 py-4 backdrop-blur">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-300">
                    {selectedCard.game}
                  </span>
                  <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-200">
                    {selectedCard.language}
                  </span>
                </div>
                <h2 className="mt-1 truncate text-lg font-bold text-white">
                  {selectedCard.name}
                </h2>
                <p className="text-xs text-slate-400">
                  {selectedCard.set_name}{" "}
                  {selectedCard.card_number ? `• #${selectedCard.card_number}` : ""}
                </p>
              </div>
              <button
                onClick={() => setSelectedCard(null)}
                className="rounded-lg border border-white/10 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                Tutup ✕
              </button>
            </div>

            <div className="grid grid-cols-1 gap-6 p-5 md:grid-cols-12">
              {/* Left Column: Image + Quick Market Box */}
              <div className="space-y-4 md:col-span-4">
                <div className="overflow-hidden rounded-2xl border border-white/10 bg-slate-950 p-3">
                  {selectedCard.image_url ? (
                    <img
                      src={selectedCard.image_url}
                      alt={selectedCard.name}
                      className="mx-auto max-h-72 w-auto rounded-lg object-contain"
                    />
                  ) : (
                    <div className="flex h-60 items-center justify-center text-xs text-slate-500">
                      Tidak ada gambar
                    </div>
                  )}
                </div>

                {/* Median 3 Last Sold eBay Box */}
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/20 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-300">
                    Market Price (Median 3 Last Sold eBay)
                  </p>
                  <p className="mt-1 text-2xl font-black text-white">
                    {loadingMarket
                      ? "Menghitung..."
                      : formatMoney(
                          marketData?.market_price_usd ??
                            selectedCard.market_price_usd,
                          currency
                        )}
                  </p>
                  {marketData?.ebay_last_3 && marketData.ebay_last_3.length > 0 && (
                    <div className="mt-2.5 space-y-1 border-t border-white/10 pt-2 text-[11px] text-slate-300">
                      {marketData.ebay_last_3.map((s, idx) => (
                        <div key={s.id} className="flex justify-between">
                          <span>Sold #{idx + 1} ({s.date})</span>
                          <span className="font-semibold text-white">
                            {formatMoney(s.price_usd, currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  onClick={() => addSelectedCardToPortfolio("Raw")}
                  className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-500"
                >
                  + Simpan ke Portofolio
                </button>
              </div>

              {/* Right Column: Chart + PSA 10 to 1 + Sources */}
              <div className="space-y-5 md:col-span-8">
                {/* Price Chart */}
                {loadingMarket ? (
                  <div className="flex h-44 items-center justify-center rounded-xl border border-white/10 bg-slate-900/60 text-xs text-slate-400">
                    Memuat grafik harga &amp; data eBay...
                  </div>
                ) : (
                  <PriceChartSVG
                    points={marketData?.chart || []}
                    currency={currency}
                  />
                )}

                {/* External Market Links */}
                {marketData?.links && (
                  <div className="flex flex-wrap gap-2">
                    {[
                      { label: "eBay Sold", href: marketData.links.ebay },
                      { label: "SNKRDUNK", href: marketData.links.snkrdunk },
                      { label: "TCGplayer", href: marketData.links.tcgplayer },
                      { label: "Collectr", href: marketData.links.collectr },
                      {
                        label: "PriceCharting",
                        href: marketData.links.pricecharting,
                      },
                    ].map((link) => (
                      <a
                        key={link.label}
                        href={link.href}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border border-white/10 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:border-cyan-400/50 hover:bg-slate-800"
                      >
                        {link.label} ↗
                      </a>
                    ))}
                  </div>
                )}

                {/* PSA 10 down to PSA 1 Breakdown */}
                <div className="rounded-xl border border-white/10 bg-slate-900/70 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white">
                      Estimasi Harga Grade (Raw &amp; PSA 10 – PSA 1)
                    </h3>
                    <span className="text-[11px] text-slate-400">
                      Klik grade untuk tambah
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {(marketData?.psa_grades || []).map((g) => (
                      <button
                        key={g.grade}
                        onClick={() =>
                          addSelectedCardToPortfolio(g.grade, g.price_usd)
                        }
                        className="flex flex-col rounded-lg border border-white/10 bg-slate-950/70 p-2.5 text-left transition hover:border-indigo-400"
                      >
                        <span className="text-[11px] font-bold text-indigo-300">
                          {g.grade}
                        </span>
                        <span className="mt-0.5 text-sm font-bold text-white">
                          {formatMoney(g.price_usd, currency)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Multi-Source Sales History (eBay, SNKRDUNK, TCGplayer, Collectr) */}
                <div className="rounded-xl border border-white/10 bg-slate-900/70 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <h3 className="text-sm font-bold text-white">
                      Riwayat Transaksi &amp; Sumber Harga
                    </h3>
                    <select
                      value={sortOrder}
                      onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                      className="rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200"
                    >
                      <option value="newest">Terbaru</option>
                      <option value="highest">Harga Tertinggi</option>
                      <option value="lowest">Harga Terendah</option>
                    </select>
                  </div>

                  {/* Source Pills */}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {(
                      [
                        "Semua",
                        "eBay",
                        "SNKRDUNK",
                        "TCGplayer",
                        "Collectr",
                      ] as const
                    ).map((src) => (
                      <button
                        key={src}
                        onClick={() => setSourceFilter(src)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                          sourceFilter === src
                            ? "bg-indigo-600 text-white"
                            : "border border-white/10 bg-slate-950 text-slate-300 hover:bg-slate-800"
                        }`}
                      >
                        {src}
                      </button>
                    ))}
                  </div>

                  <div className="mt-3 space-y-2 max-h-60 overflow-y-auto pr-1">
                    {filteredSales.map((sale) => (
                      <a
                        key={sale.id}
                        href={sale.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between gap-3 rounded-lg border border-white/5 bg-slate-950/70 px-3 py-2 text-xs hover:border-indigo-500/40"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
                              {sale.source}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {sale.date} • {sale.grade}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-slate-200">
                            {sale.title}
                          </p>
                        </div>
                        <span className="shrink-0 font-bold text-emerald-400">
                          {formatMoney(sale.price_usd, currency)}
                        </span>
                      </a>
                    ))}
                    {filteredSales.length === 0 && (
                      <p className="py-4 text-center text-xs text-slate-400">
                        Tidak ada transaksi untuk filter ini.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MANUAL ADD / EDIT MODAL (With Photo Upload + URL + Preview) */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/15 bg-[#0f172a] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-white">
                {editingId ? "Edit Item Koleksi" : "Tambah Item Manual"}
              </h2>
              <button
                onClick={() => setIsFormOpen(false)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Tutup ✕
              </button>
            </div>

            <form onSubmit={saveFormItem} className="space-y-4">
              {/* Photo Upload & Preview */}
              <div className="flex items-center gap-4 rounded-xl border border-white/10 bg-slate-950/70 p-3">
                <div className="h-24 w-18 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-slate-900">
                  {formImageUrl ? (
                    <img
                      src={formImageUrl}
                      alt="Preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[10px] text-slate-500">
                      Preview
                    </div>
                  )}
                </div>
                <div className="flex-1 space-y-2">
                  <label className="block text-xs font-semibold text-slate-300">
                    Foto Kartu (Upload / URL)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                    >
                      Pilih Foto dari Galeri
                    </button>
                    {formImageUrl && (
                      <button
                        type="button"
                        onClick={() => setFormImageUrl("")}
                        className="rounded-lg border border-rose-500/40 px-2.5 py-1.5 text-xs text-rose-300 hover:bg-rose-500/10"
                      >
                        Hapus Foto
                      </button>
                    )}
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <input
                    type="url"
                    value={formImageUrl.startsWith("data:") ? "" : formImageUrl}
                    onChange={(e) => setFormImageUrl(e.target.value)}
                    placeholder="Atau tempel link URL gambar (https://...)"
                    className="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-1.5 text-base text-white placeholder-slate-500 md:text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Nama Kartu / Produk *
                </label>
                <input
                  required
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Contoh: Charizard ex 199/165"
                  className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-base text-white md:text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    TCG
                  </label>
                  <select
                    value={formGame}
                    onChange={(e) =>
                      setFormGame(
                        e.target.value as "pokemon" | "onepiece" | "yugioh"
                      )
                    }
                    className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-base text-white md:text-sm"
                  >
                    <option value="pokemon">Pokémon</option>
                    <option value="onepiece">One Piece</option>
                    <option value="yugioh">Yu-Gi-Oh!</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Bahasa
                  </label>
                  <select
                    value={formLang}
                    onChange={(e) =>
                      setFormLang(e.target.value as "EN" | "JP")
                    }
                    className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-base text-white md:text-sm"
                  >
                    <option value="EN">English (EN)</option>
                    <option value="JP">Japanese (JP)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Nama Set
                  </label>
                  <input
                    type="text"
                    value={formSet}
                    onChange={(e) => setFormSet(e.target.value)}
                    placeholder="151 / SV2a / OP05"
                    className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-base text-white md:text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Nomor Kartu
                  </label>
                  <input
                    type="text"
                    value={formNumber}
                    onChange={(e) => setFormNumber(e.target.value)}
                    placeholder="199/165"
                    className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-base text-white md:text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Grade / Kondisi
                  </label>
                  <select
                    value={formGrade}
                    onChange={(e) => setFormGrade(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-base text-white md:text-sm"
                  >
                    {GRADE_OPTIONS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Jumlah (Qty)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={formQty}
                    onChange={(e) => setFormQty(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-base text-white md:text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Harga Beli (USD)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={formBuyUsd}
                    onChange={(e) => setFormBuyUsd(e.target.value)}
                    placeholder="0.00"
                    className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-base text-white md:text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Harga Market (USD)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={formMarketUsd}
                    onChange={(e) => setFormMarketUsd(e.target.value)}
                    placeholder="0.00"
                    className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-base text-white md:text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="rounded-xl border border-white/10 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-500"
                >
                  Simpan Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
