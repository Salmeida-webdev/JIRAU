import { ensureSeeded, seedDemo } from './seed';
import type { CsvCatalogRow, CsvOrderRow, D1Database, D1PreparedStatement, Env, OrderStatus } from './types';

type Row = Record<string, unknown>;
const id = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const activeReservationStatuses = ['new', 'paid', 'processing'];
const orderStatuses = new Set<OrderStatus>(['new', 'paid', 'processing', 'shipped', 'delivered', 'cancelled']);

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

async function readBody<T>(request: Request): Promise<T> {
  try { return await request.json() as T; } catch { throw new Error('O corpo da solicitação precisa ser um JSON válido.'); }
}

async function all<T extends Row = Row>(db: D1Database, sql: string, ...values: unknown[]): Promise<T[]> {
  const result = await db.prepare(sql).bind(...values).all<T>();
  return result.results || [];
}

async function first<T extends Row = Row>(db: D1Database, sql: string, ...values: unknown[]): Promise<T | null> {
  return await db.prepare(sql).bind(...values).first<T>();
}

async function loadState(env: Env) {
  const db = env.DB;
  const [channels, products, listings, orderRows, alerts, jobs, attempts, runs, events, movements] = await Promise.all([
    all(db, `SELECT c.*, COUNT(DISTINCT l.id) AS listing_count,
      (SELECT COUNT(*) FROM sync_jobs j WHERE j.channel_id=c.id AND j.status='failed') AS failed_count
      FROM channels c LEFT JOIN listings l ON l.channel_id=c.id GROUP BY c.id ORDER BY c.name`),
    all(db, `SELECT p.*, i.on_hand, i.reserved, (i.on_hand-i.reserved) AS available,
      COUNT(DISTINCT l.id) AS listing_count
      FROM products p JOIN inventory i ON i.product_id=p.id
      LEFT JOIN listings l ON l.product_id=p.id GROUP BY p.id ORDER BY p.name`),
    all(db, `SELECT l.*, c.slug AS channel_slug, c.name AS channel_name, c.color AS channel_color,
      p.sku, p.price_cents AS central_price_cents, i.on_hand, i.reserved,
      (i.on_hand-i.reserved) AS central_available
      FROM listings l JOIN channels c ON c.id=l.channel_id JOIN products p ON p.id=l.product_id
      JOIN inventory i ON i.product_id=p.id ORDER BY p.name, c.name`),
    all(db, `SELECT o.*, c.slug AS channel_slug, c.name AS channel_name, c.color AS channel_color
      FROM orders o JOIN channels c ON c.id=o.channel_id ORDER BY o.placed_at DESC`),
    all(db, `SELECT a.*, c.slug AS channel_slug, c.name AS channel_name, p.name AS product_name,
      p.sku, o.external_order_id, j.status AS job_status FROM alerts a
      LEFT JOIN channels c ON c.id=a.channel_id LEFT JOIN products p ON p.id=a.product_id
      LEFT JOIN orders o ON o.id=a.order_id LEFT JOIN sync_jobs j ON j.id=a.job_id
      ORDER BY CASE a.severity WHEN 'critical' THEN 0 WHEN 'warning' THEN 1 ELSE 2 END, a.created_at DESC`),
    all(db, `SELECT j.*, c.slug AS channel_slug, c.name AS channel_name, c.color AS channel_color,
      COALESCE(p.name,o.external_order_id) AS product_name, p.sku FROM sync_jobs j JOIN channels c ON c.id=j.channel_id
      LEFT JOIN products p ON p.id=j.entity_id LEFT JOIN orders o ON o.id=j.entity_id ORDER BY j.created_at DESC LIMIT 30`),
    all(db, `SELECT a.* FROM sync_attempts a ORDER BY a.created_at DESC LIMIT 80`),
    all(db, `SELECT * FROM sync_runs ORDER BY started_at DESC LIMIT 20`),
    all(db, `SELECT e.*, c.name AS channel_name, c.slug AS channel_slug, o.external_order_id
      FROM channel_events e JOIN channels c ON c.id=e.channel_id LEFT JOIN orders o ON o.id=e.order_id
      ORDER BY e.created_at DESC LIMIT 30`),
    all(db, `SELECT m.*, p.sku, p.name AS product_name FROM inventory_movements m
      JOIN products p ON p.id=m.product_id ORDER BY m.created_at DESC LIMIT 30`),
  ]);
  const orderIds = orderRows.map((row: Row) => row.id as string);
  let items: Row[] = [];
  if (orderIds.length) {
    const placeholders = orderIds.map(() => '?').join(',');
    items = await all(db, `SELECT oi.*,p.image_url FROM order_items oi LEFT JOIN products p ON p.id=oi.product_id WHERE oi.order_id IN (${placeholders})`, ...orderIds);
  }
  const orders: Array<Row & { items: Row[] }> = (orderRows as Row[]).map((order: Row) => ({ ...order, items: items.filter(item => item.order_id === order.id) }));
  const openAlerts = alerts.filter(alert => alert.status === 'open');
  const failedJobs = jobs.filter(job => job.status === 'failed');
  return {
    channels, products, listings, orders, alerts, jobs, attempts, runs, events, movements,
    meta: {
      open_alerts: openAlerts.length,
      failed_jobs: failedJobs.length,
      active_orders: orders.filter((order: Row) => activeReservationStatuses.includes(String(order.status))).length,
      total_orders: orders.length,
      updated_at: now(),
    },
  };
}

async function createRun(env: Env, runType: string, channelId: string | null, sourceName: string | null, rowCount = 0) {
  const runId = id();
  await env.DB.prepare(`INSERT INTO sync_runs (id,run_type,channel_id,source_name,status,row_count,started_at)
    VALUES (?,?,?,?,?,?,?)`).bind(runId, runType, channelId, sourceName, 'running', rowCount, now()).run();
  return runId;
}

