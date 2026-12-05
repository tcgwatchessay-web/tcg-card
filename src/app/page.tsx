"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import {
  Home, Box, Plus, ReceiptText, Wallet, Search, X, ChevronLeft,
  ChevronRight, TrendingUp, Layers, Package, Pencil, Trash2,
  Download, Lock, ExternalLink, Loader2, Upload, Image as ImageIcon, ZoomIn, RefreshCw,
  BarChart3, AlertTriangle
} from "lucide-react";
import { detectCardLanguage } from "@/lib/card-lang";

const TODAY = new Date().toISOString().slice(0, 10);
const CURRENT_MONTH = TODAY.slice(0, 7);

const SOURCES = [
  { id: "ALL", label: "Semua" },
  { id: "EBAY", label: "eBay" },
  { id: "SNKRDUNK", label: "SNKRDUNK" },
  { id: "TCGPLAYER", label: "TCGplayer" },
  { id: "COLLECTR", label: "Collectr" },
];

const DETAIL_GRADES = [
  { id: "RAW", label: "RAW" },
  { id: "PSA 10", label: "PSA 10" },
  { id: "CGC 10", label: "CGC 10" },
  { id: "BGS 10", label: "BGS 10" },
  { id: "PSA 9", label: "PSA 9" },
  { id: "CGC 9.5", label: "CGC 9.5" },
  { id: "PSA 8", label: "PSA 8" },
  { id: "PSA 7", label: "PSA 7" },
  { id: "PSA 6", label: "PSA 6" },
  { id: "PSA 5", label: "PSA 5" },
  { id: "PSA 4", label: "PSA 4" },
  { id: "PSA 3", label: "PSA 3" },
  { id: "PSA 2", label: "PSA 2" },
  { id: "PSA 1", label: "PSA 1" },
];

const GRADING_COMPANIES = ["PSA", "CGC", "BGS", "ARS", "SGC"];
const GRADING_SCALE: Record<string, string[]> = {
  PSA: ["10", "9", "8.5", "8", "7.5", "7", "6.5", "6", "5.5", "5", "4.5", "4", "3.5", "3", "2.5", "2", "1.5", "1"],
  CGC: ["10 Pristine", "10 Gem Mint", "9.5", "9", "8.5", "8", "7.5", "7", "6.5", "6", "5.5", "5", "4.5", "4", "3.5", "3", "2.5", "2", "1.5", "1"],
  BGS: ["10 Black Label", "10 Pristine", "9.5", "9", "8.5", "8", "7.5", "7", "6.5", "6", "5.5", "5", "4.5", "4", "3.5", "3", "2.5", "2", "1.5", "1"],
  ARS: ["10+", "10", "9", "8", "7", "6", "5", "4", "3", "2", "1"],
  SGC: ["10", "9.5", "9", "8.5", "8", "7.5", "7", "6.5", "6", "5.5", "5", "4.5", "4", "3.5", "3", "2.5", "2", "1.5", "1"],
};

const GRADE_MULTIPLIERS: Record<string, number> = {
  RAW: 1.0,
  "PSA 10": 3.15,
  "CGC 10": 2.85,
  "BGS 10": 5.2,
  "PSA 9": 1.65,
  "CGC 9.5": 2.05,
  "PSA 8": 1.25,
  "PSA 7": 1.05,
  "PSA 6": 0.85,
  "PSA 5": 0.72,
  "PSA 4": 0.6,
  "PSA 3": 0.5,
  "PSA 2": 0.4,
  "PSA 1": 0.32,
};

function formatIDR(n: number) {
  return "Rp " + Math.round(Number(n || 0)).toLocaleString("id-ID");
}
function formatShortIDR(n: number) {
  const val = Number(n || 0);
  const sign = val < 0 ? "-" : "";
  const abs = Math.abs(val);
  if (abs >= 1000000) return sign + "Rp " + (abs / 1000000).toFixed(2).replace(".", ",") + "M";
  if (abs >= 1000) return sign + "Rp " + Math.round(abs / 1000) + "K";
  return sign + "Rp " + abs;
}
function formatDots(v: string | number) {
  const d = String(v ?? "").replace(/\D/g, "");
  return d ? d.replace(/\B(?=(\d{3})+(?!\d))/g, ".") : "";
}
function parseDots(v: string) {
  const d = String(v ?? "").replace(/\D/g, "");
  return d ? Number(d) : 0;
}
function getPriceForGrade(rawPrice: number, grade: string) {
  const base = Math.max(10000, Number(rawPrice || 85000));
  if (GRADE_MULTIPLIERS[grade]) return Math.round(base * GRADE_MULTIPLIERS[grade]);
  const g = String(grade || "").toUpperCase();
  if (g.includes("BLACK LABEL") || g.includes("PRISTINE")) return Math.round(base * 5.2);
  if (g.includes("10")) return Math.round(base * 3.15);
  if (g.includes("9.5")) return Math.round(base * 2.05);
  if (g.includes("9")) return Math.round(base * 1.65);
  return base;
}
function getSourceBadge(src: string) {
  if (src === "EBAY") return "bg-blue-100 text-blue-700";
  if (src === "SNKRDUNK") return "bg-rose-100 text-rose-700";
  if (src === "TCGPLAYER") return "bg-emerald-100 text-emerald-700";
  if (src === "COLLECTR") return "bg-violet-100 text-violet-700";
  return "bg-slate-100 text-slate-700";
}
function upgradeCardImage(rawUrl: string) {
  const url = String(rawUrl || "").trim();
  if (!url) return "";
  if (url.includes("i.ebayimg.com")) {
    return url.replace(/\/s-l\d+\.(jpg|jpeg|png|webp)$/i, "/s-l1600.$1");
  }
  if (url.includes("assets.tcgdex.net")) {
    if (url.endsWith("/low.webp") || url.endsWith("/low.png")) {
      return url.replace(/\/low\.(webp|png)$/i, "/high.webp");
    }
    if (!/\.(webp|png|jpg|jpeg)$/i.test(url)) {
      return `${url.replace(/\/$/, "")}/high.webp`;
    }
  }
  if (url.includes("images.pokemontcg.io") && url.endsWith(".png") && !url.endsWith("_hires.png")) {
    return url.replace(/\.png$/i, "_hires.png");
  }
  return url;
}

function cleanOrphanedTransactions(nextCards: any[], nextSales: any[], nextTx: any[]) {
  const activeCardIds = new Set(
    nextCards
      .filter((c) => c.status === "AVAILABLE" && Number(c.quantity || 0) > 0)
      .map((c) => c.id)
  );
  const soldCardIds = new Set(nextSales.map((s) => s.cardId).filter(Boolean));
  const activeSaleIds = new Set(nextSales.map((s) => s.id));

  return nextTx.filter((t) => {
    if (t.referenceType === "CARD_PURCHASE" && t.referenceId) {
      return activeCardIds.has(t.referenceId) || soldCardIds.has(t.referenceId);
    }
    if (t.referenceType === "CARD_SALE" && t.referenceId) {
      return activeSaleIds.has(t.referenceId);
    }
    return true;
  });
}

