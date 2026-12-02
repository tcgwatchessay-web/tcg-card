import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const vaultId = (searchParams.get("vaultId") || "default").trim() || "default";

  const supabase = getSupabase();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, configured: false, error: "SUPABASE_NOT_CONFIGURED" },
      { status: 200 }
    );
  }

  try {
    const { data, error } = await supabase
      .from("user_vault")
      .select("vault_id, cards, sales, transactions, batches, updated_at")
      .eq("vault_id", vaultId)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { ok: false, configured: true, error: error.message },
        { status: 200 }
      );
    }

    if (!data) {
      return NextResponse.json({
        ok: true,
        configured: true,
        exists: false,
        cards: [],
        sales: [],
        transactions: [],
        batches: [],
        updated_at: null,
      });
    }

    return NextResponse.json({
      ok: true,
      configured: true,
      exists: true,
      cards: Array.isArray(data.cards) ? data.cards : [],
      sales: Array.isArray(data.sales) ? data.sales : [],
      transactions: Array.isArray(data.transactions) ? data.transactions : [],
      batches: Array.isArray(data.batches) ? data.batches : [],
      updated_at: data.updated_at || null,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        configured: true,
        error: err instanceof Error ? err.message : "SYNC_GET_ERROR",
      },
      { status: 200 }
    );
  }
}

export async function POST(req: NextRequest) {
  const supabase = getSupabase();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, configured: false, error: "SUPABASE_NOT_CONFIGURED" },
      { status: 200 }
    );
  }

  try {
    const body = await req.json();
    const vaultId = String(body?.vaultId || "default").trim() || "default";
    const cards = Array.isArray(body?.cards) ? body.cards : [];
    const sales = Array.isArray(body?.sales) ? body.sales : [];
    const transactions = Array.isArray(body?.transactions) ? body.transactions : [];
    const batches = Array.isArray(body?.batches) ? body.batches : [];
    const updatedAt = new Date().toISOString();

    const { error } = await supabase.from("user_vault").upsert(
      {
        vault_id: vaultId,
        cards,
        sales,
        transactions,
        batches,
        updated_at: updatedAt,
      },
      { onConflict: "vault_id" }
    );

    if (error) {
      return NextResponse.json(
        { ok: false, configured: true, error: error.message },
        { status: 200 }
      );
    }

    return NextResponse.json({
      ok: true,
      configured: true,
      updated_at: updatedAt,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        configured: true,
        error: err instanceof Error ? err.message : "SYNC_POST_ERROR",
      },
      { status: 200 }
    );
  }
}