async function logRunRow(env: Env, runId: string, rowNumber: number, key: string | null, status: string, message: string, payload: unknown) {
  await env.DB.prepare(`INSERT INTO sync_run_rows (id,run_id,row_number,external_key,status,message,payload_json,created_at)
    VALUES (?,?,?,?,?,?,?,?)`).bind(id(), runId, rowNumber, key, status, message, JSON.stringify(payload), now()).run();
  const column = status === 'succeeded' ? 'success_count' : status === 'duplicate' ? 'duplicate_count' : 'failure_count';
  await env.DB.prepare(`UPDATE sync_runs SET ${column}=${column}+1 WHERE id=?`).bind(runId).run();
}

async function finishRun(env: Env, runId: string) {
  await env.DB.prepare(`UPDATE sync_runs SET status=CASE
    WHEN failure_count>0 AND success_count+duplicate_count>0 THEN 'partial'
    WHEN failure_count>0 THEN 'failed' ELSE 'succeeded' END, finished_at=? WHERE id=?`)
    .bind(now(), runId).run();
}

async function processJob(env: Env, jobId: string) {
  const job = await first<Row>(env.DB, 'SELECT * FROM sync_jobs WHERE id=?', jobId);
  if (!job) throw new Error('Sincronização não encontrada.');
  if (job.status === 'succeeded') return { status: 'succeeded', alreadyDone: true };
  const attemptNumber = Number(job.attempt_count) + 1;
  if (job.job_type === 'order_status') {
    const order = await first<Row>(env.DB, 'SELECT * FROM orders WHERE id=? AND channel_id=?', job.entity_id, job.channel_id);
    if (!order) {
      const message = 'Pedido não encontrado para atualizar o status do canal.';
      await recordJobFailure(env, job, attemptNumber, message, { order_id: job.entity_id });
      return { status: 'failed', message };
    }
    const eventKey = `STATUS-SYNC-${job.id}`;
    await env.DB.batch([
      env.DB.prepare('UPDATE orders SET channel_status=status,updated_at=? WHERE id=?').bind(now(), order.id),
      env.DB.prepare("UPDATE sync_jobs SET status='succeeded',attempt_count=?,last_error=NULL,updated_at=? WHERE id=?").bind(attemptNumber, now(), jobId),
      env.DB.prepare("INSERT INTO sync_attempts (id,job_id,attempt_number,status,request_json,response_json,created_at) VALUES (?,?,?,?,?,?,?)")
        .bind(id(), jobId, attemptNumber, 'succeeded', JSON.stringify({ order_id: order.id, status: order.status }), JSON.stringify({ channel_status: order.status, simulated: true }), now()),
      env.DB.prepare("UPDATE alerts SET status='resolved',resolution_note='Status enviado ao conector simulado.',resolved_at=? WHERE order_id=? AND alert_type='order_status' AND status='open'").bind(now(), order.id),
      env.DB.prepare('UPDATE channels SET last_sync_at=?,status=CASE WHEN status="attention" AND NOT EXISTS (SELECT 1 FROM sync_jobs WHERE channel_id=? AND status="failed" AND id<>?) THEN "connected" ELSE status END WHERE id=?')
        .bind(now(), job.channel_id, job.id, job.channel_id),
      env.DB.prepare(`INSERT INTO channel_events (id,channel_id,event_key,event_type,order_id,payload_json,processing_status,message,occurred_at,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?)`).bind(id(), job.channel_id, eventKey, 'status_update', order.id, JSON.stringify({ status: order.status }), 'processed', 'Status central enviado pelo conector demonstrativo.', now(), now()),
    ]);
    return { status: 'succeeded' };
  }
  const [listing, inventory, product] = await Promise.all([
    first<Row>(env.DB, `SELECT * FROM listings WHERE channel_id=? AND product_id=?`, job.channel_id, job.entity_id),
    first<Row>(env.DB, 'SELECT * FROM inventory WHERE product_id=?', job.entity_id),
    first<Row>(env.DB, 'SELECT * FROM products WHERE id=?', job.entity_id),
  ]);
  const requestPayload = { job_type: job.job_type, entity_id: job.entity_id, channel_id: job.channel_id };
  if (!listing || !inventory || !product) {
    const message = 'Anúncio ou produto não encontrado para sincronizar.';
    await recordJobFailure(env, job, attemptNumber, message, requestPayload);
    return { status: 'failed', message };
  }

  // One deterministic failure demonstrates retries without contacting a real connector.
  const shouldFail = job.channel_id === 'ch-marketplace' && job.entity_id === 'pr-shoe' && attemptNumber === 1;
  if (shouldFail) {
    const message = 'Timeout simulado no conector do Marketplace; a nova tentativa pode ser feita pelo painel.';
    await recordJobFailure(env, job, attemptNumber, message, { ...requestPayload, available: Number(inventory.on_hand) - Number(inventory.reserved) });
    return { status: 'failed', message };
  }

  const available = Number(inventory.on_hand) - Number(inventory.reserved);
  const newPrice = job.job_type === 'price' ? Number(product.price_cents) : Number(listing.price_cents);
  const newQuantity = job.job_type === 'inventory' ? available : Number(listing.published_quantity);
  const resultPayload = { price_cents: newPrice, published_quantity: newQuantity, simulated: true };
  await env.DB.batch([
    env.DB.prepare(`UPDATE listings SET price_cents=?,published_quantity=?,status='active',last_synced_at=? WHERE id=?`)
      .bind(newPrice, newQuantity, now(), listing.id),
    env.DB.prepare(`UPDATE sync_jobs SET status='succeeded',attempt_count=?,last_error=NULL,updated_at=? WHERE id=?`)
      .bind(attemptNumber, now(), jobId),
    env.DB.prepare(`INSERT INTO sync_attempts (id,job_id,attempt_number,status,request_json,response_json,created_at) VALUES (?,?,?,?,?,?,?)`)
      .bind(id(), jobId, attemptNumber, 'succeeded', JSON.stringify({ ...requestPayload, available }), JSON.stringify(resultPayload), now()),
    env.DB.prepare(`UPDATE alerts SET status='resolved',resolution_note='Conector simulado atualizado com sucesso.',resolved_at=? WHERE job_id=? AND status='open'`)
      .bind(now(), jobId),
    env.DB.prepare(`UPDATE channels SET last_sync_at=?,status='connected' WHERE id=?`).bind(now(), job.channel_id),
  ]);
  return { status: 'succeeded', result: resultPayload };
}