export default function TCGVaultApp() {
  const [cards, setCards] = useState<any[]>([]);
  const [sales, setSales] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const [tab, setTab] = useState<"home" | "collection" | "sold" | "finance">("home");
  const [page, setPage] = useState<"home" | "collection" | "sold" | "finance" | "search" | "detail">("home");
  const [toast, setToast] = useState("");

  // Home & Search states
  const [homeSource, setHomeSource] = useState("ALL");
  const [homeMoverTab, setHomeMoverTab] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchTcg, setSearchTcg] = useState("Semua");
  const [searchLang, setSearchLang] = useState("ALL"); // ALL | EN | JP
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);

  // Refs to prevent race conditions, cache search/market results, & trigger instant mobile keyboard on 1st tap
  const searchAbortRef = useRef<AbortController | null>(null);
  const searchReqIdRef = useRef<number>(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const lastSearchKeyRef = useRef<string>("");
  const searchCacheRef = useRef<Map<string, any[]>>(new Map());
  const marketCacheRef = useRef<Map<string, any>>(new Map());

  // Detail & Market API states
  const [detailCard, setDetailCard] = useState<any>(null);
  const [detailOrigin, setDetailOrigin] = useState<"search" | "collection" | "home">("collection");
  const [detailGrade, setDetailGrade] = useState("RAW");
  const [detailSource, setDetailSource] = useState("ALL");
  const [detailListMode, setDetailListMode] = useState<"SOLD" | "LISTING">("SOLD");
  const [detailSort, setDetailSort] = useState("NEWEST");
  const [chartRange, setChartRange] = useState<"1M" | "3M" | "1Y">("3M");
  const [hoveredChartIdx, setHoveredChartIdx] = useState<number | null>(null);
  const [marketData, setMarketData] = useState<any>(null);
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketRefreshTick, setMarketRefreshTick] = useState(0);
  const [zoomedImg, setZoomedImg] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{
    type: "card" | "sale" | "tx";
    id: string;
    name: string;
    detail?: string;
  } | null>(null);
  const [financeChartMode, setFinanceChartMode] = useState<"DAILY" | "MONTHLY">("DAILY");
  const [hoveredFinIdx, setHoveredFinIdx] = useState<number | null>(null);

  const savedScrollYRef = useRef<number>(0);

  // Collection filters
  const [colSearch, setColSearch] = useState("");
  const [colTcg, setColTcg] = useState("Semua TCG");
  const [colCat, setColCat] = useState("ALL");

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [editCardId, setEditCardId] = useState<string | null>(null);
  const [lockTcgField, setLockTcgField] = useState(false);
  const [fTcg, setFTcg] = useState("Pokémon");
  const [fCat, setFCat] = useState("RAW");
  const [fComp, setFComp] = useState("PSA");
  const [fGradeVal, setFGradeVal] = useState("10");
  const [fName, setFName] = useState("");
  const [fSet, setFSet] = useState("");
  const [fNumber, setFNumber] = useState("");
  const [fLang, setFLang] = useState<"EN" | "JP">("EN");
  const [fQty, setFQty] = useState("1");
  const [fBuy, setFBuy] = useState("");
  const [fTarget, setFTarget] = useState("");
  const [fBatch, setFBatch] = useState("");
  const [fImg, setFImg] = useState("");
  const [fAvg, setFAvg] = useState(false);

  const [sellTarget, setSellTarget] = useState<any>(null);
  const [sDate, setSDate] = useState(TODAY);
  const [sQty, setSQty] = useState("1");
  const [sPrice, setSPrice] = useState("");

  const [showBatchModal, setShowBatchModal] = useState(false);
  const [bName, setBName] = useState("");
  const [bShip, setBShip] = useState("");
  const [editBatchId, setEditBatchId] = useState("");

  const [showTxModal, setShowTxModal] = useState(false);
  const [txType, setTxType] = useState<"EXPENSE" | "INCOME">("EXPENSE");
  const [txCat, setTxCat] = useState("");
  const [txAmt, setTxAmt] = useState("");
  const [txDesc, setTxDesc] = useState("");
  const [txDate, setTxDate] = useState(TODAY);

  const syncReadyRef = useRef(false);
  const skipNextPushRef = useRef(false);
  const lastRemoteUpdatedRef = useRef<string>("");

  const pushVaultToCloud = useCallback(
    async (nextCards: any[], nextSales: any[], nextTx: any[], nextBatches: any[]) => {
      try {
        const res = await fetch("/api/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            vaultId: "default",
            cards: nextCards,
            sales: nextSales,
            transactions: nextTx,
            batches: nextBatches,
          }),
        });
        const json = await res.json();
        if (json?.ok && json?.updated_at) {
          lastRemoteUpdatedRef.current = String(json.updated_at);
        }
      } catch {
        // tetap aman tersimpan di localStorage jika offline
      }
    },
    []
  );

  const pullVaultFromCloud = useCallback(
    async (isInitial: boolean) => {
      try {
        const res = await fetch("/api/sync?vaultId=default", { cache: "no-store" });
        const remote = await res.json();
        if (!remote?.ok) {
          if (isInitial) syncReadyRef.current = true;
          return;
        }

        const rCards = Array.isArray(remote.cards) ? remote.cards : [];
        const rSales = Array.isArray(remote.sales) ? remote.sales : [];
        const rTx = Array.isArray(remote.transactions) ? remote.transactions : [];
        const rBatches = Array.isArray(remote.batches) ? remote.batches : [];
        const remoteHasData =
          Boolean(remote.exists) &&
          (rCards.length > 0 || rSales.length > 0 || rTx.length > 0 || rBatches.length > 0);

        if (isInitial) {
          let lCards: any[] = [];
          let lSales: any[] = [];
          let lTx: any[] = [];
          let lBatches: any[] = [];
          try {
            lCards = JSON.parse(localStorage.getItem("tcgvault_v31_cards") || "[]");
            lSales = JSON.parse(localStorage.getItem("tcgvault_v31_sales") || "[]");
            lTx = JSON.parse(localStorage.getItem("tcgvault_v31_tx") || "[]");
            lBatches = JSON.parse(localStorage.getItem("tcgvault_v31_batches") || "[]");
          } catch {}
          lTx = cleanOrphanedTransactions(lCards, lSales, lTx);
          const localHasData =
            lCards.length > 0 || lSales.length > 0 || lTx.length > 0 || lBatches.length > 0;

          if (remoteHasData) {
            const cleanedRTx = cleanOrphanedTransactions(rCards, rSales, rTx);
            const hadOrphans = cleanedRTx.length !== rTx.length;
            skipNextPushRef.current = !hadOrphans;
            lastRemoteUpdatedRef.current = String(remote.updated_at || "");
            setCards(rCards);
            setSales(rSales);
            setTransactions(cleanedRTx);
            setBatches(rBatches);
            localStorage.setItem("tcgvault_v31_cards", JSON.stringify(rCards));
            localStorage.setItem("tcgvault_v31_sales", JSON.stringify(rSales));
            localStorage.setItem("tcgvault_v31_tx", JSON.stringify(cleanedRTx));
            localStorage.setItem("tcgvault_v31_batches", JSON.stringify(rBatches));
            if (hadOrphans) {
              await pushVaultToCloud(rCards, rSales, cleanedRTx, rBatches);
            }
          } else if (localHasData) {
            // Migrasi otomatis data lama di laptop ke Supabase
            await pushVaultToCloud(lCards, lSales, lTx, lBatches);
          }
          syncReadyRef.current = true;
          return;
        }

        // Background sync saat pindah tab/perangkat
        const remoteTs = String(remote.updated_at || "");
        if (remote.exists && remoteTs && remoteTs !== lastRemoteUpdatedRef.current) {
          skipNextPushRef.current = true;
          lastRemoteUpdatedRef.current = remoteTs;
          setCards(rCards);
          setSales(rSales);
          setTransactions(rTx);
          setBatches(rBatches);
          localStorage.setItem("tcgvault_v31_cards", JSON.stringify(rCards));
          localStorage.setItem("tcgvault_v31_sales", JSON.stringify(rSales));
          localStorage.setItem("tcgvault_v31_tx", JSON.stringify(rTx));
          localStorage.setItem("tcgvault_v31_batches", JSON.stringify(rBatches));
        }
      } catch {
        if (isInitial) syncReadyRef.current = true;
      }
    },
    [pushVaultToCloud]
  );

  useEffect(() => {
    try {
      const initCards = JSON.parse(localStorage.getItem("tcgvault_v31_cards") || "[]");
      const initSales = JSON.parse(localStorage.getItem("tcgvault_v31_sales") || "[]");
      const initTx = cleanOrphanedTransactions(
        initCards,
        initSales,
        JSON.parse(localStorage.getItem("tcgvault_v31_tx") || "[]")
      );
      setCards(initCards);
      setSales(initSales);
      setTransactions(initTx);
      setBatches(JSON.parse(localStorage.getItem("tcgvault_v31_batches") || "[]"));
    } catch {}
    setHydrated(true);
    pullVaultFromCloud(true);
  }, [pullVaultFromCloud]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "visible" && syncReadyRef.current) {
        pullVaultFromCloud(false);
      }
    };
    const handleFocus = () => {
      if (syncReadyRef.current) {
        pullVaultFromCloud(false);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
    };
  }, [pullVaultFromCloud]);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem("tcgvault_v31_cards", JSON.stringify(cards));
    localStorage.setItem("tcgvault_v31_sales", JSON.stringify(sales));
    localStorage.setItem("tcgvault_v31_tx", JSON.stringify(transactions));
    localStorage.setItem("tcgvault_v31_batches", JSON.stringify(batches));

    if (!syncReadyRef.current) return;
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      return;
    }

    const timer = setTimeout(() => {
      pushVaultToCloud(cards, sales, transactions, batches);
    }, 350);
    return () => clearTimeout(timer);
  }, [cards, sales, transactions, batches, hydrated, pushVaultToCloud]);

  // Safe, abortable & cached catalog search
  const runCatalogSearch = useCallback(async (q: string, tcgFilter: string, langFilter: string, force = false) => {
    const clean = q.trim();
    const cacheKey = `${clean.toLowerCase()}|${tcgFilter}|${langFilter}`;

    if (searchAbortRef.current) {
      searchAbortRef.current.abort();
    }
    const reqId = ++searchReqIdRef.current;

    if (!clean) {
      lastSearchKeyRef.current = "";
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }

    // Serve immediately from client memory cache if already fetched (0ms when pressing Back or toggling back!)
    if (!force && searchCacheRef.current.has(cacheKey)) {
      lastSearchKeyRef.current = cacheKey;
      setSearchResults(searchCacheRef.current.get(cacheKey) || []);
      setSearchLoading(false);
      return;
    }

    const controller = new AbortController();
    searchAbortRef.current = controller;
    lastSearchKeyRef.current = cacheKey;

    const gameParam =
      tcgFilter === "Pokémon" ? "POKEMON" :
      tcgFilter === "One Piece" ? "ONE_PIECE" :
      tcgFilter === "Yu-Gi-Oh!" ? "YUGIOH" : "ALL";

    setSearchLoading(true);
    try {
      const res = await fetch(
        `/api/catalog/search?q=${encodeURIComponent(clean)}&game=${gameParam}&lang=${langFilter}`,
        { signal: controller.signal }
      );
      const data = await res.json();
      if (reqId !== searchReqIdRef.current) return;
      const rows = Array.isArray(data.results) ? data.results : [];
      searchCacheRef.current.set(cacheKey, rows);
      setSearchResults(rows);
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      if (reqId === searchReqIdRef.current) {
        lastSearchKeyRef.current = "";
        setSearchResults([]);
      }
    } finally {
      if (reqId === searchReqIdRef.current) setSearchLoading(false);
    }
  }, []);

  // Debounced auto-search ONLY when searchQuery, searchTcg, or searchLang actually changes (NEVER on Back!)
  useEffect(() => {
    if (page !== "search") return;
    const clean = searchQuery.trim();
    if (!clean) {
      if (searchAbortRef.current) searchAbortRef.current.abort();
      searchReqIdRef.current++;
      lastSearchKeyRef.current = "";
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }
    const currentKey = `${clean.toLowerCase()}|${searchTcg}|${searchLang}`;
    if (lastSearchKeyRef.current === currentKey) {
      return;
    }
    const timer = setTimeout(() => {
      runCatalogSearch(searchQuery, searchTcg, searchLang);
    }, 350);
    return () => clearTimeout(timer);
  }, [page, searchQuery, searchTcg, searchLang, runCatalogSearch]);

  // Strict client-side guard so Pokémon filter NEVER displays One Piece / Yu-Gi-Oh!
  const visibleSearchResults = searchResults.filter((c) => {
    const tcgVal = c.tcg || (c.game === "onepiece" ? "One Piece" : c.game === "yugioh" ? "Yu-Gi-Oh!" : "Pokémon");
    const langVal = detectCardLanguage(c);
    if (searchTcg !== "Semua" && tcgVal !== searchTcg) return false;
    if (searchLang !== "ALL" && langVal !== searchLang) return false;
    return true;
  });

  // Fetch Market Data saat buka detail / ganti grade (with instant client cache)
  useEffect(() => {
    if (page !== "detail" || !detailCard) return;
    let cancelled = false;
    async function loadMarket() {
      const rawBase = detailCard.rawPrice || detailCard.targetPrice || 0;
      const lang = detectCardLanguage(detailCard);
      const setParam = detailCard.set || detailCard.set_name || "";
      const numParam = detailCard.number || detailCard.card_number || "";
      const mKey = `${(detailCard.name || "").toLowerCase()}|${setParam.toLowerCase()}|${numParam.toLowerCase()}|${detailGrade}|${lang}`;

      if (marketRefreshTick === 0 && marketCacheRef.current.has(mKey)) {
        setMarketData(marketCacheRef.current.get(mKey));
        setMarketLoading(false);
        return;
      }

      setMarketLoading(true);
      try {
        const refreshParam = marketRefreshTick > 0 ? "&refresh=1" : "";
        const url = `/api/market?name=${encodeURIComponent(detailCard.name || "")}&set=${encodeURIComponent(setParam)}&number=${encodeURIComponent(numParam)}&grade=${encodeURIComponent(detailGrade)}&lang=${encodeURIComponent(lang)}&rawPrice=${rawBase}${refreshParam}`;
        const res = await fetch(url);
        const json = await res.json();
        if (!cancelled) {
          marketCacheRef.current.set(mKey, json);
          setMarketData(json);
        }
      } catch {
        if (!cancelled) setMarketData(null);
        setMarketRefreshTick(0);
      } finally {
        if (!cancelled) setMarketLoading(false);
      }
    }
    loadMarket();
    return () => { cancelled = true; };
  }, [page, detailCard, detailGrade, marketRefreshTick]);

  function openDetail(card: any, origin: "search" | "collection" | "home", initialGrade = "RAW") {
    savedScrollYRef.current = window.scrollY;
    setDetailCard(card);
    setDetailOrigin(origin);
    setDetailGrade(initialGrade);
    setDetailSource("ALL");
    setDetailListMode("SOLD");
    setChartRange("3M");
    setHoveredChartIdx(null);
    setMarketData(null);
    setMarketRefreshTick(0);
    setPage("detail");
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }

  function closeDetail() {
    const targetPage = detailOrigin === "search" ? "search" : detailOrigin === "home" ? "home" : tab;
    const y = savedScrollYRef.current;
    setPage(targetPage);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.scrollTo({ top: y, behavior: "instant" as ScrollBehavior });
      });
    });
  }

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2500);
  }

  function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === "string") {
        setFImg(ev.target.result);
        notify("Foto berhasil dipilih!");
      }
    };
    reader.readAsDataURL(file);
  }

  function openAddModal(editId: string | null = null, prefill: any = null, defaultGrade = "RAW", lockTcg = false) {
    const ex = editId ? cards.find((c) => c.id === editId) : null;
    const pf = ex || prefill || {};
    const type = ex ? ex.cardType : defaultGrade !== "RAW" ? "SLAB" : "RAW";
    setEditCardId(editId);
    setLockTcgField(lockTcg);
    setFTcg(pf.tcg || "Pokémon");
    setFCat(type);
    setFComp("PSA");
    setFGradeVal(defaultGrade.startsWith("PSA ") ? defaultGrade.replace("PSA ", "") : "10");
    setFName(pf.name || "");
    setFSet(pf.set || pf.set_name || "");
    setFNumber(pf.number || pf.card_number || "");
    setFLang(
      ex
        ? detectCardLanguage(ex)
        : prefill
        ? detectCardLanguage(prefill)
        : "EN"
    );
    setFQty(ex ? String(ex.quantity) : "1");
    setFBuy(ex ? formatDots(ex.baseBuyPrice) : "");
    const suggestedPrice =
      (soldMarketPrice || activeMarketPrice) && prefill
        ? soldMarketPrice || activeMarketPrice
        : pf.rawPrice
        ? getPriceForGrade(pf.rawPrice, defaultGrade)
        : 0;
    setFTarget(ex ? formatDots(ex.targetPrice) : suggestedPrice ? formatDots(suggestedPrice) : "");
    setFBatch(ex?.batchId || "");
    setFImg(pf.imageUrl || pf.image_url || "");
    setFAvg(ex ? Boolean(ex.averageCost) : type === "BOX" || type === "PACK");
    setShowAddModal(true);
  }

  function recalcBatchAndAvg(nextCards: any[], nextSales: any[], nextTx: any[], nextBatches: any[], batchId?: string, productKey?: string) {
    let updatedCards = [...nextCards];
    let updatedSales = [...nextSales];
    let updatedTx = [...nextTx];

    if (batchId) {
      const batch = nextBatches.find((b) => b.id === batchId);
      if (batch) {
        const bCards = updatedCards.filter((c) => c.batchId === batchId);
        const totalUnits = bCards.reduce((s, c) => s + Math.max(1, Number(c.initialQuantity || 1)), 0);
        const shipPerUnit = totalUnits > 0 ? Math.round(Number(batch.shippingCost || 0) / totalUnits) : 0;
        updatedCards = updatedCards.map((c) =>
          c.batchId === batchId ? { ...c, shippingPerUnit: shipPerUnit, buyPrice: Number(c.baseBuyPrice || 0) + shipPerUnit } : c
        );
        updatedSales = updatedSales.map((s) => {
          const parent = updatedCards.find((c) => c.id === s.cardId);
          return parent ? { ...s, buyPrice: parent.buyPrice } : s;
        });
        updatedTx = updatedTx.filter((t) => !(t.referenceId === batchId && t.referenceType === "BATCH_SHIPPING"));
        if (Number(batch.shippingCost || 0) > 0) {
          updatedTx.unshift({
            id: "tx_b_" + batchId,
            type: "EXPENSE",
            category: "Ongkir Luar Negeri / Batch",
            amount: Number(batch.shippingCost),
            date: batch.date || TODAY,
            desc: `Ongkir Batch: ${batch.name}`,
            referenceId: batchId,
            referenceType: "BATCH_SHIPPING",
          });
        }
      }
    }

    if (productKey) {
      const same = updatedCards.filter((c) => c.productKey === productKey);
      if (same.length > 0) {
        const totalCost = same.reduce((s, c) => s + (Number(c.baseBuyPrice || 0) + Number(c.shippingPerUnit || 0)) * Math.max(1, c.initialQuantity || 1), 0);
        const totalUnits = same.reduce((s, c) => s + Math.max(1, c.initialQuantity || 1), 0);
        const avg = Math.round(totalCost / Math.max(1, totalUnits));
        updatedCards = updatedCards.map((c) => (c.productKey === productKey ? { ...c, buyPrice: avg } : c));
        updatedSales = updatedSales.map((s) => (s.productKey === productKey ? { ...s, buyPrice: avg } : s));
      }
    }

    setCards(updatedCards);
    setSales(updatedSales);
    setTransactions(updatedTx);
  }

  function handleSaveCard(e: React.FormEvent) {
    e.preventDefault();
    const cond = fCat === "SLAB" ? `${fComp} ${fGradeVal}` : fCat === "BOX" ? "Sealed Box" : fCat === "PACK" ? "Booster Pack" : "RAW";
    const qty = Math.max(1, Number(fQty || 1));
    const baseBuyPrice = parseDots(fBuy);
    const targetPrice = parseDots(fTarget);
    const productKey = `${fCat}::${fName.trim().toLowerCase()}`;

    if (editCardId) {
      const nextCards = cards.map((c) =>
        c.id === editCardId
          ? { ...c, tcg: fTcg, cardType: fCat, condition: cond, name: fName.trim(), set: fSet.trim() || "-", number: fNumber.trim(), lang: fLang, language: fLang, quantity: qty, initialQuantity: qty, baseBuyPrice, buyPrice: baseBuyPrice, targetPrice, batchId: fBatch, imageUrl: fImg, averageCost: fAvg, productKey }
          : c
      );
      const nextTx = transactions.map((t) =>
        t.referenceId === editCardId && t.referenceType === "CARD_PURCHASE"
          ? { ...t, amount: baseBuyPrice * qty, desc: `Beli ${fName.trim()} (${cond}) x${qty}` }
          : t
      );
      recalcBatchAndAvg(nextCards, sales, nextTx, batches, fBatch || undefined, fAvg ? productKey : undefined);
      setShowAddModal(false);
      notify("Item & Keuangan diperbarui!");
    } else {
      const id = "c_" + Date.now();
      const detectedLang = detectCardLanguage({ lang: fLang, name: fName, set: fSet, number: fNumber, imageUrl: fImg });
      const newCard = {
        id, tcg: fTcg, cardType: fCat, condition: cond, name: fName.trim(), set: fSet.trim() || "-",
        number: fNumber.trim(), lang: detectedLang, language: detectedLang,
        quantity: qty, initialQuantity: qty, baseBuyPrice, shippingPerUnit: 0, buyPrice: baseBuyPrice,
        targetPrice, batchId: fBatch, imageUrl: fImg, averageCost: fAvg, productKey, status: "AVAILABLE", date: TODAY,
      };
      const nextCards = [newCard, ...cards];
      const nextTx = baseBuyPrice > 0
        ? [{ id: "tx_" + id, type: "EXPENSE", category: fCat === "BOX" || fCat === "PACK" ? "Restock Sealed" : "Restock Kartu", amount: baseBuyPrice * qty, date: TODAY, desc: `Beli ${fName.trim()} (${cond}) x${qty}`, referenceId: id, referenceType: "CARD_PURCHASE" }, ...transactions]
        : transactions;
      recalcBatchAndAvg(nextCards, sales, nextTx, batches, fBatch || undefined, fAvg ? productKey : undefined);
      setShowAddModal(false);
      setTab("collection");
      setPage("collection");
      notify(`${fName.trim()} masuk Collection!`);
    }
  }

  function handleDeleteCard(cardId: string) {
    const target = cards.find((c) => c.id === cardId);
    const nextCards = cards.filter((c) => c.id !== cardId);
    const rawNextTx = transactions.filter(
      (t) =>
        !(t.referenceId === cardId && t.referenceType === "CARD_PURCHASE") &&
        t.id !== "tx_" + cardId
    );
    const nextTx = cleanOrphanedTransactions(nextCards, sales, rawNextTx);
    recalcBatchAndAvg(nextCards, sales, nextTx, batches, target?.batchId || undefined);
    notify("Item & catatan modalnya dihapus.");
  }

  function handleConfirmSell(e: React.FormEvent) {
    e.preventDefault();
    if (!sellTarget) return;
    const qty = Math.min(sellTarget.quantity, Math.max(1, Number(sQty || 1)));
    const soldPrice = parseDots(sPrice);
    const saleId = "s_" + Date.now();

    const newSale = {
      id: saleId, cardId: sellTarget.id, batchId: sellTarget.batchId, productKey: sellTarget.productKey,
      cardName: sellTarget.name, set: sellTarget.set, cardType: sellTarget.cardType, condition: sellTarget.condition,
      imageUrl: sellTarget.imageUrl, quantity: qty, date: sDate || TODAY, buyPrice: sellTarget.buyPrice, soldPrice,
    };
    const nextCards = cards.map((c) =>
      c.id === sellTarget.id ? { ...c, quantity: c.quantity - qty, status: c.quantity - qty <= 0 ? "SOLD" : "AVAILABLE" } : c
    );
    const nextTx = [
      { id: "tx_" + saleId, type: "INCOME", category: "Penjualan TCG", amount: soldPrice * qty, date: sDate || TODAY, desc: `Terjual ${sellTarget.name} x${qty}`, referenceId: saleId, referenceType: "CARD_SALE" },
      ...transactions,
    ];
    setCards(nextCards);
    setSales([newSale, ...sales]);
    setTransactions(nextTx);
    setSellTarget(null);
    setTab("sold");
    setPage("sold");
    notify("Penjualan tercatat di List Sold & Keuangan!");
  }

  function handleDeleteSale(saleId: string) {
    const targetSale = sales.find((s) => s.id === saleId);
    const nextSales = sales.filter((s) => s.id !== saleId);
    let nextCards = [...cards];
    let nextTx = transactions.filter(
      (t) => !(t.referenceId === saleId && t.referenceType === "CARD_SALE") && t.id !== "tx_" + saleId
    );

    if (targetSale?.cardId) {
      const parentCard = nextCards.find((c) => c.id === targetSale.cardId);
      const otherSalesForCard = nextSales.filter((s) => s.cardId === targetSale.cardId);
      if (parentCard && Number(parentCard.quantity || 0) <= 0 && otherSalesForCard.length === 0) {
        nextCards = nextCards.filter((c) => c.id !== targetSale.cardId);
        nextTx = nextTx.filter(
          (t) =>
            !(t.referenceId === targetSale.cardId && t.referenceType === "CARD_PURCHASE") &&
            t.id !== "tx_" + targetSale.cardId
        );
      } else if (parentCard && Number(parentCard.quantity || 0) > 0) {
        const remainingUnits =
          Number(parentCard.quantity || 0) +
          otherSalesForCard.reduce((sum, s) => sum + Number(s.quantity || 1), 0);
        nextTx = nextTx.map((t) =>
          t.referenceId === targetSale.cardId && t.referenceType === "CARD_PURCHASE"
            ? { ...t, amount: Number(parentCard.baseBuyPrice || 0) * remainingUnits }
            : t
        );
      }
    }

    nextTx = cleanOrphanedTransactions(nextCards, nextSales, nextTx);
    recalcBatchAndAvg(nextCards, nextSales, nextTx, batches, targetSale?.batchId || undefined);
    notify("Data Sold & catatan modal terkait dihapus.");
  }

  function handleDeleteTransaction(txId: string) {
    setTransactions(transactions.filter((t) => t.id !== txId));
    notify("Catatan transaksi dihapus.");
  }

  function handleSaveBatch(e: React.FormEvent) {
    e.preventDefault();
    const ship = parseDots(bShip);
    let nextBatches = [...batches];
    let targetId = editBatchId;
    if (editBatchId) {
      nextBatches = nextBatches.map((b) => (b.id === editBatchId ? { ...b, name: bName.trim(), shippingCost: ship } : b));
    } else {
      targetId = "b_" + Date.now();
      nextBatches.unshift({ id: targetId, name: bName.trim(), shippingCost: ship, date: TODAY });
    }
    setBatches(nextBatches);
    recalcBatchAndAvg(cards, sales, transactions, nextBatches, targetId);
    setBName("");
    setBShip("");
    setEditBatchId("");
    notify("Ongkir batch otomatis dibagi rata!");
  }

  async function exportExcel(type: "sold" | "finance", rows: any[]) {
    const res = await fetch("/api/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, period: CURRENT_MONTH, rows }),
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `TCGVault-${type}-${CURRENT_MONTH}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const activeCards = cards.filter((c) => c.status === "AVAILABLE" && c.quantity > 0);
  const filteredCol = activeCards.filter((c) => {
    const okTcg = colTcg === "Semua TCG" || c.tcg === colTcg;
    const okCat = colCat === "ALL" || c.cardType === colCat;
    const okQ = !colSearch || c.name.toLowerCase().includes(colSearch.toLowerCase());
    return okTcg && okCat && okQ;
  });

  const totalModal = activeCards.reduce((s, c) => s + c.buyPrice * c.quantity, 0);
  const totalStockVal = activeCards.reduce((s, c) => s + c.targetPrice * c.quantity, 0);
  const totalInc = transactions.filter((t) => t.type === "INCOME").reduce((s, t) => s + t.amount, 0);
  const totalExp = transactions.filter((t) => t.type === "EXPENSE").reduce((s, t) => s + t.amount, 0);
  const netProfit = totalInc > 0 ? totalInc - totalExp : 0;

  const resolvedDetailLang = detailCard ? detectCardLanguage(detailCard) : "EN";
  const isDetailJP = resolvedDetailLang === "JP";
  const detailSourcesList = isDetailJP
    ? SOURCES.filter((s) => s.id !== "TCGPLAYER")
    : SOURCES.filter((s) => s.id !== "SNKRDUNK");

  const fallbackGradePrice = getPriceForGrade(detailCard?.rawPrice || detailCard?.targetPrice || 85000, detailGrade);
  const snkrdunkHasSold = Boolean(marketData?.platformMedians?.SNKRDUNK > 0);
  const snkrdunkHasListing = Boolean(marketData?.listingMedians?.SNKRDUNK > 0);
  const soldMarketPrice =
    detailSource === "SNKRDUNK" && isDetailJP
      ? marketData?.platformMedians?.SNKRDUNK || marketData?.listingMedians?.SNKRDUNK || 0
      : detailSource === "TCGPLAYER" && !isDetailJP
      ? marketData?.platformMedians?.TCGPLAYER || fallbackGradePrice
      : detailSource === "COLLECTR" && marketData?.platformMedians?.COLLECTR
      ? marketData.platformMedians.COLLECTR
      : marketData?.platformMedians?.EBAY || marketData?.marketPriceIdr || fallbackGradePrice;

  const listingMarketPrice =
    detailSource === "SNKRDUNK" && isDetailJP
      ? marketData?.listingMedians?.SNKRDUNK || 0
      : detailSource === "TCGPLAYER" && !isDetailJP
      ? marketData?.listingMedians?.TCGPLAYER || marketData?.platformMedians?.TCGPLAYER || 0
      : detailSource === "EBAY"
      ? marketData?.listingMedians?.EBAY || 0
      : marketData?.listingMedians?.ALL || marketData?.listingMedians?.EBAY || 0;

  const lowestActiveListingPrice =
    detailSource === "SNKRDUNK" && isDetailJP
      ? marketData?.lowestListingPrice?.SNKRDUNK || 0
      : detailSource === "TCGPLAYER" && !isDetailJP
      ? marketData?.lowestListingPrice?.TCGPLAYER || 0
      : detailSource === "EBAY"
      ? marketData?.lowestListingPrice?.EBAY || 0
      : marketData?.lowestListingPrice?.ALL || 0;

  const activeMarketPrice =
    detailListMode === "LISTING" && detailSource !== "COLLECTR"
      ? listingMarketPrice
      : soldMarketPrice;

  const activeTop3 =
    detailListMode === "LISTING"
      ? detailSource === "SNKRDUNK" && isDetailJP
        ? marketData?.snkrdunkListingsTop3 || []
        : detailSource === "TCGPLAYER" && !isDetailJP
        ? marketData?.tcgplayerTop3 || []
        : marketData?.ebayListingsTop3 || []
      : detailSource === "SNKRDUNK" && isDetailJP
      ? marketData?.snkrdunkTop3 || []
      : detailSource === "TCGPLAYER" && !isDetailJP
      ? (marketData?.tcgplayerSoldTop3?.length > 0
          ? marketData.tcgplayerSoldTop3
          : marketData?.tcgplayerTop3 || [])
      : marketData?.ebayTop3 || [];

  const sortMarketList = (list: any[], defaultMode: "SOLD" | "LISTING") =>
    [...list].sort((a: any, b: any) => {
      if (detailSort === "HIGHEST") return b.price - a.price;
      if (detailSort === "LOWEST") return a.price - b.price;
      if (defaultMode === "LISTING") return a.price - b.price;
      return (b.sortTs || 0) - (a.sortTs || 0);
    });

  const filteredSoldHistory =
    detailSource === "COLLECTR"
      ? []
      : sortMarketList(
          (marketData?.soldHistory || marketData?.history || []).filter(
            (h: any) => detailSource === "ALL" || h.source === detailSource
          ),
          "SOLD"
        );

  const filteredActiveListings =
    detailSource === "COLLECTR"
      ? []
      : sortMarketList(
          (marketData?.activeListings || []).filter(
            (h: any) => detailSource === "ALL" || h.source === detailSource
          ),
          "LISTING"
        );

  const filteredMarketHistory =
    detailListMode === "LISTING" ? filteredActiveListings : filteredSoldHistory;

  // Build reactive live chart directly from actual Sold + Active Listing transactions up to TODAY (WIB)
  const formatWibLabel = (ts: number, showYear = false) => {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      ...(showYear ? { year: "2-digit" as const } : {}),
      timeZone: "Asia/Jakarta",
    });
  };

  const nowTs = Date.now();
  const todayWibKey = new Date(nowTs).toLocaleDateString("en-CA", {
    timeZone: "Asia/Jakarta",
  });
  const todayWibLabel = formatWibLabel(nowTs, false);
  const windowDays = chartRange === "1M" ? 30 : chartRange === "3M" ? 90 : 365;
  const cutoffTs = nowTs - windowDays * 86_400_000;

  const chartPts: { month: string; price: number; tag?: string; dateKey?: string }[] = (() => {
    if (detailSource === "COLLECTR") {
      const p = marketData?.collectrMarketIdr || soldMarketPrice;
      if (!p) return [];
      const prevTs = nowTs - Math.round(windowDays / 2) * 86_400_000;
      return [
        { month: formatWibLabel(prevTs), price: p, tag: "Collectr" },
        { month: todayWibLabel, price: p, tag: "Hari Ini" },
      ];
    }

    // Mode LISTING AKTIF: plot live active listings (sorted low -> high / chronological)
    if (detailListMode === "LISTING") {
      const liveLists = [...filteredActiveListings]
        .filter((l: any) => Number(l.price) > 0)
        .sort((a: any, b: any) => a.price - b.price);
      if (liveLists.length === 0) return [];
      if (liveLists.length === 1) {
        return [
          { month: "Listing #1", price: liveLists[0].price, tag: "Listing Aktif" },
          { month: todayWibLabel, price: liveLists[0].price, tag: "Hari Ini" },
        ];
      }
      const sampled = liveLists.slice(0, 8);
      return sampled.map((item: any, idx: number) => ({
        month: idx === sampled.length - 1 ? todayWibLabel : `List #${idx + 1}`,
        price: item.price,
        tag: item.condition ? `Listing (${item.condition})` : "Listing Aktif",
      }));
    }

    // Mode LIST SOLD:
    // - 1M (Bulan Ini): daily actual Sold transactions in the last 30 days + Hari Ini (WIB)
    // - 3M (3 Bulan): real 90-day historicalChart (VGPC.chart_data) + recent Sold + Hari Ini (WIB)
    // - 1Y (1 Tahun): real 12-month historicalChart (VGPC.chart_data) + recent Sold + Hari Ini (WIB)
    const validSold = [...filteredSoldHistory]
      .filter((s: any) => Number(s.price) > 0)
      .sort((a: any, b: any) => (a.sortTs || 0) - (b.sortTs || 0));

    const histRaw: { ts: number; date: string; price: number }[] = Array.isArray(
      marketData?.historicalChart
    )
      ? marketData.historicalChart.filter(
          (p: any) => Number(p?.price) > 0 && Number(p?.ts) > 0
        )
      : [];

    // Helper to evenly downsample a series to maxPoints while keeping first & last points
    const downsample = <T,>(arr: T[], maxPoints: number): T[] => {
      if (arr.length <= maxPoints) return arr;
      const out: T[] = [];
      for (let i = 0; i < maxPoints; i++) {
        const idx = Math.round((i * (arr.length - 1)) / (maxPoints - 1));
        out.push(arr[idx]);
      }
      return out;
    };

    const formatMonthLabelWib = (ts: number, includeYear: boolean) => {
      const d = new Date(ts);
      if (Number.isNaN(d.getTime())) return "";
      return d.toLocaleDateString("id-ID", {
        month: "short",
        ...(includeYear ? { year: "2-digit" as const } : {}),
        timeZone: "Asia/Jakarta",
      });
    };

    const liveListingRef =
      filteredActiveListings.length > 0 ? filteredActiveListings[0].price : 0;
    const todayPrice =
      soldMarketPrice > 0
        ? soldMarketPrice
        : liveListingRef > 0
        ? liveListingRef
        : validSold[validSold.length - 1]?.price || 0;

    // 3M & 1Y: blend real historical price points across the full 90d / 365d window + latest Sold + Hari Ini
    if (chartRange === "3M" || chartRange === "1Y") {
      const inWindowHist = histRaw.filter((h) => h.ts >= cutoffTs);
      const inWindowSold = validSold.filter((s: any) => (s.sortTs || 0) >= cutoffTs);

      // Group points by month (for 1Y) or by date/week (for 3M)
      const buckets = new Map<string, { ts: number; prices: number[]; dateKey: string; isSold: boolean }>();

      for (const h of inWindowHist) {
        const key = chartRange === "1Y" ? h.date.slice(0, 7) : h.date;
        const cur = buckets.get(key);
        if (cur) {
          cur.prices.push(h.price);
          if (h.ts > cur.ts) {
            cur.ts = h.ts;
            cur.dateKey = h.date;
          }
        } else {
          buckets.set(key, { ts: h.ts, prices: [h.price], dateKey: h.date, isSold: false });
        }
      }

      for (const s of inWindowSold) {
        const ts = s.sortTs || new Date(s.date || nowTs).getTime() || nowTs;
        const dStr = s.date || new Date(ts).toISOString().slice(0, 10);
        const key = chartRange === "1Y" ? dStr.slice(0, 7) : dStr;
        const cur = buckets.get(key);
        if (cur) {
          // Prefer actual recent sold prices for the current bucket
          if (!cur.isSold) {
            cur.prices = [s.price];
            cur.isSold = true;
          } else {
            cur.prices.push(s.price);
          }
          if (ts > cur.ts) {
            cur.ts = ts;
            cur.dateKey = dStr;
          }
        } else {
          buckets.set(key, { ts, prices: [s.price], dateKey: dStr, isSold: true });
        }
      }

      const rawCombined = Array.from(buckets.values())
        .sort((a, b) => a.ts - b.ts)
        .map((entry) => {
          const sortedP = [...entry.prices].sort((a, b) => a - b);
          const med = Math.round(sortedP[Math.floor(sortedP.length / 2)]);
          const monthLbl =
            chartRange === "1Y"
              ? formatMonthLabelWib(
                  entry.ts,
                  new Date(entry.ts).getFullYear() !== new Date(nowTs).getFullYear()
                )
              : formatWibLabel(entry.ts, false);
          return {
            dateKey: entry.dateKey,
            ts: entry.ts,
            month: monthLbl,
            price: med,
            tag: entry.isSold
              ? entry.prices.length > 1
                ? `Sold (${entry.prices.length}x)`
                : "Sold"
              : "Historis Pasar",
          };
        });

      const sampled = downsample(rawCombined, chartRange === "1Y" ? 7 : 6);

      if (todayPrice > 0) {
        const lastPt = sampled[sampled.length - 1];
        if (!lastPt || lastPt.dateKey !== todayWibKey) {
          sampled.push({
            dateKey: todayWibKey,
            ts: nowTs,
            month: todayWibLabel,
            price: todayPrice,
            tag: soldMarketPrice > 0 ? "Hari Ini (Median)" : "Hari Ini (Listing)",
          });
        } else {
          lastPt.month = todayWibLabel;
          lastPt.price = todayPrice;
          lastPt.tag = "Hari Ini (Median)";
        }
      }

      if (sampled.length >= 2) {
        return sampled.map(({ month, price, tag, dateKey }) => ({
          month,
          price,
          tag,
          dateKey,
        }));
      }
    }

    // 1M (Bulan Ini) — or fallback if card has no older historical points yet
    const inWindowSold = validSold.filter((s: any) => (s.sortTs || 0) >= cutoffTs);
    const chosenSold = inWindowSold.length > 0 ? inWindowSold : validSold.slice(-8);

    const byDate = new Map<string, { ts: number; prices: number[] }>();
    for (const item of chosenSold) {
      const ts = item.sortTs || new Date(item.date || nowTs).getTime() || nowTs;
      const key = item.date || new Date(ts).toISOString().slice(0, 10);
      const existing = byDate.get(key);
      if (existing) {
        existing.prices.push(item.price);
        if (ts > existing.ts) existing.ts = ts;
      } else {
        byDate.set(key, { ts, prices: [item.price] });
      }
    }

    const showYear =
      chosenSold.length > 0 &&
      nowTs - (chosenSold[0].sortTs || nowTs) > 330 * 86_400_000;

    const allDailyPts: { month: string; price: number; tag?: string; dateKey?: string; ts: number }[] =
      Array.from(byDate.entries())
        .map(([dateKey, entry]) => {
          const sortedP = [...entry.prices].sort((a, b) => a - b);
          const med = sortedP[Math.floor(sortedP.length / 2)];
          return {
            dateKey,
            ts: entry.ts,
            month: formatWibLabel(entry.ts, showYear && dateKey !== todayWibKey),
            price: Math.round(med),
            tag: entry.prices.length > 1 ? `Sold (${entry.prices.length}x)` : "Sold",
          };
        })
        .sort((a, b) => a.ts - b.ts);

    const pts = downsample(allDailyPts, 7);

    if (todayPrice > 0) {
      const lastPt = pts[pts.length - 1];
      if (!lastPt || lastPt.dateKey !== todayWibKey) {
        pts.push({
          dateKey: todayWibKey,
          ts: nowTs,
          month: todayWibLabel,
          price: todayPrice,
          tag:
            soldMarketPrice > 0
              ? "Hari Ini (Median)"
              : "Hari Ini (Listing)",
        });
      }
    }

    // If only 1 point exists (e.g. only today's anchor), add a start-of-window baseline point
    if (pts.length === 1 && todayPrice > 0) {
      const startTs = nowTs - windowDays * 86_400_000;
      pts.unshift({
        dateKey: new Date(startTs).toISOString().slice(0, 10),
        ts: startTs,
        month: formatWibLabel(startTs),
        price: todayPrice,
        tag: "Acuan Pasar",
      });
    }

    return pts.map(({ month, price, tag, dateKey }) => ({
      month,
      price,
      tag,
      dateKey,
    }));
  })();

  const chartPricesOnly = chartPts.map((p) => p.price).filter((v) => v > 0);
  const rawMaxP = chartPricesOnly.length > 0 ? Math.max(...chartPricesOnly) : 1;
  const rawMinP = chartPricesOnly.length > 0 ? Math.min(...chartPricesOnly) : 0;
  const priceSpread = rawMaxP - rawMinP;
  const maxChartP = priceSpread > 0 ? rawMaxP + priceSpread * 0.12 : rawMaxP * 1.1;
  const minChartP = priceSpread > 0 ? Math.max(0, rawMinP - priceSpread * 0.18) : rawMinP * 0.85;

  const svgPoints = chartPts.map((p, i) => {
    const xPct =
      chartPts.length <= 1
        ? 50
        : 5 + (i / (chartPts.length - 1)) * 90;
    const yPct =
      86 -
      ((p.price - minChartP) / Math.max(1, maxChartP - minChartP)) * 70;
    return { xPct, yPct, ...p };
  });
  const polylineStr = svgPoints
    .map((pt) => `${pt.xPct.toFixed(2)},${pt.yPct.toFixed(2)}`)
    .join(" ");
  const polygonStr =
    svgPoints.length >= 2
      ? `${svgPoints[0].xPct.toFixed(2)},94 ${polylineStr} ${svgPoints[svgPoints.length - 1].xPct.toFixed(2)},94`
      : "";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-lg">
          {toast}
        </div>
      )}

      {/* DESKTOP / LAPTOP TOP NAVBAR (Tanpa search bar di samping logo) */}
      <header className="hidden md:block sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <button onClick={() => { setTab("home"); setPage("home"); }} className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-emerald-500 flex items-center justify-center shadow-sm">
              <TrendingUp className="w-5 h-5 text-white" />
            </div>
            <div className="text-left leading-none">
              <span className="text-lg font-black tracking-tight text-blue-600">TCG</span>
              <span className="text-lg font-black tracking-wider text-emerald-500">VAULT</span>
            </div>
          </button>

          <nav className="flex items-center gap-1.5">
            {[
              { id: "home", label: "Home", icon: Home },
              { id: "collection", label: "Collection", icon: Box },
              { id: "sold", label: "List Sold", icon: ReceiptText },
              { id: "finance", label: "Keuangan", icon: Wallet },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id && page !== "search" && page !== "detail";
              return (
                <button
                  key={item.id}
                  onClick={() => { setTab(item.id as any); setPage(item.id as any); }}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${active ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
            <button
              onClick={() => openAddModal(null, null, "RAW", false)}
              className="ml-2 flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2 rounded-xl shadow-sm transition"
            >
              <Plus className="w-4 h-4" /> Tambah Item
            </button>
          </nav>
        </div>
      </header>

      {/* MAIN RESPONSIVE CONTAINER */}
      <main className="flex-1 w-full max-w-7xl mx-auto pb-24 md:pb-10">
        {/* HOME */}
        {page === "home" && (
          <div>
            <div className="bg-white md:mt-6 md:mx-6 md:rounded-3xl md:border md:border-slate-200 px-4 md:px-8 pt-6 pb-6 border-b border-slate-100">
              <div className="flex md:hidden items-center justify-center gap-3 mb-5">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-emerald-500 flex items-center justify-center shadow-md">
                  <TrendingUp className="w-6 h-6 text-white" />
                </div>
                <div className="leading-none">
                  <div className="text-2xl font-black tracking-tight text-blue-600">TCG</div>
                  <div className="text-lg font-black tracking-widest text-emerald-500 -mt-0.5">VAULT</div>
                </div>
              </div>

              <div className="max-w-2xl mx-auto md:text-center space-y-3">
                <h1 className="hidden md:block text-2xl font-black text-slate-900">Cek Harga Market & Kelola Inventory TCG</h1>
                <div
                  onClick={() => {
                    setPage("search");
                    requestAnimationFrame(() => searchInputRef.current?.focus());
                    setTimeout(() => searchInputRef.current?.focus(), 30);
                  }}
                  className="w-full bg-white border-2 border-slate-200 shadow-md rounded-2xl px-5 py-4 flex items-center gap-3.5 text-left hover:border-blue-500 cursor-text transition"
                >
                  <Search className="w-5 h-5 text-blue-600 shrink-0" />
                  <input
                    type="text"
                    readOnly
                    value={searchQuery}
                    onFocus={() => {
                      setPage("search");
                      requestAnimationFrame(() => searchInputRef.current?.focus());
                    }}
                    placeholder="Cari Pokémon (EN/JP), One Piece, Yu-Gi-Oh!, atau nomor (199/165)..."
                    className="w-full bg-transparent text-base text-slate-700 placeholder-slate-400 outline-none cursor-text"
                  />
                </div>

                <div className="pt-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2 md:text-center">Sumber Data Pasar</p>
                  <div className="flex md:justify-center gap-1.5 overflow-x-auto no-scrollbar">
                    {SOURCES.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => setHomeSource(s.id)}
                        className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${homeSource === s.id ? "bg-slate-900 text-white border-slate-900" : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"}`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 md:p-6 space-y-4">
              {activeCards.length === 0 ? (
                <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-10 text-center space-y-3 max-w-xl mx-auto">
                  <Layers className="w-9 h-9 text-blue-600 mx-auto" />
                  <h2 className="text-base font-extrabold">Collection Masih Kosong</h2>
                  <p className="text-xs sm:text-sm text-slate-500">
                    Market Movers menampilkan pergerakan harga kartu yang ada di Collection kamu.
                  </p>
                  <button
                    onClick={() => {
                      setSearchQuery("Pikachu");
                      setPage("search");
                    }}
                    className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-5 py-2.5 rounded-full transition"
                  >
                    Cari Kartu Sekarang
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h2 className="text-base font-extrabold">Market Movers (Inventory Kamu)</h2>
                    <div className="grid grid-cols-3 gap-1.5 bg-slate-200/70 p-1 rounded-xl sm:w-64">
                      {["ALL", "UP", "DOWN"].map((m) => (
                        <button
                          key={m}
                          onClick={() => setHomeMoverTab(m)}
                          className={`py-1.5 rounded-lg text-xs font-bold ${homeMoverTab === m ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"}`}
                        >
                          {m === "ALL" ? "Semua" : m === "UP" ? "Naik ▲" : "Turun ▼"}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {activeCards.map((c) => (
                      <div
                        key={c.id}
                        onClick={() =>
                          openDetail(
                            c,
                            "home",
                            DETAIL_GRADES.some((g) => g.id === c.condition) ? c.condition : "RAW"
                          )
                        }
                        className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center gap-3 cursor-pointer hover:border-blue-400 transition"
                      >
                        <div className="w-14 h-20 rounded-xl bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center text-[10px] font-bold text-slate-400">
                          {c.imageUrl ? <img src={c.imageUrl} alt={c.name} className="w-full h-full object-cover" /> : c.cardType}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="text-sm font-bold truncate">{c.name}</h3>
                          <p className="text-xs text-slate-500 truncate">{c.set}</p>
                          <span className="inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100">{c.condition}</span>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-xs font-extrabold">{formatIDR(c.targetPrice)}</p>
                          <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">▲ +4.2%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* FULL-SCREEN / WIDE SEARCH (kept mounted while viewing detail from search so Back is instant with zero reload & preserved scroll!) */}
        {(page === "search" || (page === "detail" && detailOrigin === "search")) && (
          <div className={page === "search" ? "block" : "hidden"}>
            <div className="bg-white px-4 md:px-6 py-4 border-b border-slate-200 sticky top-0 md:top-16 z-20 space-y-3.5">
              <div className="flex items-center gap-3 w-full max-w-5xl">
                <button onClick={() => setPage(tab)} className="p-2.5 rounded-full hover:bg-slate-100 shrink-0">
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runCatalogSearch(searchQuery, searchTcg, searchLang, true);
                  }}
                  className="relative flex-1"
                >
                  <Search className="w-5 h-5 text-slate-400 absolute left-4 top-3.5" />
                  <input
                    ref={searchInputRef}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama kartu, Pokémon Jepang (Charizard / ピカチュウ), atau nomor (199, OP05-119)..."
                    className="w-full bg-slate-100 border-2 border-slate-200 rounded-2xl pl-12 pr-12 py-3 text-base outline-none focus:bg-white focus:border-blue-500 shadow-xs transition"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        lastSearchKeyRef.current = "";
                        setSearchQuery("");
                        setSearchResults([]);
                        searchInputRef.current?.focus();
                      }}
                      className="absolute right-3 top-2.5 w-7 h-7 rounded-full bg-slate-200 hover:bg-slate-300 flex items-center justify-center"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </form>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                  {["Semua", "Pokémon", "One Piece", "Yu-Gi-Oh!"].map((cat) => (
                    <button
                      key={cat}
                      onClick={() => {
                        setSearchTcg(cat);
                        if (searchQuery.trim()) runCatalogSearch(searchQuery, cat, searchLang);
                      }}
                      className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${searchTcg === cat ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"}`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <span className="text-slate-300 hidden sm:inline">|</span>
                <div className="flex gap-1.5">
                  {[
                    { id: "ALL", label: "Semua Bahasa" },
                    { id: "EN", label: "English (EN)" },
                    { id: "JP", label: "Japanese (JP)" },
                  ].map((lg) => (
                    <button
                      key={lg.id}
                      onClick={() => {
                        setSearchLang(lg.id);
                        if (searchQuery.trim()) runCatalogSearch(searchQuery, searchTcg, lg.id);
                      }}
                      className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${searchLang === lg.id ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"}`}
                    >
                      {lg.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-4 md:p-6 space-y-3">

              {searchLoading && (
                <div className="py-12 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                  <span>Mencari katalog EN & JP...</span>
                </div>
              )}

              {!searchLoading && searchQuery.trim() && (
                <p className="text-xs font-semibold text-slate-500">
                  Menampilkan {visibleSearchResults.length} hasil untuk &ldquo;{searchQuery.trim()}&rdquo;
                </p>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {!searchLoading &&
                  visibleSearchResults.map((c) => {
                    const imgSrc = c.imageUrl || c.image_url || "";
                    const langTag = detectCardLanguage(c);
                    const setLabel = c.set || c.set_name || "-";
                    const numLabel = c.number || c.card_number || "";
                    const tcgLabel = c.tcg || "Pokémon";
                    const rawIdr = c.rawPrice || 0;
                    return (
                      <div
                        key={c.id}
                        onClick={() => openDetail(c, "search", "RAW")}
                        className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center gap-3 cursor-pointer hover:border-blue-400 hover:shadow-sm transition"
                      >
                        <div className="w-14 h-20 rounded-xl bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center text-[10px] font-bold text-slate-400">
                          {imgSrc ? <img src={imgSrc} alt={c.name} loading="lazy" className="w-full h-full object-cover" /> : tcgLabel}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded ${langTag === "JP" ? "bg-rose-100 text-rose-700" : "bg-blue-50 text-blue-700"}`}>
                              {langTag}
                            </span>
                            <h3 className="text-xs font-bold truncate">{c.name} {numLabel ? `#${numLabel}` : ""}</h3>
                          </div>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">{tcgLabel} · {setLabel}</p>
                          <div className="mt-1.5 text-[11px] flex gap-2">
                            {rawIdr > 0 ? (
                              <>
                                <span>RAW <b>{formatIDR(rawIdr)}</b></span>
                                <span className="text-blue-700">PSA 10 <b>{formatIDR(getPriceForGrade(rawIdr, "PSA 10"))}</b></span>
                              </>
                            ) : (
                              <span className="text-blue-600 font-semibold">Cek Median eBay →</span>
                            )}
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        )}

        {/* CARD DETAIL & MARKET */}
        {page === "detail" && detailCard && (
          <div>
            <div className="bg-white px-4 md:px-6 py-3 border-b border-slate-200 sticky top-0 md:top-16 z-20 flex items-center justify-between gap-2">
              <button onClick={closeDetail} className="flex items-center gap-1 text-xs font-bold hover:text-blue-600">
                <ChevronLeft className="w-5 h-5" /> Back
              </button>
              <span className="text-xs sm:text-sm font-extrabold truncate">{detailCard.name}</span>
              {detailOrigin === "search" ? (
                <button
                  onClick={() => openAddModal(null, detailCard, detailGrade, true)}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3.5 py-1.5 rounded-full transition"
                >
                  + Collection
                </button>
              ) : (
                <span className="w-10" />
              )}
            </div>

            <div className="p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Kolom Kiri */}
              <div className="lg:col-span-5 space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 flex gap-4 items-center">
                  <button
                    type="button"
                    onClick={() => {
                      const img = upgradeCardImage(detailCard.imageUrl || detailCard.image_url);
                      if (img) setZoomedImg(img);
                    }}
                    className="group relative w-32 h-44 sm:w-28 sm:h-40 rounded-xl bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center text-xs font-bold text-slate-400 cursor-zoom-in"
                    title="Klik untuk memperbesar foto kartu"
                  >
                    {(detailCard.imageUrl || detailCard.image_url) ? (
                      <>
                        <img src={upgradeCardImage(detailCard.imageUrl || detailCard.image_url)} alt={detailCard.name} className="w-full h-full object-contain transition group-hover:scale-105" />
                        <span className="absolute bottom-1.5 right-1.5 bg-slate-900/75 text-white p-1 rounded-full">
                          <ZoomIn className="w-3.5 h-3.5" />
                        </span>
                      </>
                    ) : "TCG"}
                  </button>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700">{detailCard.tcg || "Pokémon"}</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${isDetailJP ? "bg-rose-100 text-rose-700" : "bg-slate-100 text-slate-700"}`}>
                        {isDetailJP ? "JP" : "EN"}
                      </span>
                    </div>
                    <h2 className="text-base font-extrabold leading-snug">{detailCard.name}</h2>
                    <p className="text-xs text-slate-500">
                      {detailCard.set || detailCard.set_name || "-"} {(detailCard.number || detailCard.card_number) ? `· #${detailCard.number || detailCard.card_number}` : ""}
                    </p>
                    {detailOrigin === "search" && (
                      <button
                        onClick={() => openAddModal(null, detailCard, detailGrade, true)}
                        className="w-full bg-slate-900 hover:bg-blue-600 text-white text-xs font-bold py-2.5 rounded-xl mt-2 transition"
                      >
                        + Tambah ke Collection ({detailGrade})
                      </button>
                    )}
                  </div>
                </div>

                {/* Pilihan Grade Lengkap: RAW, PSA 10 .. PSA 1 */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
                  <p className="text-[11px] font-bold uppercase text-slate-500">Pilih Kondisi / Grade (RAW vs Slab PSA 10 → PSA 1)</p>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {DETAIL_GRADES.map((g) => {
                      const rawBase = marketData?.gradePrices?.RAW || detailCard.rawPrice || detailCard.targetPrice || 85000;
                      const primaryGradeSold = marketData?.platformMedians?.EBAY || marketData?.marketPriceIdr || 0;
                      const estPrice =
                        detailGrade === g.id && primaryGradeSold > 0
                          ? primaryGradeSold
                          : marketData?.gradePrices?.[g.id] || getPriceForGrade(rawBase, g.id);
                      return (
                        <button
                          key={g.id}
                          onClick={() => setDetailGrade(g.id)}
                          className={`px-2.5 py-2 rounded-xl text-left border transition ${detailGrade === g.id ? "bg-slate-900 text-white border-slate-900 shadow-sm" : "bg-slate-50 text-slate-700 border-slate-200 hover:border-blue-400"}`}
                        >
                          <div className="text-[10px] font-bold opacity-80">{g.label}</div>
                          <div className="text-xs font-extrabold mt-0.5 truncate">{formatShortIDR(estPrice)}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Kolom Kanan */}
              <div className="lg:col-span-7 space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${detailListMode === "LISTING" && detailSource !== "COLLECTR" ? "text-amber-700 bg-amber-50" : "text-blue-600 bg-blue-50"}`}>
                        {detailSource === "COLLECTR"
                          ? `Market Index Collectr (${detailGrade})`
                          : detailListMode === "LISTING"
                          ? `Median Listing Aktif ${detailSource === "SNKRDUNK" && isDetailJP ? "SNKRDUNK" : detailSource === "TCGPLAYER" && !isDetailJP ? "TCGplayer" : "eBay"} (${detailGrade})`
                          : detailSource === "SNKRDUNK" && isDetailJP && !snkrdunkHasSold && snkrdunkHasListing
                          ? `Harga Listing SNKRDUNK (${detailGrade})`
                          : detailSource === "TCGPLAYER" && !isDetailJP
                          ? `Market Price TCGplayer (${detailGrade})`
                          : `Median 3 Last Sold ${detailSource === "SNKRDUNK" && isDetailJP ? "SNKRDUNK" : "eBay"} (${detailGrade})`}
                      </span>
                      <div className="text-2xl font-black text-slate-900 mt-1">
                        {marketLoading
                          ? "Menghitung..."
                          : activeMarketPrice <= 0
                          ? "Belum ada data"
                          : formatIDR(activeMarketPrice)}
                      </div>
                      {!marketLoading && detailSource !== "COLLECTR" && detailListMode === "LISTING" && lowestActiveListingPrice > 0 && (
                        <div className="text-[11px] font-semibold text-emerald-700 mt-0.5">
                          Listing Termurah: {formatIDR(lowestActiveListingPrice)}
                        </div>
                      )}
                      {!marketLoading && detailSource !== "COLLECTR" && detailListMode === "SOLD" && lowestActiveListingPrice > 0 && (
                        <div className="text-[11px] font-medium text-slate-500 mt-0.5">
                          Listing Aktif Termurah: <span className="font-bold text-slate-700">{formatIDR(lowestActiveListingPrice)}</span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-400">
                        {detailListMode === "LISTING"
                          ? detailSource === "SNKRDUNK" && isDetailJP
                            ? marketData?.isLiveSnkrdunkListings
                              ? "✓ SNKRDUNK Listing Live"
                              : "SNKRDUNK JP"
                            : detailSource === "TCGPLAYER" && !isDetailJP
                            ? marketData?.isLiveTcgplayer
                              ? "✓ TCGplayer Live"
                              : "TCGplayer"
                            : marketData?.isLiveEbayListings
                            ? "✓ eBay Listing Live"
                            : "Belum ada listing"
                          : detailSource === "SNKRDUNK" && isDetailJP
                          ? marketData?.isLiveSnkrdunk
                            ? "✓ SNKRDUNK Sold Live"
                            : "SNKRDUNK JP"
                          : detailSource === "TCGPLAYER" && !isDetailJP
                          ? marketData?.isLiveTcgplayer
                            ? "✓ TCGplayer Live"
                            : "Estimasi TCGplayer"
                          : marketData?.isLiveEbay
                          ? marketData?.fromCache
                            ? "✓ eBay Sold Aktual (Cache)"
                            : "✓ eBay Sold Aktual (Live)"
                          : "Estimasi Pasar"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setMarketRefreshTick((t) => t + 1)}
                        disabled={marketLoading}
                        title="Tarik ulang data terbaru"
                        className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-blue-600 transition disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${marketLoading ? "animate-spin" : ""}`} />
                      </button>
                      {detailSource === "SNKRDUNK" && isDetailJP && marketData?.snkrdunkUrl ? (
                        <a
                          href={marketData.snkrdunkUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] font-bold text-rose-600 hover:underline flex items-center gap-0.5"
                        >
                          Cek SNKRDUNK <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : detailSource === "TCGPLAYER" && !isDetailJP && marketData?.tcgplayerUrl ? (
                        <a
                          href={marketData.tcgplayerUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] font-bold text-emerald-600 hover:underline flex items-center gap-0.5"
                        >
                          Cek TCGplayer <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (detailListMode === "LISTING" ? marketData?.ebayListingsUrl : marketData?.ebaySearchUrl) ? (
                        <a
                          href={detailListMode === "LISTING" ? marketData.ebayListingsUrl : marketData.ebaySearchUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] font-bold text-blue-600 hover:underline flex items-center gap-0.5"
                        >
                          {detailListMode === "LISTING" ? "Cek Listing eBay" : "Cek eBay Sold"} <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : null}
                    </div>
                  </div>

                  {detailSource !== "COLLECTR" && activeTop3.length > 0 && (
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                      {activeTop3.map((eItem: any, idx: number) => (
                        <a
                          key={idx}
                          href={eItem.url}
                          target="_blank"
                          rel="noreferrer"
                          className="bg-slate-50 hover:bg-blue-50 border border-slate-200 rounded-xl p-2 transition"
                        >
                          <div className="text-[9px] font-bold text-slate-400">
                            {eItem.source === "SNKRDUNK"
                              ? detailListMode === "LISTING"
                                ? `SNKRDUNK List #${idx + 1}`
                                : `SNKRDUNK Sold #${idx + 1}`
                              : eItem.source === "TCGPLAYER"
                              ? eItem.time
                              : detailListMode === "LISTING"
                              ? `eBay Listing #${idx + 1}`
                              : `eBay Sold #${idx + 1}`}
                          </div>
                          <div className="text-xs font-extrabold text-slate-900 mt-0.5">{formatShortIDR(eItem.price)}</div>
                          <div className="text-[9px] text-slate-500">{eItem.condition || eItem.date}</div>
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                {/* Grafik Tren Harga Interaktif — Real Transaksi Sold & Listing s/d Hari Ini (WIB) */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
                    <div>
                      <span className="text-xs font-extrabold text-slate-900">
                        Grafik {detailListMode === "LISTING" ? "Listing Aktif" : "Tren Harga"} ({detailGrade})
                      </span>
                      <span className="ml-2 text-xs font-extrabold text-amber-600">
                        {hoveredChartIdx !== null && svgPoints[hoveredChartIdx]
                          ? `${formatIDR(svgPoints[hoveredChartIdx].price)} (${svgPoints[hoveredChartIdx].month})`
                          : activeMarketPrice > 0
                          ? formatIDR(activeMarketPrice)
                          : "-"}
                      </span>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {detailListMode === "LISTING"
                          ? `Update live dari ${filteredActiveListings.length} listing aktif · ${todayWibLabel}`
                          : filteredSoldHistory.length > 0
                          ? `Update live dari ${filteredSoldHistory.length} transaksi sold · s/d ${todayWibLabel}`
                          : `Acuan pasar terkini · s/d ${todayWibLabel}`}
                      </div>
                    </div>
                    <div className="flex gap-1 bg-slate-100 p-1 rounded-lg">
                      {(
                        [
                          { id: "1M", label: "Bulan Ini" },
                          { id: "3M", label: "3 Bulan" },
                          { id: "1Y", label: "1 Tahun" },
                        ] as const
                      ).map((r) => (
                        <button
                          key={r.id}
                          onClick={() => {
                            setChartRange(r.id);
                            setHoveredChartIdx(null);
                          }}
                          className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition ${chartRange === r.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {svgPoints.length < 2 ? (
                    <div className="h-36 flex items-center justify-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                      Belum ada cukup data transaksi live untuk menampilkan grafik.
                    </div>
                  ) : (
                    <>
                      <div
                        className="relative h-40 w-full select-none"
                        onMouseLeave={() => setHoveredChartIdx(null)}
                      >
                        {hoveredChartIdx !== null && svgPoints[hoveredChartIdx] && (() => {
                          const activePt = svgPoints[hoveredChartIdx];
                          const pctLeft = Math.min(84, Math.max(16, activePt.xPct));
                          return (
                            <div
                              style={{ left: `${pctLeft}%` }}
                              className="pointer-events-none absolute -top-2 z-20 -translate-x-1/2 rounded-xl bg-slate-900 px-2.5 py-1.5 text-center text-white shadow-lg"
                            >
                              <div className="text-[9px] font-semibold text-slate-300">
                                {activePt.month}{activePt.tag ? ` · ${activePt.tag}` : ""}
                              </div>
                              <div className="text-[11px] font-extrabold text-amber-400 whitespace-nowrap">
                                {formatIDR(activePt.price)}
                              </div>
                            </div>
                          );
                        })()}
                        <svg
                          viewBox="0 0 100 100"
                          preserveAspectRatio="none"
                          className="w-full h-full overflow-visible"
                        >
                          <defs>
                            <linearGradient id="goldFillV3" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#eab308" stopOpacity="0.32" />
                              <stop offset="100%" stopColor="#eab308" stopOpacity="0" />
                            </linearGradient>
                          </defs>
                          <line x1="2" y1="20" x2="98" y2="20" stroke="#f1f5f9" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                          <line x1="2" y1="54" x2="98" y2="54" stroke="#f1f5f9" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                          <line x1="2" y1="90" x2="98" y2="90" stroke="#e2e8f0" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                          {polygonStr && <polygon points={polygonStr} fill="url(#goldFillV3)" />}
                          <polyline
                            fill="none"
                            stroke="#eab308"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            vectorEffect="non-scaling-stroke"
                            points={polylineStr}
                          />
                          {hoveredChartIdx !== null && svgPoints[hoveredChartIdx] && (
                            <line
                              x1={svgPoints[hoveredChartIdx].xPct}
                              y1="10"
                              x2={svgPoints[hoveredChartIdx].xPct}
                              y2="92"
                              stroke="#94a3b8"
                              strokeWidth="1"
                              strokeDasharray="3 3"
                              vectorEffect="non-scaling-stroke"
                            />
                          )}
                        </svg>
                        {/* Interactive dots aligned pixel-for-pixel with SVG coordinates & X-axis labels */}
                        {svgPoints.map((pt, i) => {
                          const isActive = hoveredChartIdx === i;
                          return (
                            <button
                              key={i}
                              type="button"
                              aria-label={`${pt.month}: ${formatIDR(pt.price)}`}
                              onMouseEnter={() => setHoveredChartIdx(i)}
                              onClick={() => setHoveredChartIdx(i)}
                              onTouchStart={() => setHoveredChartIdx(i)}
                              style={{ left: `${pt.xPct}%`, top: `${pt.yPct}%` }}
                              className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center cursor-pointer z-10 focus:outline-none"
                            >
                              <span
                                className={`block rounded-full transition-all ${
                                  isActive
                                    ? "w-3.5 h-3.5 bg-slate-900 border-2 border-amber-400 shadow"
                                    : "w-2.5 h-2.5 bg-amber-500 border-2 border-white shadow-xs"
                                }`}
                              />
                            </button>
                          );
                        })}
                      </div>
                      <div className="relative h-5 mt-1">
                        {svgPoints.map((p, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setHoveredChartIdx(idx)}
                            style={{ left: `${p.xPct}%` }}
                            className={`absolute -translate-x-1/2 whitespace-nowrap text-[10px] font-semibold transition ${
                              hoveredChartIdx === idx
                                ? "text-slate-900 font-extrabold"
                                : "text-slate-400 hover:text-slate-600"
                            }`}
                          >
                            {p.month}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {/* Filter Sumber + Last Sold Aktual */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                      {detailSourcesList.map((s) => (
                        <button
                          key={s.id}
                          onClick={() => setDetailSource(s.id)}
                          className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${detailSource === s.id ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"}`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                    <select
                      value={detailSort}
                      onChange={(e) => setDetailSort(e.target.value)}
                      className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-700 outline-none"
                    >
                      <option value="NEWEST">Terbaru</option>
                      <option value="HIGHEST">Tertinggi</option>
                      <option value="LOWEST">Terendah</option>
                    </select>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden divide-y divide-slate-100">
                    <div className="px-4 py-3 bg-slate-50 flex flex-wrap justify-between items-center gap-2 text-xs font-bold">
                      <div className="flex items-center gap-1 bg-slate-200/75 p-1 rounded-xl">
                        <button
                          type="button"
                          onClick={() => setDetailListMode("SOLD")}
                          className={`px-3 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1.5 ${
                            detailListMode === "SOLD"
                              ? "bg-white text-slate-900 shadow-sm"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          <span>List Sold ({detailGrade})</span>
                          <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${detailListMode === "SOLD" ? "bg-blue-100 text-blue-700" : "bg-slate-300/70 text-slate-600"}`}>
                            {filteredSoldHistory.length}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDetailListMode("LISTING")}
                          className={`px-3 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1.5 ${
                            detailListMode === "LISTING"
                              ? "bg-white text-slate-900 shadow-sm"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          <span>Listing Aktif</span>
                          <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${detailListMode === "LISTING" ? "bg-amber-100 text-amber-800" : "bg-slate-300/70 text-slate-600"}`}>
                            {filteredActiveListings.length}
                          </span>
                        </button>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {filteredMarketHistory.length} {detailListMode === "LISTING" ? "listing" : "transaksi"}
                      </span>
                    </div>
                    {detailSource === "COLLECTR" ? (
                      <div className="p-6 text-center space-y-1">
                        <p className="text-xs font-bold text-slate-900">
                          Collectr Market Index: {formatIDR(marketData?.collectrMarketIdr || soldMarketPrice)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Collectr hanya menyediakan harga market agregat (bukan daftar transaksi last sold / listing).
                        </p>
                      </div>
                    ) : filteredMarketHistory.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500 space-y-2">
                        <p>
                          {detailSource === "TCGPLAYER" && detailListMode === "SOLD"
                            ? `TCGplayer tidak menyediakan riwayat sold publik untuk grade ${detailGrade} (pilih tab Listing Aktif untuk melihat harga listing TCGplayer).`
                            : detailListMode === "LISTING"
                            ? `Belum ada listing aktif live di ${detailSource === "SNKRDUNK" ? "SNKRDUNK" : detailSource === "TCGPLAYER" ? "TCGplayer" : "eBay"} untuk grade ${detailGrade}.`
                            : `Belum ada data transaksi sold live di ${detailSource === "SNKRDUNK" ? "SNKRDUNK" : "eBay"} untuk grade ${detailGrade}.`}
                        </p>
                        {detailSource === "SNKRDUNK" && marketData?.snkrdunkUrl ? (
                          <a
                            href={marketData.snkrdunkUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-rose-600 font-bold hover:underline"
                          >
                            Lihat {detailListMode === "LISTING" ? "Listing Aktif" : "Trading History"} di SNKRDUNK <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : detailSource === "TCGPLAYER" && marketData?.tcgplayerUrl ? (
                          <a
                            href={marketData.tcgplayerUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-600 font-bold hover:underline"
                          >
                            Buka Halaman Kartu di TCGplayer <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (detailListMode === "LISTING" ? marketData?.ebayListingsUrl : marketData?.ebaySearchUrl) ? (
                          <a
                            href={detailListMode === "LISTING" ? marketData.ebayListingsUrl : marketData.ebaySearchUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-blue-600 font-bold hover:underline"
                          >
                            {detailListMode === "LISTING" ? "Lihat Listing Aktif di eBay" : "Lihat langsung di eBay Sold"} <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : null}
                      </div>
                    ) : (
                      filteredMarketHistory.map((h: any, idx: number) => (
                        <div
                          key={h.id || idx}
                          className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 transition"
                        >
                          {h.imageUrl ? (
                            <button
                              type="button"
                              onClick={() => setZoomedImg(upgradeCardImage(h.imageUrl))}
                              title="Klik untuk perbesar foto listing"
                              className="w-11 h-14 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 cursor-zoom-in flex items-center justify-center text-[9px] font-black text-slate-400"
                            >
                              <img
                                src={h.imageUrl}
                                alt={h.title}
                                loading="lazy"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).style.display = "none";
                                }}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          ) : (
                            <div
                              className={`w-11 h-11 rounded-lg border shrink-0 flex items-center justify-center text-[9px] font-black tracking-tight ${
                                h.source === "TCGPLAYER"
                                  ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                                  : h.source === "SNKRDUNK"
                                  ? "bg-rose-50 border-rose-200 text-rose-700"
                                  : "bg-blue-50 border-blue-200 text-blue-700"
                              }`}
                            >
                              {h.source === "TCGPLAYER"
                                ? "TCG"
                                : h.source === "SNKRDUNK"
                                ? "SNKR"
                                : "eBay"}
                            </div>
                          )}
                          <a
                            href={h.url}
                            target="_blank"
                            rel="noreferrer"
                            className="min-w-0 flex-1 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                                <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded ${getSourceBadge(h.source)}`}>{h.source}</span>
                                <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${h.listingType === "LISTING" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-700"}`}>
                                  {h.listingType === "LISTING" ? "LISTING" : "SOLD"}
                                </span>
                                {h.condition && (
                                  <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                    {h.condition}
                                  </span>
                                )}
                                <span className="text-[10px] text-slate-400">{h.date} · {h.time}</span>
                              </div>
                              <p className="text-xs font-medium text-blue-600 truncate flex items-center gap-1">
                                <span className="truncate">{h.title}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </p>
                            </div>
                            <span className="text-xs font-extrabold text-slate-900 whitespace-nowrap">{formatIDR(h.price)}</span>
                          </a>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* COLLECTION */}
        {page === "collection" && (
          <div>
            <div className="bg-white px-4 md:px-6 pt-4 pb-3.5 border-b border-slate-200 sticky top-0 md:top-16 z-10 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-lg md:text-xl font-extrabold">My Collection</h1>
                  <p className="text-xs text-slate-500">{filteredCol.reduce((s, c) => s + c.quantity, 0)} unit aktif</p>
                </div>
                <button
                  onClick={() => setShowBatchModal(true)}
                  className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-3.5 py-2 rounded-xl"
                >
                  <Package className="w-4 h-4" /> Batch / Ongkir
                </button>
              </div>

              <div className="flex flex-col md:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 md:top-2.5" />
                  <input
                    value={colSearch}
                    onChange={(e) => setColSearch(e.target.value)}
                    placeholder="Cari di collection..."
                    className="w-full bg-slate-100 text-base md:text-xs rounded-xl pl-9 pr-8 py-2 outline-none"
                  />
                  {colSearch && (
                    <button onClick={() => setColSearch("")} className="absolute right-2 top-2 md:top-1.5 w-5 h-5 rounded-full bg-slate-200 flex items-center justify-center">
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                  {["Semua TCG", "Pokémon", "One Piece", "Yu-Gi-Oh!"].map((g) => (
                    <button
                      key={g}
                      onClick={() => setColTcg(g)}
                      className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold ${colTcg === g ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"}`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-5 gap-1 bg-slate-100 p-1 rounded-xl max-w-md">
                {["ALL", "RAW", "SLAB", "BOX", "PACK"].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setColCat(cat)}
                    className={`py-1.5 rounded-lg text-xs font-bold ${colCat === cat ? "bg-white text-blue-600 shadow-sm" : "text-slate-600"}`}
                  >
                    {cat === "ALL" ? "Semua" : cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 md:p-6">
              {filteredCol.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-xs sm:text-sm text-slate-500">
                  Collection masih kosong. Tekan tombol <b>+</b> untuk menambah item.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredCol.map((c) => (
                    <div key={c.id} className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center gap-3">
                      <div
                        onClick={() =>
                          openDetail(
                            c,
                            "collection",
                            DETAIL_GRADES.some((g) => g.id === c.condition) ? c.condition : "RAW"
                          )
                        }
                        className="w-14 h-20 rounded-xl bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center text-[10px] font-bold text-slate-400 cursor-pointer"
                      >
                        {c.imageUrl ? <img src={c.imageUrl} alt={c.name} className="w-full h-full object-cover" /> : c.cardType}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-xs sm:text-sm font-bold truncate">{c.name}</h3>
                          <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-blue-600 text-white">x{c.quantity}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">{c.condition} · {c.tcg}</p>
                        <p className="text-[11px] text-slate-600 mt-1">
                          Modal: <b>{formatIDR(c.buyPrice)}</b><br />
                          Target: <b className="text-blue-600">{formatIDR(c.targetPrice)}</b>
                        </p>
                      </div>
                      <div className="flex flex-col gap-1.5 shrink-0">
                        <button
                          onClick={() => {
                            setSellTarget(c);
                            setSQty("1");
                            setSPrice(formatDots(c.targetPrice));
                            setSDate(TODAY);
                          }}
                          className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold px-3 py-1.5 rounded-lg"
                        >
                          Sold
                        </button>
                        <div className="flex gap-1">
                          <button onClick={() => openAddModal(c.id)} className="flex-1 bg-blue-50 text-blue-600 p-1.5 rounded-lg">
                            <Pencil className="w-3.5 h-3.5 mx-auto" />
                          </button>
                          <button
                            onClick={() =>
                              setDeleteConfirm({
                                type: "card",
                                id: c.id,
                                name: c.name,
                                detail: `${c.condition} · ${c.tcg} (x${c.quantity}) — Modal ${formatIDR(c.buyPrice * c.quantity)}`,
                              })
                            }
                            className="flex-1 bg-rose-50 hover:bg-rose-100 text-rose-600 p-1.5 rounded-lg transition"
                          >
                            <Trash2 className="w-3.5 h-3.5 mx-auto" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* LIST SOLD */}
        {page === "sold" && (
          <div>
            <div className="bg-white px-4 md:px-6 pt-4 pb-4 border-b border-slate-200 sticky top-0 md:top-16 z-10 flex items-center justify-between">
              <div>
                <h1 className="text-lg md:text-xl font-extrabold">List Sold</h1>
                <p className="text-xs text-slate-500">{sales.length} transaksi terjual</p>
              </div>
              <button
                onClick={() =>
                  exportExcel(
                    "sold",
                    sales.map((s) => ({
                      Tanggal: s.date,
                      Nama: s.cardName,
                      Kondisi: s.condition,
                      Qty: s.quantity,
                      Modal: s.buyPrice,
                      Sold: s.soldPrice,
                      Profit: (s.soldPrice - s.buyPrice) * s.quantity,
                    }))
                  )
                }
                className="flex items-center gap-1.5 bg-emerald-600 text-white text-xs font-semibold px-3.5 py-2 rounded-xl"
              >
                <Download className="w-4 h-4" /> Export Excel
              </button>
            </div>
            <div className="p-4 md:p-6">
              {sales.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-xs sm:text-sm text-slate-500">
                  Belum ada item terjual.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {sales.map((s) => {
                    const p = (s.soldPrice - s.buyPrice) * s.quantity;
                    return (
                      <div key={s.id} className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center gap-3">
                        <div className="w-14 h-20 rounded-xl bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center text-[10px] font-bold text-slate-400">
                          {s.imageUrl ? <img src={s.imageUrl} alt={s.cardName} className="w-full h-full object-cover" /> : s.cardType}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="text-xs sm:text-sm font-bold truncate">{s.cardName} x{s.quantity}</h3>
                          <p className="text-[11px] text-slate-500">{s.date} · {s.condition}</p>
                          <p className="text-[11px] mt-1">
                            Sold: <b>{formatIDR(s.soldPrice)}</b><br />
                            Profit: <b className={p >= 0 ? "text-emerald-600" : "text-rose-600"}>{formatIDR(p)}</b>
                          </p>
                        </div>
                        <button
                          onClick={() =>
                            setDeleteConfirm({
                              type: "sale",
                              id: s.id,
                              name: `${s.cardName} (x${s.quantity})`,
                              detail: `${s.condition} · Sold ${formatIDR(s.soldPrice * s.quantity)}`,
                            })
                          }
                          className="bg-rose-50 hover:bg-rose-100 text-rose-600 p-2 rounded-lg transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* KEUANGAN */}
        {page === "finance" && (
          <div>
            <div className="bg-white px-4 md:px-6 pt-4 pb-4 border-b border-slate-200 sticky top-0 md:top-16 z-10 flex items-center justify-between">
              <div>
                <h1 className="text-lg md:text-xl font-extrabold">Laporan Keuangan</h1>
                <p className="text-xs text-slate-500">Aset aktif & arus kas</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() =>
                    exportExcel(
                      "finance",
                      transactions.map((t) => ({ Tanggal: t.date, Tipe: t.type, Kategori: t.category, Keterangan: t.desc, Nominal: t.amount }))
                    )
                  }
                  className="flex items-center gap-1.5 bg-emerald-600 text-white text-xs font-semibold px-3 py-2 rounded-xl"
                >
                  <Download className="w-4 h-4" /> Excel
                </button>
                <button onClick={() => setShowTxModal(true)} className="bg-slate-900 text-white text-xs font-semibold px-3.5 py-2 rounded-xl">
                  + Catat
                </button>
              </div>
            </div>

            <div className="p-4 md:p-6 space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-slate-900 text-white rounded-2xl p-5">
                  <p className="text-[11px] font-bold uppercase text-slate-400 mb-3">Ringkasan Inventory Aktif</p>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="bg-white/10 rounded-xl p-3">
                      <p className="text-[11px] text-slate-300">Total Modal</p>
                      <p className="text-sm font-bold mt-0.5">{formatShortIDR(totalModal)}</p>
                    </div>
                    <div className="bg-white/10 rounded-xl p-3">
                      <p className="text-[11px] text-blue-300">Est. Nilai Stock</p>
                      <p className="text-sm font-bold text-blue-200 mt-0.5">{formatShortIDR(totalStockVal)}</p>
                    </div>
                    <div className="bg-emerald-500/20 rounded-xl p-3">
                      <p className="text-[11px] text-emerald-300">Est. Profit</p>
                      <p className="text-sm font-bold text-emerald-300 mt-0.5">{formatShortIDR(totalStockVal - totalModal)}</p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-4 flex flex-col justify-center">
                    <p className="text-xs text-emerald-700 font-semibold">Pemasukan</p>
                    <p className="text-base font-extrabold text-emerald-700 mt-1">{formatShortIDR(totalInc)}</p>
                  </div>
                  <div className="bg-rose-50 border border-rose-100 rounded-2xl p-4 flex flex-col justify-center">
                    <p className="text-xs text-rose-700 font-semibold">Pengeluaran</p>
                    <p className="text-base font-extrabold text-rose-700 mt-1">{formatShortIDR(totalExp)}</p>
                  </div>
                  <div className="bg-blue-50 border border-blue-100 rounded-2xl p-4 flex flex-col justify-center">
                    <p className="text-xs text-blue-700 font-semibold">Profit</p>
                    <p className="text-base font-extrabold text-blue-700 mt-1">{formatShortIDR(netProfit)}</p>
                  </div>
                </div>
              </div>

              {/* GRAFIK KEUANGAN (ARUS KAS & KOMPOSISI ASET) */}
              {(() => {
                const groupedMap = new Map<string, { label: string; sortKey: string; income: number; expense: number }>();
                for (const t of transactions) {
                  const dStr = String(t.date || TODAY);
                  const key = financeChartMode === "MONTHLY" ? dStr.slice(0, 7) : dStr.slice(0, 10);
                  const label =
                    financeChartMode === "MONTHLY"
                      ? new Date(`${key}-01`).toLocaleDateString("id-ID", { month: "short", year: "2-digit" })
                      : new Date(key).toLocaleDateString("id-ID", { day: "numeric", month: "short" });
                  const curr = groupedMap.get(key) || { label, sortKey: key, income: 0, expense: 0 };
                  if (t.type === "INCOME") curr.income += Number(t.amount || 0);
                  else curr.expense += Number(t.amount || 0);
                  groupedMap.set(key, curr);
                }
                const finSeries = Array.from(groupedMap.values())
                  .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
                  .slice(-8);
                const maxFinVal = Math.max(
                  ...finSeries.map((b) => Math.max(b.income, b.expense)),
                  1
                );
                const activeFinBar =
                  hoveredFinIdx !== null && finSeries[hoveredFinIdx]
                    ? finSeries[hoveredFinIdx]
                    : finSeries[finSeries.length - 1] || null;

                const totalVolume = Math.max(1, totalInc + totalExp + totalModal);
                const incPct = Math.round((totalInc / totalVolume) * 100);
                const expPct = Math.round((totalExp / totalVolume) * 100);
                const modalPct = Math.max(0, 100 - incPct - expPct);

                return (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                            <BarChart3 className="w-4 h-4" />
                          </div>
                          <div>
                            <h3 className="text-xs sm:text-sm font-extrabold text-slate-900">Grafik Arus Kas</h3>
                            <p className="text-[10px] text-slate-500">Sentuh atau arahkan kursor ke batang untuk detail</p>
                          </div>
                        </div>
                        <div className="flex gap-1 bg-slate-100 p-1 rounded-lg">
                          {(
                            [
                              { id: "DAILY", label: "Harian" },
                              { id: "MONTHLY", label: "Bulanan" },
                            ] as const
                          ).map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                setFinanceChartMode(m.id);
                                setHoveredFinIdx(null);
                              }}
                              className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition ${financeChartMode === m.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {finSeries.length === 0 ? (
                        <div className="h-36 flex items-center justify-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                          Belum ada data transaksi untuk ditampilkan di grafik.
                        </div>
                      ) : (
                        <>
                          {activeFinBar && (
                            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2 text-[11px]">
                              <span className="font-extrabold text-slate-800">Periode: {activeFinBar.label}</span>
                              <div className="flex flex-wrap items-center gap-3">
                                <span className="text-emerald-700 font-bold">Masuk: {formatIDR(activeFinBar.income)}</span>
                                <span className="text-rose-700 font-bold">Keluar: {formatIDR(activeFinBar.expense)}</span>
                                <span className={`font-extrabold ${activeFinBar.income - activeFinBar.expense >= 0 ? "text-blue-700" : "text-rose-700"}`}>
                                  Net: {formatShortIDR(activeFinBar.income - activeFinBar.expense)}
                                </span>
                              </div>
                            </div>
                          )}

                          <div className="h-40 pt-3 px-2 flex items-end justify-around gap-2 border-b border-slate-100">
                            {finSeries.map((bar, idx) => {
                              const incH = bar.income > 0 ? Math.max(8, Math.round((bar.income / maxFinVal) * 100)) : 2;
                              const expH = bar.expense > 0 ? Math.max(8, Math.round((bar.expense / maxFinVal) * 100)) : 2;
                              const isSelected = hoveredFinIdx === idx;
                              return (
                                <button
                                  key={bar.sortKey}
                                  type="button"
                                  onMouseEnter={() => setHoveredFinIdx(idx)}
                                  onClick={() => setHoveredFinIdx(idx)}
                                  className={`flex-1 h-full flex flex-col items-center justify-end gap-1.5 rounded-xl px-1 pt-2 transition ${isSelected ? "bg-slate-100/90" : "hover:bg-slate-50"}`}
                                >
                                  <div className="w-full flex-1 flex items-end justify-center gap-1">
                                    <div
                                      style={{ height: `${incH}%` }}
                                      className="w-2.5 sm:w-3.5 rounded-t-md bg-emerald-500 transition-all"
                                      title={`Pemasukan: ${formatIDR(bar.income)}`}
                                    />
                                    <div
                                      style={{ height: `${expH}%` }}
                                      className="w-2.5 sm:w-3.5 rounded-t-md bg-rose-500 transition-all"
                                      title={`Pengeluaran: ${formatIDR(bar.expense)}`}
                                    />
                                  </div>
                                  <span className={`text-[10px] truncate max-w-full ${isSelected ? "font-extrabold text-slate-900" : "font-semibold text-slate-400"}`}>
                                    {bar.label}
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          <div className="flex items-center justify-between text-[10px] text-slate-500 pt-0.5">
                            <div className="flex items-center gap-3">
                              <span className="flex items-center gap-1 font-semibold">
                                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" /> Pemasukan
                              </span>
                              <span className="flex items-center gap-1 font-semibold">
                                <span className="w-2.5 h-2.5 rounded-sm bg-rose-500 inline-block" /> Pengeluaran
                              </span>
                            </div>
                            <span>Maks: {formatShortIDR(maxFinVal)}</span>
                          </div>
                        </>
                      )}
                    </div>

                    <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between space-y-3">
                      <div>
                        <h3 className="text-xs sm:text-sm font-extrabold text-slate-900">Proporsi Keuangan</h3>
                        <p className="text-[10px] text-slate-500">Perbandingan kas masuk, keluar & modal stok</p>
                      </div>

                      <div className="w-full h-4 rounded-full bg-slate-100 overflow-hidden flex">
                        {totalInc > 0 && <div style={{ width: `${incPct}%` }} className="bg-emerald-500 h-full" />}
                        {totalExp > 0 && <div style={{ width: `${expPct}%` }} className="bg-rose-500 h-full" />}
                        {totalModal > 0 && <div style={{ width: `${modalPct}%` }} className="bg-blue-600 h-full" />}
                      </div>

                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 text-slate-600 font-medium">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Pemasukan
                          </span>
                          <span className="font-bold text-emerald-700">{formatShortIDR(totalInc)}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 text-slate-600 font-medium">
                            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Pengeluaran
                          </span>
                          <span className="font-bold text-rose-700">{formatShortIDR(totalExp)}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 text-slate-600 font-medium">
                            <span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> Modal Stok Aktif
                          </span>
                          <span className="font-bold text-blue-700">{formatShortIDR(totalModal)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 text-xs font-bold">Mutasi Transaksi ({transactions.length})</div>
                {transactions.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">Belum ada transaksi.</div>
                ) : (
                  transactions.map((t) => (
                    <div key={t.id} className="px-4 py-3 flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-bold truncate">{t.category}</p>
                        <p className="text-[11px] text-slate-500 truncate">{t.date} · {t.desc}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`text-xs sm:text-sm font-bold ${t.type === "INCOME" ? "text-emerald-600" : "text-rose-600"}`}>
                          {t.type === "INCOME" ? "+" : "-"}{formatShortIDR(t.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteConfirm({
                              type: "tx",
                              id: t.id,
                              name: t.category,
                              detail: `${t.date} · ${t.desc} (${formatIDR(t.amount)})`,
                            })
                          }
                          title="Hapus catatan transaksi"
                          className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* MOBILE BOTTOM NAVIGATION */}
      {page !== "detail" && (
        <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur border-t border-slate-200 px-2 pt-2 pb-4 grid grid-cols-5 items-end z-30 shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
          <button onClick={() => { setTab("home"); setPage("home"); }} className={`flex flex-col items-center gap-1 py-1 ${tab === "home" ? "text-blue-600 font-semibold" : "text-slate-400"}`}>
            <Home className="w-5 h-5" />
            <span className="text-[10px]">Home</span>
          </button>
          <button onClick={() => { setTab("collection"); setPage("collection"); }} className={`flex flex-col items-center gap-1 py-1 ${tab === "collection" ? "text-blue-600 font-semibold" : "text-slate-400"}`}>
            <Box className="w-5 h-5" />
            <span className="text-[10px]">Collection</span>
          </button>
          <div className="flex justify-center">
            <button
              onClick={() => openAddModal(null, null, "RAW", false)}
              className="-mt-6 w-12 h-12 rounded-full bg-slate-900 text-white shadow-lg flex items-center justify-center hover:bg-blue-600 ring-4 ring-blue-500/25 border-2 border-white"
            >
              <Plus className="w-6 h-6" />
            </button>
          </div>
          <button onClick={() => { setTab("sold"); setPage("sold"); }} className={`flex flex-col items-center gap-1 py-1 ${tab === "sold" ? "text-blue-600 font-semibold" : "text-slate-400"}`}>
            <ReceiptText className="w-5 h-5" />
            <span className="text-[10px]">Sold</span>
          </button>
          <button onClick={() => { setTab("finance"); setPage("finance"); }} className={`flex flex-col items-center gap-1 py-1 ${tab === "finance" ? "text-blue-600 font-semibold" : "text-slate-400"}`}>
            <Wallet className="w-5 h-5" />
            <span className="text-[10px]">Keuangan</span>
          </button>
        </nav>
      )}

      {/* FULLSCREEN IMAGE ZOOM LIGHTBOX */}
      {zoomedImg && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4 cursor-zoom-out"
          onClick={() => setZoomedImg(null)}
        >
          <button
            type="button"
            onClick={() => setZoomedImg(null)}
            className="absolute top-4 right-4 bg-white/15 hover:bg-white/25 text-white rounded-full px-4 py-2 text-xs font-bold flex items-center gap-1.5 shadow-lg"
          >
            <X className="w-4 h-4" /> Tutup
          </button>
          <img
            src={upgradeCardImage(zoomedImg)}
            alt="Zoomed Card"
            style={{ imageRendering: "-webkit-optimize-contrast" }}
            className="w-[82vw] max-w-[360px] max-h-[82vh] md:w-auto md:h-[78vh] md:max-h-[78vh] md:max-w-[560px] lg:max-w-[640px] rounded-2xl object-contain shadow-2xl bg-slate-900/40"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* MODAL TAMBAH / EDIT */}
      {showAddModal && (
        <div className="fixed inset-0 z-40 bg-slate-900/50 flex items-end sm:items-center justify-center sm:p-4">
          <div className="w-full max-w-md max-h-[90vh] bg-white rounded-t-3xl sm:rounded-3xl p-5 overflow-y-auto shadow-2xl">
            <div className="flex justify-between items-center mb-3">
              <h2 className="text-base font-bold">{editCardId ? "Edit Item" : "Tambah ke Collection"}</h2>
              <button onClick={() => setShowAddModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleSaveCard} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="flex items-center justify-between text-[10px] font-semibold text-slate-500 mb-1">
                    <span>TCG *</span>
                    {lockTcgField && <span className="text-[9px] text-amber-600 font-bold flex items-center gap-0.5"><Lock className="w-2.5 h-2.5" /> Terkunci</span>}
                  </label>
                  <select disabled={lockTcgField} value={fTcg} onChange={(e) => setFTcg(e.target.value)} className="w-full border rounded-xl px-2.5 py-2 font-semibold bg-white disabled:bg-slate-100">
                    <option value="Pokémon">Pokémon</option>
                    <option value="One Piece">One Piece</option>
                    <option value="Yu-Gi-Oh!">Yu-Gi-Oh!</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-1">Kategori *</label>
                  <select value={fCat} onChange={(e) => { setFCat(e.target.value); setFAvg(e.target.value === "BOX" || e.target.value === "PACK"); }} className="w-full border rounded-xl px-2.5 py-2 font-semibold bg-white">
                    <option value="RAW">Kartu RAW</option>
                    <option value="SLAB">Kartu SLAB</option>
                    <option value="BOX">Booster Box</option>
                    <option value="PACK">Booster Pack</option>
                  </select>
                </div>
              </div>

              {fCat === "SLAB" && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">Perusahaan Grading</label>
                    <select value={fComp} onChange={(e) => { setFComp(e.target.value); setFGradeVal(GRADING_SCALE[e.target.value][0]); }} className="w-full border rounded-xl px-2.5 py-2 font-semibold bg-white">
                      {GRADING_COMPANIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">Nilai Grade</label>
                    <select value={fGradeVal} onChange={(e) => setFGradeVal(e.target.value)} className="w-full border rounded-xl px-2.5 py-2 font-semibold bg-white">
                      {(GRADING_SCALE[fComp] || GRADING_SCALE.PSA).map((g) => <option key={g} value={g}>{g}</option>)}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">Nama Item *</label>
                <input required value={fName} onChange={(e) => setFName(e.target.value)} placeholder="Contoh: Charizard ex 199/165" className="w-full border rounded-xl px-3 py-2" />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-1">Set</label>
                  <input value={fSet} onChange={(e) => setFSet(e.target.value)} placeholder="Nama Set" className="w-full border rounded-xl px-3 py-2" />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-1">Qty *</label>
                  <input type="number" min="1" required value={fQty} onChange={(e) => setFQty(e.target.value)} className="w-full border rounded-xl px-3 py-2 font-bold" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-1">Modal / Unit (Rp) *</label>
                  <input required value={fBuy} onChange={(e) => setFBuy(formatDots(e.target.value))} placeholder="1.000.000" className="w-full border rounded-xl px-3 py-2 font-semibold" />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-1">Target Jual / Unit (Rp) *</label>
                  <input required value={fTarget} onChange={(e) => setFTarget(formatDots(e.target.value))} placeholder="1.500.000" className="w-full border rounded-xl px-3 py-2 font-semibold" />
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-blue-600" /> Foto Kartu / Produk (Opsional)
                  </span>
                  {fImg && (
                    <button type="button" onClick={() => setFImg("")} className="text-[10px] font-bold text-rose-600">
                      Hapus Foto
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  {fImg && (
                    <img src={fImg} alt="Preview" className="w-12 h-16 object-cover rounded-lg border border-slate-200 shrink-0" />
                  )}
                  <div className="flex-1 space-y-1.5 min-w-0">
                    <label className="flex items-center justify-center gap-1.5 w-full bg-white border border-dashed border-slate-300 hover:border-blue-500 rounded-lg py-2 px-3 cursor-pointer text-[11px] font-semibold text-slate-700 transition">
                      <Upload className="w-3.5 h-3.5 text-blue-600" />
                      <span>Upload dari Galeri / File</span>
                      <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                    </label>
                    <input
                      value={fImg.startsWith("data:") ? "" : fImg}
                      onChange={(e) => setFImg(e.target.value)}
                      placeholder="Atau tempel URL foto (https://...)"
                      className="w-full bg-white border rounded-lg px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">Batch PO (Opsional)</label>
                <select value={fBatch} onChange={(e) => setFBatch(e.target.value)} className="w-full border rounded-xl px-2.5 py-2 bg-white">
                  <option value="">-- Tanpa Batch --</option>
                  {batches.map((b) => <option key={b.id} value={b.id}>{b.name} ({formatIDR(b.shippingCost)})</option>)}
                </select>
              </div>

              <label className="flex items-start gap-2 bg-blue-50 border border-blue-100 rounded-xl p-2.5 text-[11px] text-blue-900">
                <input type="checkbox" checked={fAvg} onChange={(e) => setFAvg(e.target.checked)} className="mt-0.5" />
                <span><b>Average Costing</b>: Rata-ratakan modal pembelian berulang dengan nama & kategori sama.</span>
              </label>

              <button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 rounded-xl transition">Simpan</button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL SOLD */}
      {sellTarget && (
        <div className="fixed inset-0 z-40 bg-slate-900/50 flex items-end sm:items-center justify-center sm:p-4">
          <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl">
            <div className="flex justify-between items-center mb-2">
              <h2 className="text-base font-bold">Tandai Terjual</h2>
              <button onClick={() => setSellTarget(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleConfirmSell} className="space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-1">Tanggal</label>
                  <input type="date" required value={sDate} onChange={(e) => setSDate(e.target.value)} className="w-full border rounded-xl px-3 py-2" />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-1">Qty</label>
                  <input type="number" min="1" max={sellTarget.quantity} required value={sQty} onChange={(e) => setSQty(e.target.value)} className="w-full border rounded-xl px-3 py-2 font-bold" />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">Harga Sold / Unit (Rp) *</label>
                <input required value={sPrice} onChange={(e) => setSPrice(formatDots(e.target.value))} className="w-full border rounded-xl px-3 py-2 font-semibold" />
              </div>
              <button type="submit" className="w-full bg-emerald-600 text-white font-bold py-2.5 rounded-xl">Konfirmasi Sold</button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL BATCH PO */}
      {showBatchModal && (
        <div className="fixed inset-0 z-40 bg-slate-900/50 flex items-end sm:items-center justify-center sm:p-4">
          <div className="w-full max-w-md max-h-[85vh] bg-white rounded-t-3xl sm:rounded-3xl p-5 overflow-y-auto shadow-2xl">
            <div className="flex justify-between items-center mb-3">
              <h2 className="text-base font-bold">Batch PO & Ongkir Luar Negeri</h2>
              <button onClick={() => setShowBatchModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleSaveBatch} className="bg-slate-50 border rounded-xl p-3 space-y-2 text-xs mb-3">
              <input required value={bName} onChange={(e) => setBName(e.target.value)} placeholder="Nama Batch (misal: PO Jepang Des)" className="w-full bg-white border rounded-lg px-3 py-2" />
              <input value={bShip} onChange={(e) => setBShip(formatDots(e.target.value))} placeholder="Total Ongkir Luar Negeri (Rp)" className="w-full bg-white border rounded-lg px-3 py-2 font-semibold" />
              <button type="submit" className="w-full bg-blue-600 text-white font-bold py-2 rounded-lg">{editBatchId ? "Update & Bagi Rata" : "Simpan Batch"}</button>
            </form>
            <div className="space-y-2">
              {batches.map((b) => (
                <div key={b.id} className="border rounded-xl p-3 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold">{b.name}</p>
                    <p className="text-[10px] text-slate-500">Ongkir: {formatIDR(b.shippingCost)}</p>
                  </div>
                  <button onClick={() => { setEditBatchId(b.id); setBName(b.name); setBShip(formatDots(b.shippingCost)); }} className="bg-slate-100 px-2.5 py-1.5 rounded-lg font-bold text-[11px]">
                    Edit Ongkir
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL TRANSAKSI MANUAL */}
      {showTxModal && (
        <div className="fixed inset-0 z-40 bg-slate-900/50 flex items-end sm:items-center justify-center sm:p-4">
          <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl">
            <div className="flex justify-between items-center mb-3">
              <h2 className="text-base font-bold">Catat Transaksi</h2>
              <button onClick={() => setShowTxModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setTransactions([{ id: "tx_" + Date.now(), type: txType, category: txCat, amount: parseDots(txAmt), date: txDate, desc: txDesc }, ...transactions]);
                setShowTxModal(false);
                notify("Transaksi dicatat!");
              }}
              className="space-y-2.5 text-xs"
            >
              <input type="date" required value={txDate} onChange={(e) => setTxDate(e.target.value)} className="w-full border rounded-xl px-3 py-2" />
              <select value={txType} onChange={(e) => setTxType(e.target.value as any)} className="w-full border rounded-xl px-3 py-2 bg-white">
                <option value="EXPENSE">Pengeluaran</option>
                <option value="INCOME">Pemasukan</option>
              </select>
              <input required value={txCat} onChange={(e) => setTxCat(e.target.value)} placeholder="Kategori (Grading / Sleeve / Ongkir)" className="w-full border rounded-xl px-3 py-2" />
              <input required value={txAmt} onChange={(e) => setTxAmt(formatDots(e.target.value))} placeholder="Nominal (Rp)" className="w-full border rounded-xl px-3 py-2 font-semibold" />
              <input required value={txDesc} onChange={(e) => setTxDesc(e.target.value)} placeholder="Keterangan" className="w-full border rounded-xl px-3 py-2" />
              <button type="submit" className="w-full bg-slate-900 text-white font-bold py-2.5 rounded-xl">Simpan</button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI HAPUS */}
      {deleteConfirm && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDeleteConfirm(null)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-extrabold text-slate-900">Yakin ingin menghapus barang ini?</h3>
                <p className="text-xs font-bold text-slate-800 mt-1 truncate">{deleteConfirm.name}</p>
                {deleteConfirm.detail && (
                  <p className="text-[11px] text-slate-500 mt-0.5">{deleteConfirm.detail}</p>
                )}
                <p className="text-[11px] text-rose-600 mt-2">
                  Tindakan ini permanen dan catatan modal/transaksi terkait juga akan dihapus.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold py-2.5 rounded-xl transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  if (deleteConfirm.type === "card") handleDeleteCard(deleteConfirm.id);
                  else if (deleteConfirm.type === "sale") handleDeleteSale(deleteConfirm.id);
                  else handleDeleteTransaction(deleteConfirm.id);
                  setDeleteConfirm(null);
                }}
                className="w-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold py-2.5 rounded-xl transition"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
