import type { D1PreparedStatement, Env } from './types';

const channels = [
  { id: 'ch-site', slug: 'site', name: 'Loja própria', kind: 'storefront', color: '#E34C36', external_label: 'Vitrine Jirau' },
  { id: 'ch-marketplace', slug: 'marketplace', name: 'Marketplace', kind: 'marketplace', color: '#5F4CBB', external_label: 'MKT- BR' },
  { id: 'ch-whatsapp', slug: 'whatsapp', name: 'WhatsApp Comercial', kind: 'messaging', color: '#5A8A52', external_label: 'WA Business' },
  { id: 'ch-social', slug: 'social', name: 'Social commerce', kind: 'social', color: '#D98931', external_label: 'Social Shop' },
];

const products = [
  { id: 'pr-lamp', sku: 'JIR-HOME-001', name: 'Luminária Arco', category: 'Lar e design', price: 48990, description: 'Luminária escultórica em cerâmica, feita para criar luz quente e presença no ambiente.', image: '/products/luminaria-arco.webp', stock: 18 },
  { id: 'pr-shoe', sku: 'JIR-SPORT-002', name: 'Tênis Órbita', category: 'Calçados', price: 37990, description: 'Tênis de corrida com entressola responsiva e cabedal respirável.', image: '/products/tenis-orbita.webp', stock: 25 },
  { id: 'pr-bag', sku: 'JIR-FASH-003', name: 'Bolsa Vaga', category: 'Moda', price: 32900, description: 'Bolsa estruturada com trama ampla e alça contrastante.', image: '/products/bolsa-vaga.webp', stock: 12 },
  { id: 'pr-headphones', sku: 'JIR-TECH-004', name: 'Fone Éter', category: 'Eletrônicos', price: 25990, description: 'Fone sem fio com conchas acolchoadas e som imersivo.', image: '/products/fone-eco.webp', stock: 21 },
  { id: 'pr-notebook', sku: 'JIR-PAPER-005', name: 'Caderno Solar', category: 'Papelaria', price: 8490, description: 'Caderno de capa rígida com papel de gramatura alta e miolo pontilhado.', image: '/products/caderno-solar.webp', stock: 33 },
  { id: 'pr-serum', sku: 'JIR-CARE-006', name: 'Sérum Orvalho', category: 'Beleza', price: 11990, description: 'Sérum hidratante de textura leve em frasco de vidro âmbar.', image: '/products/serum-orvalho.webp', stock: 24 },
  { id: 'pr-perfume', sku: 'JIR-CARE-007', name: 'Perfume Rubro', category: 'Perfumaria', price: 18990, description: 'Fragrância cítrica amadeirada em frasco de vidro vermelho.', image: '/products/perfume-rubro.webp', stock: 16 },
  { id: 'pr-bottle', sku: 'JIR-LIFE-008', name: 'Garrafa Lume', category: 'Acessórios', price: 9990, description: 'Garrafa térmica de aço com alça de silicone e tampa rosqueável.', image: '/products/garrafa-lume.webp', stock: 29 },
  { id: 'pr-bag-lavanda', sku: 'JIR-FASH-009', name: 'Bolsa Lavanda', category: 'Moda', price: 34900, description: 'Bolsa de trama ampla em lavanda com alça em contraste laranja.', image: '/products/bolsa-lavanda.webp', stock: 14 },
  { id: 'pr-perfume-iris', sku: 'JIR-CARE-010', name: 'Perfume Íris Rubi', category: 'Perfumaria', price: 21990, description: 'Fragrância floral em frasco rubi com acabamento luminoso.', image: '/products/perfume-iris.webp', stock: 18 },
  { id: 'pr-notebook-red', sku: 'JIR-PAPER-011', name: 'Caderno Contraste', category: 'Papelaria', price: 9790, description: 'Caderno de capa vermelha acompanhado por lápis e detalhes em azul.', image: '/products/caderno-contraste.webp', stock: 42 },
  { id: 'pr-bottle-trail', sku: 'JIR-LIFE-012', name: 'Garrafa Trilha', category: 'Acessórios', price: 12990, description: 'Garrafa de aço com alça verde-limão para acompanhar o dia inteiro.', image: '/products/garrafa-trilha.webp', stock: 31 },
  { id: 'pr-serum-botanic', sku: 'JIR-CARE-013', name: 'Sérum Botânico', category: 'Beleza', price: 13990, description: 'Sérum esmeralda de textura leve com identidade cítrica.', image: '/products/serum-botanico.webp', stock: 27 },
  { id: 'pr-shoe-cobalt', sku: 'JIR-SPORT-014', name: 'Tênis Cobalto', category: 'Calçados', price: 41990, description: 'Tênis de corrida em azul cobalto com desenho esportivo contemporâneo.', image: '/products/tenis-cobalto.webp', stock: 22 },
  { id: 'pr-headphones-nova', sku: 'JIR-TECH-015', name: 'Fones Nova', category: 'Eletrônicos', price: 28990, description: 'Fones sem fio em prata e bordô com conchas acolchoadas.', image: '/products/fones-nova.webp', stock: 19 },
  { id: 'pr-lamp-coral', sku: 'JIR-HOME-016', name: 'Luminária Coral', category: 'Lar e design', price: 53990, description: 'Luminária escultórica com luz coral para compor ambientes autorais.', image: '/products/luminaria-coral.webp', stock: 12 },
  { id: 'pr-backpack', sku: 'JIR-FASH-017', name: 'Mochila Cais', category: 'Moda', price: 28990, description: 'Mochila urbana em lona vinho, com compartimento acolchoado e ferragens grafite.', image: '/products/mochila-cais.webp', stock: 17 },
  { id: 'pr-speaker', sku: 'JIR-TECH-018', name: 'Caixa de Som Duna', category: 'Eletrônicos', price: 31990, description: 'Caixa portátil compacta com alça integrada e acabamento texturizado.', image: '/products/caixa-som-duna.webp', stock: 23 },
  { id: 'pr-vase', sku: 'JIR-HOME-019', name: 'Vaso Horizonte', category: 'Lar e design', price: 16990, description: 'Vaso cerâmico escultural para composições com flores ou folhagens.', image: '/products/vaso-horizonte.webp', stock: 11 },
  { id: 'pr-sunscreen', sku: 'JIR-CARE-020', name: 'Protetor Brisa', category: 'Beleza', price: 7990, description: 'Protetor solar facial de textura leve para acompanhar a rotina ao ar livre.', image: '/products/protetor-brisa.webp', stock: 35 },
  { id: 'pr-sunglasses', sku: 'JIR-ACC-021', name: 'Óculos Vértice', category: 'Acessórios', price: 19990, description: 'Óculos de linhas geométricas com lentes âmbar e armação preta.', image: '/products/oculos-vertice.webp', stock: 14 },
  { id: 'pr-coffee', sku: 'JIR-HOME-022', name: 'Cafeteira Nômade', category: 'Lar e design', price: 24990, description: 'Cafeteira portátil de pressão para preparar café em casa ou em viagem.', image: '/products/cafeteira-nomade.webp', stock: 9 },
  { id: 'pr-sneaker-mare', sku: 'JIR-SPORT-023', name: 'Tênis Maré', category: 'Calçados', price: 35990, description: 'Tênis leve em tons de verde-mar e areia, com sola macia para caminhadas.', image: '/products/tenis-mare.webp', stock: 20 },
  { id: 'pr-pens', sku: 'JIR-PAPER-024', name: 'Kit Canetas Prisma', category: 'Papelaria', price: 4290, description: 'Conjunto com três canetas gel de ponta fina em cores vibrantes.', image: '/products/kit-canetas-prisma.webp', stock: 48 },
];
const addedCatalogProducts = products.slice(8, 16);
const newestCatalogProducts = products.slice(16);

