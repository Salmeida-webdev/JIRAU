export interface D1Result<T = unknown> {
  success?: boolean;
  results?: T[];
  meta?: { changes?: number; last_row_id?: number };
  error?: string;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}

export interface D1Database {
  prepare(sql: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
}

export interface Env {
  DB: D1Database;
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export type ChannelKind = 'storefront' | 'marketplace' | 'messaging' | 'social';
export type OrderStatus = 'new' | 'paid' | 'processing' | 'shipped' | 'delivered' | 'cancelled';

export interface CsvOrderRow {
  channel: string;
  external_order_id: string;
  event_id?: string;
  sku: string;
  quantity: number | string;
  unit_price_cents: number | string;
  status: OrderStatus;
  channel_status?: OrderStatus;
  customer_name?: string;
  occurred_at?: string;
}

export interface CsvCatalogRow {
  sku: string;
  name: string;
  category: string;
  price_cents: number | string;
  description?: string;
  image_url?: string;
  stock?: number | string;
}