async function recordJobFailure(env: Env, job: Row, attemptNumber: number, message: string, payload: unknown) {
  const statements = [
    env.DB.prepare(`UPDATE sync_jobs SET status='failed',attempt_count=?,last_error=?,updated_at=? WHERE id=?`)
      .bind(attemptNumber, message, now(), job.id),
    env.DB.prepare(`INSERT INTO sync_attempts (id,job_id,attempt_number,status,request_json,response_json,error_message,created_at) VALUES (?,?,?,?,?,?,?,?)`)
      .bind(id(), job.id, attemptNumber, 'failed', JSON.stringify(payload), null, message, now()),
    env.DB.prepare(`UPDATE channels SET status='attention' WHERE id=?`).bind(job.channel_id),
  ];
  const existing = await first<Row>(env.DB, `SELECT id FROM alerts WHERE job_id=? AND status='open'`, job.id);
  if (!existing) {
    statements.push(env.DB.prepare(`INSERT INTO alerts (id,alert_type,severity,channel_id,product_id,job_id,title,detail,status,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?)`).bind(id(), 'sync_failure', 'warning', job.channel_id, job.entity_id, job.id, 'Falha de sincronização', message, 'open', now()));
  }
  await env.DB.batch(statements);
}

async function syncInventory(env: Env, productIds: string[]) {
  const uniqueProducts = [...new Set(productIds)];
  for (const productId of uniqueProducts) {
    const runId = await createRun(env, 'outbound_sync', null, `Estoque · ${productId}`);
    const listings = await all<Row>(env.DB, 'SELECT id,channel_id FROM listings WHERE product_id=?', productId);
    const jobIds = listings.map(() => id());
    const statements: D1PreparedStatement[] = listings.map((listing, index) => env.DB.prepare(`INSERT INTO sync_jobs
      (id,channel_id,run_id,job_type,entity_type,entity_id,status,attempt_count,idempotency_key,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`).bind(jobIds[index], listing.channel_id, runId, 'inventory', 'product', productId, 'pending', 0, `inventory:${runId}:${listing.id}`, now(), now()));
    await env.DB.batch(statements);
    let succeeded = 0;
    let failed = 0;
    for (const jobId of jobIds) {
      const result = await processJob(env, jobId);
      if (result.status === 'succeeded') succeeded++;
      else failed++;
    }
    await env.DB.prepare(`UPDATE sync_runs SET row_count=?,success_count=?,failure_count=?,status=?,finished_at=? WHERE id=?`)
      .bind(jobIds.length, succeeded, failed, failed ? 'partial' : 'succeeded', now(), runId).run();
  }
}

async function enqueueOrderStatusSync(env: Env, orderId: string) {
  const order = await first<Row>(env.DB, 'SELECT * FROM orders WHERE id=?', orderId);
  if (!order || order.status === order.channel_status) return;
  const runId = await createRun(env, 'outbound_sync', String(order.channel_id), `Status · ${order.external_order_id}`, 1);
  const jobId = id();
  await env.DB.prepare(`INSERT INTO sync_jobs (id,channel_id,run_id,job_type,entity_type,entity_id,status,attempt_count,idempotency_key,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`).bind(jobId, order.channel_id, runId, 'order_status', 'order', order.id, 'pending', 0, `order-status:${runId}:${order.id}`, now(), now()).run();
  const result = await processJob(env, jobId);
  await env.DB.prepare(`UPDATE sync_runs SET status=?,row_count=1,success_count=?,failure_count=?,finished_at=? WHERE id=?`)
    .bind(result.status === 'succeeded' ? 'succeeded' : 'partial', result.status === 'succeeded' ? 1 : 0, result.status === 'failed' ? 1 : 0, now(), runId).run();
}

async function createPriceJobs(env: Env, productId: string) {
  const runId = await createRun(env, 'outbound_sync', null, `Preço · ${productId}`);
  const listings = await all<Row>(env.DB, 'SELECT id,channel_id FROM listings WHERE product_id=?', productId);
  const jobIds = listings.map(() => id());
  await env.DB.batch(listings.map((listing, index) => env.DB.prepare(`INSERT INTO sync_jobs
    (id,channel_id,run_id,job_type,entity_type,entity_id,status,attempt_count,idempotency_key,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`).bind(jobIds[index], listing.channel_id, runId, 'price', 'product', productId, 'pending', 0, `price:${runId}:${listing.id}`, now(), now())));
  let succeeded = 0; let failed = 0;
  for (const jobId of jobIds) {
    const result = await processJob(env, jobId);
    if (result.status === 'succeeded') succeeded++; else failed++;
  }
  await env.DB.prepare(`UPDATE sync_runs SET row_count=?,success_count=?,failure_count=?,status=?,finished_at=? WHERE id=?`)
    .bind(jobIds.length, succeeded, failed, failed ? 'partial' : 'succeeded', now(), runId).run();
}