const orderBlueprints = [
  ['site', 'WEB-26031', 'paid', 1, 0], ['marketplace', 'MP-99280', 'processing', 3, 1],
  ['whatsapp', 'WA-20819', 'new', 2, 2], ['social', 'SOC-77102', 'shipped', 4, 3],
  ['site', 'WEB-26028', 'delivered', 5, 4], ['marketplace', 'MP-99277', 'cancelled', 6, 5],
  ['whatsapp', 'WA-20814', 'paid', 7, 6], ['site', 'WEB-26025', 'processing', 8, 7],
  ['social', 'SOC-77096', 'delivered', 9, 0], ['marketplace', 'MP-99270', 'shipped', 10, 1],
  ['site', 'WEB-26019', 'new', 11, 2], ['whatsapp', 'WA-20802', 'delivered', 12, 3],
  ['social', 'SOC-77088', 'paid', 13, 4], ['marketplace', 'MP-99263', 'cancelled', 14, 5],
  ['site', 'WEB-26012', 'delivered', 15, 6], ['whatsapp', 'WA-20790', 'shipped', 16, 7],
];

const names = ['Ana Ribeiro', 'Caio Martins', 'Marta Alves', 'João Lima', 'Lívia Nascimento', 'Davi Rocha', 'Bia Andrade', 'Rafael Melo', 'Nina Costa', 'Tomás Vieira', 'Lara Freire', 'Igor Paiva', 'Cecília Ramos', 'Enzo Farias', 'Malu Gomes', 'Yuri Barros'];
const activeStatuses = new Set(['new', 'paid', 'processing']);
const id = () => crypto.randomUUID();
const isoDaysAgo = (days: number, hour = 12) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  date.setUTCHours(hour, 12, 0, 0);
  return date.toISOString();
};

