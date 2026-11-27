ALTER TABLE orders ADD COLUMN channel_status TEXT NOT NULL DEFAULT 'new'
  CHECK (channel_status IN ('new', 'paid', 'processing', 'shipped', 'delivered', 'cancelled'));
--> statement-breakpoint

UPDATE orders SET channel_status = status;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS idx_orders_channel_status ON orders(channel_id, channel_status);
--> statement-breakpoint