async function reconcile(env: Env) {
  const rows = await all<Row>(env.DB, `SELECT l.*,p.name,p.sku,p.price_cents,i.on_hand,i.reserved,c.name AS channel_name
    FROM listings l JOIN products p ON p.id=l.product_id JOIN inventory i ON i.product_id=p.id JOIN channels c ON c.id=l.channel_id`);
  const created: string[] = [];
  for (const row of rows) {
    const available = Number(row.on_hand) - Number(row.reserved);
    const product = await first<Row>(env.DB, 'SELECT price_cents FROM products WHERE id=?', row.product_id);
    const priceMismatch = Number(row.price_cents) !== Number(product?.price_cents);
    const stockMismatch = Number(row.published_quantity) !== available;
    for (const issue of [
      priceMismatch ? { type: 'price', severity: 'warning', title: 'Preço diferente no canal', detail: `${row.channel_name}: anúncio ${(Number(row.price_cents) / 100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}; central ${(Number(product?.price_cents) / 100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}.` } : null,
      stockMismatch ? { type: 'inventory', severity: available === 0 ? 'critical' : 'warning', title: 'Disponibilidade divergente', detail: `${row.channel_name}: anúncio com ${row.published_quantity} un.; central com ${available} un. disponíveis.` } : null,
    ].filter(Boolean) as Array<{ type: string; severity: string; title: string; detail: string }>) {
      const existing = await first<Row>(env.DB, `SELECT id FROM alerts WHERE alert_type=? AND channel_id=? AND product_id=? AND status='open'`, issue.type, row.channel_id, row.product_id);
      if (!existing) {
        const alertId = id();
        await env.DB.prepare(`INSERT INTO alerts (id,alert_type,severity,channel_id,product_id,title,detail,status,created_at) VALUES (?,?,?,?,?,?,?,?,?)`)
          .bind(alertId, issue.type, issue.severity, row.channel_id, row.product_id, issue.title, issue.detail, 'open', now()).run();
        created.push(alertId);
      }
    }
  }
  const orderMismatches = await all<Row>(env.DB, `SELECT o.*,c.name AS channel_name FROM orders o JOIN channels c ON c.id=o.channel_id WHERE o.status<>o.channel_status`);
  for (const order of orderMismatches) {
    const existing = await first<Row>(env.DB, `SELECT id FROM alerts WHERE alert_type='order_status' AND order_id=? AND status='open'`, order.id);
    if (!existing) {
      const alertId = id();
      await env.DB.prepare(`INSERT INTO alerts (id,alert_type,severity,channel_id,order_id,title,detail,status,created_at) VALUES (?,?,?,?,?,?,?,?,?)`)
        .bind(alertId, 'order_status', 'warning', order.channel_id, order.id, 'Status do pedido diverge no canal', `${order.external_order_id}: painel ${order.status}; canal ${order.channel_status}.`, 'open', now()).run();
      created.push(alertId);
    }
  }
  return { inspected: rows.length + orderMismatches.length, created: created.length };
}

