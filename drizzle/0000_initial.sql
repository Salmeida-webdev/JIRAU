CREATE TABLE IF NOT EXISTS channels (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('storefront', 'marketplace', 'messaging', 'social')),
  status TEXT NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'attention', 'paused')),
  color TEXT NOT NULL,
  external_label TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_sync_at TEXT
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  image_url TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'draft', 'archived')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS inventory (
  product_id TEXT PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
  on_hand INTEGER NOT NULL DEFAULT 0 CHECK (on_hand >= 0),
  reserved INTEGER NOT NULL DEFAULT 0 CHECK (reserved >= 0 AND reserved <= on_hand),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS listings (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  channel_id TEXT NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  external_listing_id TEXT NOT NULL,
  channel_title TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  published_quantity INTEGER NOT NULL DEFAULT 0 CHECK (published_quantity >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'out_of_sync')),
  last_synced_at TEXT,
  UNIQUE (channel_id, external_listing_id),
  UNIQUE (channel_id, product_id)
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL REFERENCES channels(id),
  external_order_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('new', 'paid', 'processing', 'shipped', 'delivered', 'cancelled')),
  total_cents INTEGER NOT NULL DEFAULT 0 CHECK (total_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'BRL',
  placed_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (channel_id, external_order_id)
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
  sku TEXT NOT NULL,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0)
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS inventory_movements (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  movement_type TEXT NOT NULL CHECK (movement_type IN ('received', 'reserved', 'released', 'sold', 'adjustment')),
  quantity INTEGER NOT NULL,
  reference_type TEXT,
  reference_id TEXT,
  note TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS channel_events (
  id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL REFERENCES channels(id),
  event_key TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('sale', 'cancellation', 'catalog_update', 'inventory_update', 'status_update')),
  order_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
  payload_json TEXT NOT NULL,
  processing_status TEXT NOT NULL CHECK (processing_status IN ('processed', 'duplicate', 'failed', 'ignored')),
  message TEXT,
  occurred_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (channel_id, event_key)
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS sync_runs (
  id TEXT PRIMARY KEY,
  run_type TEXT NOT NULL CHECK (run_type IN ('import_catalog', 'import_orders', 'outbound_sync', 'reconciliation')),
  channel_id TEXT REFERENCES channels(id),
  source_name TEXT,
  status TEXT NOT NULL CHECK (status IN ('running', 'succeeded', 'partial', 'failed')),
  row_count INTEGER NOT NULL DEFAULT 0,
  success_count INTEGER NOT NULL DEFAULT 0,
  duplicate_count INTEGER NOT NULL DEFAULT 0,
  failure_count INTEGER NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at TEXT
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS sync_run_rows (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES sync_runs(id) ON DELETE CASCADE,
  row_number INTEGER NOT NULL,
  external_key TEXT,
  status TEXT NOT NULL CHECK (status IN ('succeeded', 'duplicate', 'failed', 'skipped')),
  message TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (run_id, row_number)
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS sync_jobs (
  id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL REFERENCES channels(id),
  run_id TEXT REFERENCES sync_runs(id) ON DELETE SET NULL,
  job_type TEXT NOT NULL CHECK (job_type IN ('inventory', 'price', 'order_status', 'catalog')),
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TEXT,
  last_error TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS sync_attempts (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL REFERENCES sync_jobs(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('succeeded', 'failed', 'duplicate')),
  request_json TEXT NOT NULL,
  response_json TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (job_id, attempt_number)
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY,
  alert_type TEXT NOT NULL CHECK (alert_type IN ('price', 'inventory', 'order_status', 'sync_failure', 'low_stock')),
  severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
  channel_id TEXT REFERENCES channels(id),
  product_id TEXT REFERENCES products(id),
  order_id TEXT REFERENCES orders(id),
  job_id TEXT REFERENCES sync_jobs(id),
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
  resolution_note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at TEXT
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS demo_meta (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  seed_version INTEGER NOT NULL,
  reset_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint

-- CHECK constraints make an insufficient reservation abort the enclosing D1 batch.
CREATE TABLE IF NOT EXISTS reservation_guards (
  order_key TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id),
  requested INTEGER NOT NULL,
  available INTEGER NOT NULL,
  CHECK (requested <= available),
  UNIQUE (order_key, product_id)
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS order_transitions (
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  transition TEXT NOT NULL,
  event_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (order_id, transition)
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS idx_orders_status_date ON orders(status, placed_at DESC);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS idx_orders_channel_date ON orders(channel_id, placed_at DESC);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS idx_listings_product ON listings(product_id);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS idx_listings_channel ON listings(channel_id, status);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS idx_events_created ON channel_events(created_at DESC);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS idx_sync_runs_started ON sync_runs(started_at DESC);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS idx_sync_jobs_status ON sync_jobs(status, created_at DESC);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS idx_alerts_status_created ON alerts(status, created_at DESC);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS idx_movements_product_created ON inventory_movements(product_id, created_at DESC);
--> statement-breakpoint

