CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS catalog_cards (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  game TEXT NOT NULL CHECK (game IN ('POKEMON', 'ONE_PIECE', 'YUGIOH')),
  tcgcsv_category_id INTEGER NOT NULL,
  tcgcsv_group_id INTEGER NOT NULL,
  tcgcsv_product_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  set_name TEXT NOT NULL,
  card_number TEXT DEFAULT '',
  image_url TEXT DEFAULT '',
  market_price_usd NUMERIC DEFAULT 0,
  market_price_idr NUMERIC DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(tcgcsv_category_id, tcgcsv_product_id)
);

CREATE TABLE IF NOT EXISTS purchase_batches (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  purchase_date DATE DEFAULT CURRENT_DATE,
  shipping_cost NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cards (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  batch_id UUID REFERENCES purchase_batches(id) ON DELETE SET NULL,
  product_key TEXT NOT NULL DEFAULT '',
  game TEXT NOT NULL DEFAULT 'POKEMON',
  name TEXT NOT NULL,
  set_name TEXT NOT NULL DEFAULT '-',
  card_number TEXT DEFAULT '',
  card_type TEXT NOT NULL DEFAULT 'RAW',
  condition TEXT NOT NULL DEFAULT 'RAW',
  image_url TEXT DEFAULT '',
  base_buy_price NUMERIC NOT NULL DEFAULT 0,
  shipping_per_unit NUMERIC NOT NULL DEFAULT 0,
  buy_price NUMERIC NOT NULL DEFAULT 0,
  target_sell_price NUMERIC NOT NULL DEFAULT 0,
  last_market_price NUMERIC DEFAULT 0,
  quantity INTEGER NOT NULL DEFAULT 1,
  initial_quantity INTEGER NOT NULL DEFAULT 1,
  average_cost BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT DEFAULT 'AVAILABLE',
  purchase_date DATE DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sales (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  card_id UUID REFERENCES cards(id) ON DELETE SET NULL,
  batch_id UUID REFERENCES purchase_batches(id) ON DELETE SET NULL,
  product_key TEXT NOT NULL DEFAULT '',
  card_name TEXT NOT NULL,
  set_name TEXT DEFAULT '-',
  card_type TEXT DEFAULT 'RAW',
  condition TEXT DEFAULT 'RAW',
  image_url TEXT DEFAULT '',
  quantity INTEGER NOT NULL DEFAULT 1,
  sold_date DATE NOT NULL DEFAULT CURRENT_DATE,
  buy_price NUMERIC NOT NULL DEFAULT 0,
  sold_price NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS transactions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('INCOME', 'EXPENSE')),
  category TEXT NOT NULL,
  amount NUMERIC NOT NULL,
  transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
  description TEXT DEFAULT '',
  reference_id TEXT,
  reference_type TEXT DEFAULT 'MANUAL',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