async function importOrders(env: Env, rows: CsvOrderRow[], sourceName: string) {
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > 500) throw new Error('Importe entre 1 e 500 linhas por arquivo.');
  const runId = await createRun(env, 'import_orders', null, sourceName, rows.length);
  const grouped = new Map<string, { channelSlug: string; externalId: string; items: CsvOrderRow[]; originalRows: number[] }>();
  rows.forEach((row, index) => {
    const slug = String(row.channel || '').trim().toLowerCase();
    const externalId = String(row.external_order_id || '').trim();
    const key = `${slug}::${externalId}`;
    if (!externalId || !slug) {
      grouped.set(`invalid-${index}`, { channelSlug: slug, externalId, items: [row], originalRows: [index + 1] });
      return;
    }
    const group = grouped.get(key) || { channelSlug: slug, externalId, items: [], originalRows: [] };
    group.items.push(row); group.originalRows.push(index + 1); grouped.set(key, group);
  });

  const changedProducts: string[] = [];
  for (const group of grouped.values()) {
    const firstRow = group.items[0];
    const channel = await first<Row>(env.DB, 'SELECT id FROM channels WHERE slug=?', group.channelSlug);
    if (!channel || !group.externalId) {
      for (const rowNumber of group.originalRows) await logRunRow(env, runId, rowNumber, group.externalId || null, 'failed', 'Canal ou identificador externo ausente/desconhecido.', firstRow);
      continue;
    }
    const existing = await first<Row>(env.DB, 'SELECT id FROM orders WHERE channel_id=? AND external_order_id=?', channel.id, group.externalId);
    const eventKey = String(firstRow.event_id || `IMPORT-${group.channelSlug}-${group.externalId}`).trim();
    const duplicateEvent = await first<Row>(env.DB, 'SELECT id FROM channel_events WHERE channel_id=? AND event_key=?', channel.id, eventKey);
    if (existing || duplicateEvent) {
      const message = 'Pedido/evento repetido reconhecido; nenhuma nova reserva foi criada.';
      await env.DB.prepare(`INSERT OR IGNORE INTO channel_events (id,channel_id,event_key,event_type,order_id,payload_json,processing_status,message,occurred_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`)
        .bind(id(), channel.id, eventKey, 'sale', existing?.id || null, JSON.stringify(group.items), 'duplicate', message, firstRow.occurred_at || now(), now()).run();
      for (const rowNumber of group.originalRows) await logRunRow(env, runId, rowNumber, group.externalId, 'duplicate', message, firstRow);
      continue;
    }

    const status = orderStatuses.has(firstRow.status) ? firstRow.status : 'new';
    const channelStatus = firstRow.channel_status && orderStatuses.has(firstRow.channel_status) ? firstRow.channel_status : status;
    const itemMap = new Map<string, { product: Row; quantity: number; price: number; rows: CsvOrderRow[] }>();
    let validationError = '';
    for (const item of group.items) {
      const sku = String(item.sku || '').trim();
      const product = await first<Row>(env.DB, `SELECT p.*,i.on_hand,i.reserved FROM products p JOIN inventory i ON i.product_id=p.id WHERE p.sku=?`, sku);
      const quantity = Number(item.quantity);
      const price = Number(item.unit_price_cents);
      if (!product) { validationError = `SKU ${sku || '(vazio)'} não existe no catálogo central.`; break; }
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) { validationError = `Quantidade inválida para ${sku}.`; break; }
      if (!Number.isInteger(price) || price < 0) { validationError = `Preço inválido para ${sku}.`; break; }
      const part = itemMap.get(sku) || { product, quantity: 0, price, rows: [] };
      part.quantity += quantity; part.rows.push(item); itemMap.set(sku, part);
    }
    if (validationError) {
      for (const rowNumber of group.originalRows) await logRunRow(env, runId, rowNumber, group.externalId, 'failed', validationError, firstRow);
      continue;
    }
    const orderId = id();
    const total = [...itemMap.values()].reduce((sum, item) => sum + item.quantity * item.price, 0);
    const placedAt = firstRow.occurred_at && !Number.isNaN(Date.parse(firstRow.occurred_at)) ? new Date(firstRow.occurred_at).toISOString() : now();
    const statements: D1PreparedStatement[] = [];
    const mustReserve = activeReservationStatuses.includes(status);
    const mustConsume = status === 'shipped' || status === 'delivered';
    for (const item of itemMap.values()) {
      if (mustReserve || mustConsume) {
        statements.push(env.DB.prepare(`INSERT INTO reservation_guards (order_key,product_id,requested,available)
          SELECT ?,p.id,?,i.on_hand-i.reserved FROM products p JOIN inventory i ON i.product_id=p.id WHERE p.id=?`)
          .bind(orderId, item.quantity, item.product.id));
      }
    }
    statements.push(env.DB.prepare(`INSERT INTO orders (id,channel_id,external_order_id,customer_name,status,channel_status,total_cents,currency,placed_at,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`).bind(orderId, channel.id, group.externalId, firstRow.customer_name || 'Cliente demonstrativo', status, channelStatus, total, 'BRL', placedAt, now(), now()));
    for (const [sku, item] of itemMap) {
      statements.push(env.DB.prepare(`INSERT INTO order_items (id,order_id,product_id,sku,product_name,quantity,unit_price_cents) VALUES (?,?,?,?,?,?,?)`)
        .bind(id(), orderId, item.product.id, sku, item.product.name, item.quantity, item.price));
      if (mustReserve) {
        statements.push(env.DB.prepare(`UPDATE inventory SET reserved=reserved+?,updated_at=? WHERE product_id=?`)
          .bind(item.quantity, now(), item.product.id));
        statements.push(env.DB.prepare(`INSERT INTO inventory_movements (id,product_id,movement_type,quantity,reference_type,reference_id,note,created_at) VALUES (?,?,?,?,?,?,?,?)`)
          .bind(id(), item.product.id, 'reserved', item.quantity, 'order', orderId, `Reserva para pedido ${group.externalId}`, now()));
      } else if (mustConsume) {
        statements.push(env.DB.prepare(`UPDATE inventory SET on_hand=on_hand-?,updated_at=? WHERE product_id=?`)
          .bind(item.quantity, now(), item.product.id));
        statements.push(env.DB.prepare(`INSERT INTO inventory_movements (id,product_id,movement_type,quantity,reference_type,reference_id,note,created_at) VALUES (?,?,?,?,?,?,?,?)`)
          .bind(id(), item.product.id, 'sold', -item.quantity, 'order', orderId, `Baixa do pedido ${group.externalId} importado já enviado`, now()));
      }
    }
    statements.push(env.DB.prepare(`INSERT INTO channel_events (id,channel_id,event_key,event_type,order_id,payload_json,processing_status,message,occurred_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`)
      .bind(id(), channel.id, eventKey, status === 'cancelled' ? 'cancellation' : 'sale', orderId, JSON.stringify(group.items), 'processed', 'Evento importado pelo conector demonstrativo.', placedAt, now()));
    statements.push(env.DB.prepare('DELETE FROM reservation_guards WHERE order_key=?').bind(orderId));
    try {
      await env.DB.batch(statements);
      changedProducts.push(...[...itemMap.values()].map(item => String(item.product.id)));
      for (const rowNumber of group.originalRows) await logRunRow(env, runId, rowNumber, group.externalId, 'succeeded', `Pedido ${group.externalId} importado com ${itemMap.size} SKU(s).`, firstRow);
    } catch (error) {
      const message = String(error).includes('CHECK constraint failed') ? 'Estoque insuficiente para reservar ou confirmar esse pedido.' : 'A gravação transacional falhou; nenhum pedido foi criado.';
      for (const rowNumber of group.originalRows) await logRunRow(env, runId, rowNumber, group.externalId, 'failed', message, firstRow);
    }
  }
  await finishRun(env, runId);
  if (changedProducts.length) await syncInventory(env, changedProducts);
  return { runId, state: await loadState(env) };
}