export async function seedDemo(env: Env) {
  const db = env.DB;
  const clear = [
    'DELETE FROM sync_attempts', 'DELETE FROM alerts', 'DELETE FROM sync_jobs', 'DELETE FROM sync_run_rows',
    'DELETE FROM sync_runs', 'DELETE FROM channel_events', 'DELETE FROM inventory_movements', 'DELETE FROM order_items', 'DELETE FROM order_transitions',
    'DELETE FROM reservation_guards', 'DELETE FROM orders', 'DELETE FROM listings', 'DELETE FROM inventory', 'DELETE FROM products', 'DELETE FROM channels',
    'DELETE FROM demo_meta',
  ].map(sql => db.prepare(sql));
  await db.batch(clear);

  const productByIndex = products;
  const orders = orderBlueprints.map(([channelSlug, externalId, status, daysAgo, productIndex], i) => {
    const product = productByIndex[Number(productIndex)];
    const quantity = i % 4 === 0 ? 2 : 1;
    const price = product.price + (i === 1 ? 500 : 0);
    return { id: `ord-${String(i + 1).padStart(3, '0')}`, channelSlug: String(channelSlug), externalId: String(externalId), status: String(status), placedAt: isoDaysAgo(Number(daysAgo), 9 + (i % 9)), product, quantity, price, customer: names[i] };
  });
  const reservedByProduct = new Map<string, number>();
  const soldByProduct = new Map<string, number>();
  for (const order of orders) {
    if (activeStatuses.has(order.status)) reservedByProduct.set(order.product.id, (reservedByProduct.get(order.product.id) || 0) + order.quantity);
    if (order.status === 'shipped' || order.status === 'delivered') soldByProduct.set(order.product.id, (soldByProduct.get(order.product.id) || 0) + order.quantity);
  }

  const inserts: D1PreparedStatement[] = [];
  for (const channel of channels) {
    inserts.push(db.prepare('INSERT INTO channels (id,slug,name,kind,status,color,external_label,last_sync_at) VALUES (?,?,?,?,?,?,?,?)')
      .bind(channel.id, channel.slug, channel.name, channel.kind, channel.slug === 'marketplace' ? 'attention' : 'connected', channel.color, channel.external_label, isoDaysAgo(0, 10)));
  }
  for (const product of products) {
    inserts.push(db.prepare('INSERT INTO products (id,sku,name,category,description,image_url,price_cents,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .bind(product.id, product.sku, product.name, product.category, product.description, product.image, product.price, 'active', isoDaysAgo(30), isoDaysAgo(0)));
    inserts.push(db.prepare('INSERT INTO inventory (product_id,on_hand,reserved,updated_at) VALUES (?,?,?,?)')
      .bind(product.id, product.stock, reservedByProduct.get(product.id) || 0, isoDaysAgo(0)));
    inserts.push(db.prepare('INSERT INTO inventory_movements (id,product_id,movement_type,quantity,reference_type,reference_id,note,created_at) VALUES (?,?,?,?,?,?,?,?)')
      .bind(id(), product.id, 'received', product.stock + (soldByProduct.get(product.id) || 0), 'demo_seed', 'seed-v1', 'Entrada inicial fictícia antes das baixas demonstrativas', isoDaysAgo(30)));
  }
  for (const product of products) {
    for (const channel of channels) {
      const divergencePrice = (product.id === 'pr-bag' && channel.slug === 'marketplace') || (product.id === 'pr-serum' && channel.slug === 'social');
      const divergenceStock = product.id === 'pr-shoe' && channel.slug === 'whatsapp';
      const listingPrice = product.price + (divergencePrice ? (channel.slug === 'marketplace' ? 700 : -400) : 0);
      const available = product.stock - (reservedByProduct.get(product.id) || 0);
      const published = available + (divergenceStock ? -3 : 0);
      inserts.push(db.prepare('INSERT INTO listings (id,product_id,channel_id,external_listing_id,channel_title,price_cents,published_quantity,status,last_synced_at) VALUES (?,?,?,?,?,?,?,?,?)')
        .bind(`lst-${product.id.slice(3)}-${channel.slug}`, product.id, channel.id, `${channel.slug.toUpperCase()}-${product.sku.replaceAll('-', '')}`, product.name, listingPrice, Math.max(0, published), 'active', isoDaysAgo(divergencePrice || divergenceStock ? 1 : 0)));
    }
  }
  for (const order of orders) {
    const channel = channels.find(item => item.slug === order.channelSlug)!;
    const total = order.quantity * order.price;
    const channelStatus = order.id === 'ord-002' ? 'paid' : order.status;
    inserts.push(db.prepare('INSERT INTO orders (id,channel_id,external_order_id,customer_name,status,channel_status,total_cents,currency,placed_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .bind(order.id, channel.id, order.externalId, order.customer, order.status, channelStatus, total, 'BRL', order.placedAt, order.placedAt, order.placedAt));
    inserts.push(db.prepare('INSERT INTO order_items (id,order_id,product_id,sku,product_name,quantity,unit_price_cents) VALUES (?,?,?,?,?,?,?)')
      .bind(`item-${order.id}-1`, order.id, order.product.id, order.product.sku, order.product.name, order.quantity, order.price));
    inserts.push(db.prepare('INSERT INTO channel_events (id,channel_id,event_key,event_type,order_id,payload_json,processing_status,message,occurred_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .bind(id(), channel.id, `EV-${order.externalId}-SALE`, 'sale', order.id, JSON.stringify({ external_order_id: order.externalId, sku: order.product.sku, quantity: order.quantity }), 'processed', 'Pedido importado pela semente demonstrativa', order.placedAt, order.placedAt));
    if (activeStatuses.has(order.status)) {
      inserts.push(db.prepare('INSERT INTO inventory_movements (id,product_id,movement_type,quantity,reference_type,reference_id,note,created_at) VALUES (?,?,?,?,?,?,?,?)')
        .bind(id(), order.product.id, 'reserved', order.quantity, 'order', order.id, `Reserva para pedido ${order.externalId}`, order.placedAt));
    }
    if (order.status === 'shipped' || order.status === 'delivered') {
      inserts.push(db.prepare('INSERT INTO inventory_movements (id,product_id,movement_type,quantity,reference_type,reference_id,note,created_at) VALUES (?,?,?,?,?,?,?,?)')
        .bind(id(), order.product.id, 'sold', -order.quantity, 'order', order.id, `Baixa de estoque do pedido ${order.externalId}`, order.placedAt));
    }
  }

  const runId = 'run-seed-last-sync';
  inserts.push(db.prepare('INSERT INTO sync_runs (id,run_type,channel_id,source_name,status,row_count,success_count,duplicate_count,failure_count,started_at,finished_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .bind(runId, 'outbound_sync', null, 'Carga inicial da demonstração', 'partial', 32, 29, 2, 1, isoDaysAgo(0, 9), isoDaysAgo(0, 9)));
  const jobId = 'job-seed-failure';
  inserts.push(db.prepare('INSERT INTO sync_jobs (id,channel_id,run_id,job_type,entity_type,entity_id,status,attempt_count,next_attempt_at,last_error,idempotency_key,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(jobId, 'ch-marketplace', runId, 'inventory', 'product', 'pr-shoe', 'failed', 1, null, 'Timeout simulado ao atualizar a disponibilidade do anúncio.', 'seed-marketplace-stock-pr-shoe', isoDaysAgo(0, 9), isoDaysAgo(0, 9)));
  const alertRows: Array<{ id: string; type: string; severity: string; channel: string; product: string | null; order?: string; title: string; detail: string }> = [
    { id: 'al-price-bag', type: 'price', severity: 'warning', channel: 'ch-marketplace', product: 'pr-bag', title: 'Preço diferente no Marketplace', detail: 'O anúncio está R$ 7,00 acima do preço central.' },
    { id: 'al-stock-shoe', type: 'inventory', severity: 'critical', channel: 'ch-whatsapp', product: 'pr-shoe', title: 'Disponibilidade divergente', detail: 'O canal informa 3 unidades a menos que o saldo calculado.' },
    { id: 'al-sync-market', type: 'sync_failure', severity: 'warning', channel: 'ch-marketplace', product: null, title: 'Uma sincronização precisa de nova tentativa', detail: 'A atualização de estoque falhou na última execução simulada.' },
    { id: 'al-order-status', type: 'order_status', severity: 'warning', channel: 'ch-marketplace', product: null, order: 'ord-002', title: 'Status do pedido diverge no canal', detail: 'O painel indica Em separação; o Marketplace ainda informa Pago.' },
  ];
  for (const alert of alertRows) {
    inserts.push(db.prepare('INSERT INTO alerts (id,alert_type,severity,channel_id,product_id,order_id,job_id,title,detail,status,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .bind(alert.id, alert.type, alert.severity, alert.channel, alert.product, alert.order || null, alert.type === 'sync_failure' ? jobId : null, alert.title, alert.detail, 'open', isoDaysAgo(0, 9)));
  }
  inserts.push(db.prepare('INSERT INTO sync_attempts (id,job_id,attempt_number,status,request_json,response_json,error_message,created_at) VALUES (?,?,?,?,?,?,?,?)')
    .bind('attempt-seed-failure', jobId, 1, 'failed', JSON.stringify({ product_id: 'pr-shoe', available: 20 }), null, 'Timeout simulado ao atualizar a disponibilidade do anúncio.', isoDaysAgo(0, 9)));
  inserts.push(db.prepare('INSERT INTO sync_run_rows (id,run_id,row_number,external_key,status,message,payload_json,created_at) VALUES (?,?,?,?,?,?,?,?)')
    .bind('row-seed-duplicate', runId, 31, 'MP-99270', 'duplicate', 'Evento repetido identificado; pedido existente preservado.', JSON.stringify({ event_id: 'EV-MP-99270-SALE' }), isoDaysAgo(0, 9)));
  inserts.push(db.prepare('INSERT INTO sync_run_rows (id,run_id,row_number,external_key,status,message,payload_json,created_at) VALUES (?,?,?,?,?,?,?,?)')
    .bind('row-seed-failed', runId, 32, 'JIR-SPORT-002', 'failed', 'Timeout simulado; nova tentativa disponível.', JSON.stringify({ job_id: jobId }), isoDaysAgo(0, 9)));
  inserts.push(db.prepare('INSERT INTO demo_meta (id,seed_version,reset_at) VALUES (1,3,?)').bind(new Date().toISOString()));

  for (let i = 0; i < inserts.length; i += 60) await db.batch(inserts.slice(i, i + 60));
}

export async function ensureSeeded(env: Env) {
  const meta = await env.DB.prepare('SELECT seed_version FROM demo_meta WHERE id = 1').first<{ seed_version: number }>();
  if (!meta) await seedDemo(env);
  else if (Number(meta.seed_version) < 2) {
    const channelsInDb = await env.DB.prepare('SELECT id FROM channels').all<{ id: string }>();
    const timestamp = new Date().toISOString();
    for (const product of addedCatalogProducts) {
      await env.DB.prepare(`INSERT OR IGNORE INTO products (id,sku,name,category,description,image_url,price_cents,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)`)
        .bind(product.id, product.sku, product.name, product.category, product.description, product.image, product.price, 'active', timestamp, timestamp).run();
      await env.DB.prepare('INSERT OR IGNORE INTO inventory (product_id,on_hand,reserved,updated_at) VALUES (?,?,0,?)')
        .bind(product.id, product.stock, timestamp).run();
      await env.DB.prepare(`INSERT OR IGNORE INTO inventory_movements (id,product_id,movement_type,quantity,reference_type,reference_id,note,created_at) VALUES (?,?,?,?,?,?,?,?)`)
        .bind(`movement-seed-v2-${product.id}`, product.id, 'received', product.stock, 'demo_seed', 'seed-v2', 'Saldo inicial fictício do catálogo ampliado.', timestamp).run();
      for (const channel of channelsInDb.results || []) {
        await env.DB.prepare(`INSERT OR IGNORE INTO listings (id,product_id,channel_id,external_listing_id,channel_title,price_cents,published_quantity,status,last_synced_at) VALUES (?,?,?,?,?,?,?,?,?)`)
          .bind(`lst-${product.id.slice(3)}-${channel.id}`, product.id, channel.id, `${channel.id.toUpperCase()}-${product.sku.replaceAll('-', '')}`, product.name, product.price, product.stock, 'active', timestamp).run();
      }
    }
    await env.DB.prepare('UPDATE demo_meta SET seed_version=2,reset_at=? WHERE id=1').bind(timestamp).run();
  }
  if (meta && Number(meta.seed_version) < 3) {
    const channelsInDb = await env.DB.prepare('SELECT id FROM channels').all<{ id: string }>();
    const timestamp = new Date().toISOString();
    for (const product of newestCatalogProducts) {
      await env.DB.prepare('INSERT OR IGNORE INTO products (id,sku,name,category,description,image_url,price_cents,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
        .bind(product.id, product.sku, product.name, product.category, product.description, product.image, product.price, 'active', timestamp, timestamp).run();
      await env.DB.prepare('INSERT OR IGNORE INTO inventory (product_id,on_hand,reserved,updated_at) VALUES (?,?,0,?)')
        .bind(product.id, product.stock, timestamp).run();
      await env.DB.prepare('INSERT OR IGNORE INTO inventory_movements (id,product_id,movement_type,quantity,reference_type,reference_id,note,created_at) VALUES (?,?,?,?,?,?,?,?)')
        .bind(`movement-seed-v3-${product.id}`, product.id, 'received', product.stock, 'demo_seed', 'seed-v3', 'Saldo inicial fictício da nova seleção de produtos.', timestamp).run();
      for (const channel of channelsInDb.results || []) {
        await env.DB.prepare('INSERT OR IGNORE INTO listings (id,product_id,channel_id,external_listing_id,channel_title,price_cents,published_quantity,status,last_synced_at) VALUES (?,?,?,?,?,?,?,?,?)')
          .bind(`lst-${product.id.slice(3)}-${channel.id}`, product.id, channel.id, `${channel.id.toUpperCase()}-${product.sku.replaceAll('-', '')}`, product.name, product.price, product.stock, 'active', timestamp).run();
      }
    }
    await env.DB.prepare('UPDATE demo_meta SET seed_version=3,reset_at=? WHERE id=1').bind(timestamp).run();
  }
}