async function importCatalog(env: Env, rows: CsvCatalogRow[], sourceName: string) {
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > 500) throw new Error('Importe entre 1 e 500 linhas por arquivo.');
  const runId = await createRun(env, 'import_catalog', null, sourceName, rows.length);
  const changedProducts: string[] = [];
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    const sku = String(row.sku || '').trim();
    const name = String(row.name || '').trim();
    const category = String(row.category || '').trim();
    const price = Number(row.price_cents);
    const stock = row.stock === undefined || row.stock === '' ? null : Number(row.stock);
    if (!sku || !name || !category || !Number.isInteger(price) || price < 0 || (stock !== null && (!Number.isInteger(stock) || stock < 0))) {
      await logRunRow(env, runId, index + 1, sku || null, 'failed', 'SKU, nome, categoria, preço ou saldo inválido.', row);
      continue;
    }
    let product = await first<Row>(env.DB, 'SELECT * FROM products WHERE sku=?', sku);
    const imageUrl = String(row.image_url || product?.image_url || '/products/luminaria-arco.webp');
    if (!imageUrl.startsWith('/products/') || imageUrl.includes('..')) {
      await logRunRow(env, runId, index + 1, sku, 'failed', 'A imagem precisa apontar para um arquivo local em /products/.', row);
      continue;
    }
    const wasExisting = Boolean(product);
    const productId = String(product?.id || id());
    let existingInventory: Row | null = null;
    if (product && stock !== null) {
      existingInventory = await first<Row>(env.DB, 'SELECT on_hand,reserved FROM inventory WHERE product_id=?', productId);
      if (!existingInventory || stock < Number(existingInventory.reserved)) {
        await logRunRow(env, runId, index + 1, sku, 'failed', 'O novo saldo ficaria abaixo das unidades já reservadas; produto e estoque foram preservados.', row);
        continue;
      }
    }
    if (product) {
      await env.DB.prepare(`UPDATE products SET name=?,category=?,description=?,image_url=?,price_cents=?,updated_at=? WHERE id=?`)
        .bind(name, category, row.description || product.description, imageUrl, price, now(), productId).run();
    } else {
      await env.DB.prepare(`INSERT INTO products (id,sku,name,category,description,image_url,price_cents,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)`)
        .bind(productId, sku, name, category, row.description || 'Produto importado pelo arquivo de demonstração.', imageUrl, price, 'active', now(), now()).run();
      await env.DB.prepare('INSERT INTO inventory (product_id,on_hand,reserved,updated_at) VALUES (?,?,0,?)').bind(productId, stock ?? 0, now()).run();
      const channels = await all<Row>(env.DB, 'SELECT id,slug FROM channels');
      await env.DB.batch(channels.map(channel => env.DB.prepare(`INSERT OR IGNORE INTO listings
        (id,product_id,channel_id,external_listing_id,channel_title,price_cents,published_quantity,status,last_synced_at)
        VALUES (?,?,?,?,?,?,?,'active',?)`).bind(id(), productId, channel.id, `${String(channel.slug).toUpperCase()}-${sku.replaceAll('-', '')}`, name, price, stock ?? 0, now())));
    }
    if (wasExisting && stock !== null) {
      const delta = stock - Number(existingInventory!.on_hand);
      await env.DB.prepare('UPDATE inventory SET on_hand=?,updated_at=? WHERE product_id=?').bind(stock, now(), productId).run();
      if (delta !== 0) await env.DB.prepare(`INSERT INTO inventory_movements (id,product_id,movement_type,quantity,reference_type,reference_id,note,created_at) VALUES (?,?,?,?,?,?,?,?)`)
        .bind(id(), productId, 'adjustment', delta, 'catalog_import', runId, `Ajuste de saldo no arquivo ${sourceName}`, now()).run();
    }
    changedProducts.push(productId);
    await logRunRow(env, runId, index + 1, sku, 'succeeded', wasExisting ? 'Produto central atualizado.' : 'Produto criado e anúncios simulados preparados nos canais.', row);
  }
  await finishRun(env, runId);
  if (changedProducts.length) {
    await syncInventory(env, changedProducts);
    for (const productId of [...new Set(changedProducts)]) await createPriceJobs(env, productId);
  }
  return { runId, state: await loadState(env) };
}

async function changeOrderStatus(env: Env, orderId: string, nextStatus: OrderStatus) {
  if (!orderStatuses.has(nextStatus)) throw new Error('Status de pedido inválido.');
  const order = await first<Row>(env.DB, 'SELECT * FROM orders WHERE id=?', orderId);
  if (!order) return json({ error: 'Pedido não encontrado.' }, 404);
  const current = String(order.status) as OrderStatus;
  if (current === nextStatus) return json({ ok: true, duplicate: true, state: await loadState(env) });
  const allowed: Record<OrderStatus, OrderStatus[]> = {
    new: ['paid', 'processing', 'cancelled'], paid: ['processing', 'cancelled'],
    processing: ['shipped', 'cancelled'], shipped: ['delivered'], delivered: [], cancelled: [],
  };
  if (!allowed[current].includes(nextStatus)) return json({ error: `Transição ${current} → ${nextStatus} não permitida.` }, 409);
  const items = await all<Row>(env.DB, 'SELECT * FROM order_items WHERE order_id=?', orderId);
  const transitionKey = `${orderId}:${current}->${nextStatus}`;
  const statements: D1PreparedStatement[] = [
    env.DB.prepare('INSERT INTO order_transitions (order_id,transition,event_key,created_at) VALUES (?,?,?,?)').bind(orderId, `${current}->${nextStatus}`, transitionKey, now()),
    env.DB.prepare('UPDATE orders SET status=?,updated_at=? WHERE id=? AND status=?').bind(nextStatus, now(), orderId, current),
    env.DB.prepare(`INSERT INTO channel_events (id,channel_id,event_key,event_type,order_id,payload_json,processing_status,message,occurred_at,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?)`).bind(id(), order.channel_id, transitionKey, nextStatus === 'cancelled' ? 'cancellation' : 'status_update', orderId, JSON.stringify({ from: current, to: nextStatus }), 'processed', `Status alterado de ${current} para ${nextStatus} pelo painel.`, now(), now()),
  ];
  for (const item of items) {
    if (nextStatus === 'cancelled') {
      if (activeReservationStatuses.includes(current)) {
        statements.push(env.DB.prepare('UPDATE inventory SET reserved=MAX(0,reserved-?),updated_at=? WHERE product_id=?').bind(item.quantity, now(), item.product_id));
        statements.push(env.DB.prepare(`INSERT INTO inventory_movements (id,product_id,movement_type,quantity,reference_type,reference_id,note,created_at) VALUES (?,?,?,?,?,?,?,?)`)
          .bind(id(), item.product_id, 'released', Number(item.quantity), 'order', orderId, `Reserva liberada após cancelamento do pedido ${order.external_order_id}`, now()));
      }
    }
    if (nextStatus === 'shipped' && current === 'processing') {
      statements.push(env.DB.prepare('UPDATE inventory SET on_hand=on_hand-?,reserved=reserved-?,updated_at=? WHERE product_id=? AND on_hand>=? AND reserved>=?')
        .bind(item.quantity, item.quantity, now(), item.product_id, item.quantity, item.quantity));
      statements.push(env.DB.prepare(`INSERT INTO inventory_movements (id,product_id,movement_type,quantity,reference_type,reference_id,note,created_at) VALUES (?,?,?,?,?,?,?,?)`)
        .bind(id(), item.product_id, 'sold', -Number(item.quantity), 'order', orderId, `Baixa física no despacho do pedido ${order.external_order_id}`, now()));
    }
  }
  try { await env.DB.batch(statements); }
  catch { return json({ error: 'A transição já foi processada ou não pôde ser concluída; confira o histórico do pedido.' }, 409); }
  if (nextStatus === 'cancelled' || nextStatus === 'shipped') await syncInventory(env, items.map(item => String(item.product_id)));
  await enqueueOrderStatusSync(env, orderId);
  return json({ ok: true, state: await loadState(env) });
}

async function adjustInventory(env: Env, productId: string, body: { delta?: number; reason?: string }) {
  const delta = Number(body.delta);
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 500) return json({ error: 'Informe um ajuste inteiro entre -500 e 500.' }, 400);
  const before = await first<Row>(env.DB, 'SELECT on_hand,reserved FROM inventory WHERE product_id=?', productId);
  if (!before) return json({ error: 'Produto não encontrado.' }, 404);
  const result = await env.DB.prepare(`UPDATE inventory SET on_hand=on_hand+?,updated_at=? WHERE product_id=? AND on_hand+?>=reserved AND on_hand+?>=0`)
    .bind(delta, now(), productId, delta, delta).run();
  if (!result.meta?.changes) return json({ error: 'O ajuste deixaria o saldo abaixo das unidades reservadas.' }, 409);
  await env.DB.prepare(`INSERT INTO inventory_movements (id,product_id,movement_type,quantity,reference_type,reference_id,note,created_at) VALUES (?,?,?,?,?,?,?,?)`)
    .bind(id(), productId, 'adjustment', delta, 'manual', id(), String(body.reason || 'Ajuste manual demonstrativo'), now()).run();
  await syncInventory(env, [productId]);
  return json({ ok: true, state: await loadState(env) });
}

async function retryJob(env: Env, jobId: string) {
  const job = await first<Row>(env.DB, 'SELECT * FROM sync_jobs WHERE id=?', jobId);
  if (!job) return json({ error: 'Sincronização não encontrada.' }, 404);
  if (job.status === 'succeeded') return json({ ok: true, duplicate: true, state: await loadState(env) });
  await processJob(env, jobId);
  return json({ ok: true, state: await loadState(env) });
}

async function syncChannel(env: Env, channelSlug: string) {
  const channel = await first<Row>(env.DB, 'SELECT * FROM channels WHERE slug=?', channelSlug);
  if (!channel) return json({ error: 'Canal não encontrado.' }, 404);
  const runId = await createRun(env, 'outbound_sync', String(channel.id), `Conferência · ${channel.name}`);
  const listings = await all<Row>(env.DB, `SELECT l.*,p.price_cents AS central_price,i.on_hand,i.reserved
    FROM listings l JOIN products p ON p.id=l.product_id JOIN inventory i ON i.product_id=p.id WHERE l.channel_id=?`, channel.id);
  const jobs: Array<{ id: string; type: string; entityId: string; entityType: string; listingId?: string }> = [];
  for (const listing of listings) {
    if (Number(listing.price_cents) !== Number(listing.central_price)) jobs.push({ id: id(), type: 'price', entityId: String(listing.product_id), entityType: 'product', listingId: String(listing.id) });
    if (Number(listing.published_quantity) !== Number(listing.on_hand) - Number(listing.reserved)) jobs.push({ id: id(), type: 'inventory', entityId: String(listing.product_id), entityType: 'product', listingId: String(listing.id) });
  }
  const orderMismatches = await all<Row>(env.DB, 'SELECT id FROM orders WHERE channel_id=? AND status<>channel_status', channel.id);
  for (const order of orderMismatches) jobs.push({ id: id(), type: 'order_status', entityId: String(order.id), entityType: 'order' });
  if (!jobs.length) {
    await env.DB.prepare(`UPDATE sync_runs SET status='succeeded',row_count=?,success_count=?,finished_at=? WHERE id=?`)
      .bind(listings.length, listings.length, now(), runId).run();
    await env.DB.prepare('UPDATE channels SET last_sync_at=? WHERE id=?').bind(now(), channel.id).run();
    return json({ ok: true, state: await loadState(env) });
  }
  await env.DB.batch(jobs.map(job => env.DB.prepare(`INSERT INTO sync_jobs (id,channel_id,run_id,job_type,entity_type,entity_id,status,attempt_count,idempotency_key,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`).bind(job.id, channel.id, runId, job.type, job.entityType, job.entityId, 'pending', 0, `channel:${runId}:${job.listingId || job.entityId}:${job.type}`, now(), now())));
  let succeeded = 0; let failed = 0;
  for (const job of jobs) {
    const result = await processJob(env, job.id);
    if (result.status === 'succeeded') succeeded++; else failed++;
  }
  await env.DB.prepare(`UPDATE sync_runs SET status=?,row_count=?,success_count=?,failure_count=?,finished_at=? WHERE id=?`)
    .bind(failed ? 'partial' : 'succeeded', jobs.length, succeeded, failed, now(), runId).run();
  return json({ ok: true, state: await loadState(env) });
}

async function applyAlert(env: Env, alertId: string, action: 'reconcile' | 'dismiss') {
  const alert = await first<Row>(env.DB, 'SELECT * FROM alerts WHERE id=?', alertId);
  if (!alert) return json({ error: 'Alerta não encontrado.' }, 404);
  if (alert.status !== 'open') return json({ ok: true, duplicate: true, state: await loadState(env) });
  if (action === 'dismiss') {
    await env.DB.prepare(`UPDATE alerts SET status='dismissed',resolution_note='Dispensado no painel.',resolved_at=? WHERE id=?`).bind(now(), alertId).run();
  } else if (alert.alert_type === 'sync_failure' && alert.job_id) {
    await processJob(env, String(alert.job_id));
  } else if (alert.alert_type === 'order_status' && alert.order_id) {
    await enqueueOrderStatusSync(env, String(alert.order_id));
  } else if (alert.product_id && alert.channel_id) {
    const product = await first<Row>(env.DB, 'SELECT price_cents FROM products WHERE id=?', alert.product_id);
    const inventory = await first<Row>(env.DB, 'SELECT on_hand,reserved FROM inventory WHERE product_id=?', alert.product_id);
    const listing = await first<Row>(env.DB, 'SELECT * FROM listings WHERE product_id=? AND channel_id=?', alert.product_id, alert.channel_id);
    if (product && inventory && listing) {
      await env.DB.prepare(`UPDATE listings SET price_cents=?,published_quantity=?,status='active',last_synced_at=? WHERE id=?`)
        .bind(product.price_cents, Number(inventory.on_hand) - Number(inventory.reserved), now(), listing.id).run();
      await env.DB.prepare(`UPDATE alerts SET status='resolved',resolution_note='Anúncio alinhado ao catálogo e saldo centrais.',resolved_at=? WHERE id=?`).bind(now(), alertId).run();
      await env.DB.prepare(`INSERT INTO channel_events (id,channel_id,event_key,event_type,payload_json,processing_status,message,occurred_at,created_at) VALUES (?,?,?,?,?,?,?,?,?)`)
        .bind(id(), alert.channel_id, `RECONCILE-${alertId}`, alert.alert_type === 'price' ? 'catalog_update' : 'inventory_update', JSON.stringify({ product_id: alert.product_id }), 'processed', 'Divergência reconciliada no painel demonstrativo.', now(), now()).run();
    }
  }
  return json({ ok: true, state: await loadState(env) });
}

async function simulateSale(env: Env, body: { channel?: string; product_id?: string; quantity?: number }) {
  const product = await first<Row>(env.DB, 'SELECT sku,price_cents FROM products WHERE id=?', body.product_id || '');
  const channel = await first<Row>(env.DB, 'SELECT slug FROM channels WHERE slug=?', body.channel || 'site');
  if (!product || !channel) return json({ error: 'Escolha um produto e canal válidos.' }, 400);
  const code = `${String(channel.slug).toUpperCase()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  return json(await importOrders(env, [{ channel: String(channel.slug), external_order_id: code, event_id: `EV-${code}`, sku: String(product.sku), quantity: Number(body.quantity || 1), unit_price_cents: Number(product.price_cents), status: 'paid', customer_name: 'Cliente de teste', occurred_at: now() }], 'Venda simulada pelo painel'));
}

export async function routeApi(request: Request, env: Env) {
  await ensureSeeded(env);
  const url = new URL(request.url);
  const path = url.pathname;
  if (request.method === 'GET' && path === '/api/state') return json(await loadState(env));
  if (request.method === 'POST' && path === '/api/demo/reset') {
    await seedDemo(env);
    return json({ ok: true, state: await loadState(env) });
  }
  if (request.method === 'POST' && path === '/api/reconcile') return json({ ok: true, result: await reconcile(env), state: await loadState(env) });
  const channelSyncRoute = path.match(/^\/api\/channels\/([^/]+)\/sync$/);
  if (request.method === 'POST' && channelSyncRoute) return syncChannel(env, decodeURIComponent(channelSyncRoute[1]));
  if (request.method === 'POST' && path === '/api/simulate-sale') return simulateSale(env, await readBody(request));
  if (request.method === 'POST' && path === '/api/import/orders') {
    const body = await readBody<{ rows: CsvOrderRow[]; filename?: string }>(request);
    return json(await importOrders(env, body.rows, body.filename || 'pedidos.csv'));
  }
  if (request.method === 'POST' && path === '/api/import/catalog') {
    const body = await readBody<{ rows: CsvCatalogRow[]; filename?: string }>(request);
    return json(await importCatalog(env, body.rows, body.filename || 'catalogo.csv'));
  }
  const orderRoute = path.match(/^\/api\/orders\/([^/]+)\/status$/);
  if (request.method === 'PATCH' && orderRoute) {
    const body = await readBody<{ status: OrderStatus }>(request);
    return changeOrderStatus(env, decodeURIComponent(orderRoute[1]), body.status);
  }
  const stockRoute = path.match(/^\/api\/inventory\/([^/]+)\/adjust$/);
  if (request.method === 'POST' && stockRoute) return adjustInventory(env, decodeURIComponent(stockRoute[1]), await readBody(request));
  const retryRoute = path.match(/^\/api\/sync-jobs\/([^/]+)\/retry$/);
  if (request.method === 'POST' && retryRoute) return retryJob(env, decodeURIComponent(retryRoute[1]));
  const alertRoute = path.match(/^\/api\/alerts\/([^/]+)\/(resolve|dismiss)$/);
  if (request.method === 'POST' && alertRoute) return applyAlert(env, decodeURIComponent(alertRoute[1]), alertRoute[2] === 'dismiss' ? 'dismiss' : 'reconcile');
  const listingRoute = path.match(/^\/api\/listings\/([^/]+)\/price$/);
  if (request.method === 'PATCH' && listingRoute) {
    const body = await readBody<{ price_cents: number }>(request);
    const cents = Number(body.price_cents);
    if (!Number.isInteger(cents) || cents < 0 || cents > 10_000_000) return json({ error: 'Informe um preço válido em centavos.' }, 400);
    await env.DB.prepare('UPDATE listings SET price_cents=?,status=\'out_of_sync\' WHERE id=?').bind(cents, decodeURIComponent(listingRoute[1])).run();
    await reconcile(env);
    return json({ ok: true, state: await loadState(env) });
  }
  return json({ error: 'Rota não encontrada.' }, 404);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      const url = new URL(request.url);
      if (url.pathname.startsWith('/api/')) return await routeApi(request, env);
      return await env.ASSETS.fetch(request);
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : 'Falha inesperada no serviço.' }, 500);
    }
  },
};
