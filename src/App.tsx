import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, ArrowRight, ArrowUpRight, Bell, Boxes, Check,
  CheckCircle2, ChevronDown, ChevronRight, CircleAlert, Clock3, Cloud,
  FileUp, Filter, Grid2X2, Home, Layers3, LoaderCircle, Menu, MessageCircle,
  MoreHorizontal, Package, PackageCheck, Plus, RefreshCw, RotateCcw, Search,
  ShoppingBag, ShoppingCart, SlidersHorizontal, Sparkles, Tag,
  TrendingUp, Truck, X, Zap, Instagram, Store, CircleHelp,
} from 'lucide-react';
import type { OrderStatus } from './worker/types';
import Storefront from './Storefront';
import Papa from 'papaparse';
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';

type Row = Record<string, any>;
type PageKey = 'overview' | 'orders' | 'catalog' | 'inventory' | 'channels' | 'alerts' | 'sync';
type AppState = { channels: Row[]; products: Row[]; listings: Row[]; orders: Row[]; alerts: Row[]; jobs: Row[]; attempts: Row[]; runs: Row[]; events: Row[]; movements: Row[]; meta: Row };
const navItems: { id: PageKey; label: string; icon: typeof Home }[] = [
  { id: 'overview', label: 'Visão geral', icon: Grid2X2 },
  { id: 'orders', label: 'Pedidos', icon: ShoppingBag },
  { id: 'catalog', label: 'Produtos', icon: Package },
  { id: 'inventory', label: 'Estoque', icon: Boxes },
  { id: 'channels', label: 'Canais', icon: Layers3 },
  { id: 'alerts', label: 'Alertas', icon: CircleAlert },
  { id: 'sync', label: 'Sincronizações', icon: Activity },
];
const emptyState: AppState = { channels: [], products: [], listings: [], orders: [], alerts: [], jobs: [], attempts: [], runs: [], events: [], movements: [], meta: {} };
const money = (cents = 0) => (Number(cents) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dateShort = (value?: string) => value ? new Date(value).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '') : '—';
const timeShort = (value?: string) => value ? new Date(value).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—';
const dateTime = (value?: string) => value ? new Date(value).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
const statusLabel: Record<string, string> = { new: 'Novo', paid: 'Pago', processing: 'Em separação', shipped: 'Enviado', delivered: 'Entregue', cancelled: 'Cancelado', active: 'Ativo', connected: 'Conectado', attention: 'Atenção', paused: 'Pausado', pending: 'Pendente', succeeded: 'Concluído', failed: 'Falhou', open: 'Aberto', resolved: 'Resolvido', dismissed: 'Dispensado', partial: 'Parcial' };
const categoryAccent: Record<string, string> = { 'Lar e design': 'clay', Calçados: 'lime', Moda: 'lilac', Eletrônicos: 'ink', Papelaria: 'sun', Beleza: 'mint', Perfumaria: 'rose', Acessórios: 'sky' };

async function api<T = Row>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...init, headers: { 'content-type': 'application/json', ...(init?.headers || {}) } });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Não foi possível concluir a ação.');
  return result as T;
}

function ChannelMark({ slug, size = 16 }: { slug: string; size?: number }) {
  const icon = slug === 'whatsapp' ? MessageCircle : slug === 'marketplace' ? ShoppingCart : slug === 'social' ? Instagram : Store;
  const Icon = icon;
  return <span className={`channel-mark channel-${slug}`}><Icon size={size} strokeWidth={2.1} /></span>;
}

function StatusPill({ status }: { status: string }) {
  const key = ['new', 'paid', 'processing', 'shipped', 'delivered', 'cancelled'].includes(status) ? `order-${status}` : status;
  return <span className={`status-pill ${key}`}><i />{statusLabel[status] || status}</span>;
}

function MetricCard({ label, value, note, icon: Icon, tone, trend }: { label: string; value: string; note: string; icon: typeof Home; tone: string; trend?: string }) {
  return <article className={`metric-card metric-${tone}`}>
    <div className="metric-top"><span className="metric-label">{label}</span><span className="metric-icon"><Icon size={18} /></span></div>
    <div className="metric-value">{value}</div>
    <div className="metric-foot"><span>{note}</span>{trend && <b className="trend"><ArrowUpRight size={13} />{trend}</b>}</div>
    <span className="metric-orbit" />
  </article>;
}

function OperationsApp() {
  const [state, setState] = useState<AppState>(emptyState);
  const [page, setPage] = useState<PageKey>('overview');
  const [search, setSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState('all');
  const [channelFilter, setChannelFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Row | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Row | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [saleOpen, setSaleOpen] = useState(false);
  const [saleProduct, setSaleProduct] = useState('');
  const [saleChannel, setSaleChannel] = useState('site');
  const [saleQuantity, setSaleQuantity] = useState(1);
  const [adjustTarget, setAdjustTarget] = useState<Row | null>(null);
  const [adjustDelta, setAdjustDelta] = useState(1);
  const [csvType, setCsvType] = useState<'orders' | 'catalog'>('orders');
  const [csvRows, setCsvRows] = useState<Row[]>([]);
  const [csvName, setCsvName] = useState('');
  const [csvError, setCsvError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = async () => {
    setLoading(true);
    try { setState(await api<AppState>('/api/state')); }
    catch (error) { setToast(error instanceof Error ? error.message : 'Falha ao carregar a demonstração.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void refresh(); }, []);
  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => setToast(''), 3800); return () => window.clearTimeout(timer); }, [toast]);

  const act = async (path: string, init?: RequestInit, success?: string) => {
    setBusy(true);
    try {
      const result = await api<Row>(path, init);
      if (result.state) setState(result.state);
      else await refresh();
      setToast(success || 'Alteração registrada na demonstração.');
      return result;
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'Falha ao concluir a ação.');
      return null;
    } finally { setBusy(false); }
  };

  const openAlerts = state.alerts.filter(item => item.status === 'open');
  const filteredOrders = useMemo(() => state.orders.filter(order => {
    const text = `${order.external_order_id} ${order.customer_name} ${order.channel_name} ${(order.items || []).map((item: Row) => `${item.sku} ${item.product_name}`).join(' ')}`.toLowerCase();
    return (orderFilter === 'all' || order.status === orderFilter) && (channelFilter === 'all' || order.channel_slug === channelFilter) && (!query || text.includes(query.toLowerCase()));
  }), [state.orders, orderFilter, channelFilter, query]);
  const filteredProducts = useMemo(() => state.products.filter(product => `${product.name} ${product.sku} ${product.category}`.toLowerCase().includes(query.toLowerCase())), [state.products, query]);

  const todayOrders = state.orders.filter(order => new Date(order.placed_at).toDateString() === new Date().toDateString());
  const todayRevenue = todayOrders.filter(order => order.status !== 'cancelled').reduce((sum, order) => sum + Number(order.total_cents), 0);
  const availableTotal = state.products.reduce((sum, product) => sum + Number(product.available || 0), 0);

  const pageTitle = navItems.find(item => item.id === page)?.label || 'Visão geral';
  const changePage = (next: PageKey) => { setPage(next); setMenuOpen(false); setQuery(''); };

  const simulateSale = async () => {
    const response = await act('/api/simulate-sale', { method: 'POST', body: JSON.stringify({ channel: saleChannel, product_id: saleProduct, quantity: saleQuantity }) }, 'Venda recebida; reservas e anúncios atualizados.');
    if (response) setSaleOpen(false);
  };

  const chooseCsv = (file?: File) => {
    if (!file) return;
    setCsvError(''); setCsvName(file.name);
    Papa.parse<Row>(file, { header: true, skipEmptyLines: true, dynamicTyping: true, complete: result => {
      if (result.errors.length) { setCsvError(result.errors[0].message); setCsvRows([]); return; }
      setCsvRows(result.data); setCsvError(result.data.length > 500 ? 'Limite demonstrativo: 500 linhas por importação.' : '');
    }, error: error => setCsvError(error.message) });
  };

  const runCsvImport = async () => {
    if (!csvRows.length || csvError) return;
    const route = csvType === 'orders' ? '/api/import/orders' : '/api/import/catalog';
    const result = await act(route, { method: 'POST', body: JSON.stringify({ rows: csvRows, filename: csvName }) }, 'Arquivo processado; confira o resultado no histórico.');
    if (result) { setCsvRows([]); setCsvName(''); if (fileRef.current) fileRef.current.value = ''; }
  };

  return <div className="app-shell">
    <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
      <div className="brand-lockup"><a href="/" aria-label="Ir para vitrine Jirau"><img src="/brand/jirau-logo.webp" alt="Jirau" /></a></div>
      <div className="workspace-label"><span className="workspace-symbol">J</span><span><b>Jirau Demo</b><small>Operações de varejo</small></span><ChevronDown size={15} /></div>
      <div className="side-section-label">ESPAÇO DE TRABALHO</div>
      <nav className="side-nav" aria-label="Navegação principal">
        {navItems.map(item => { const Icon = item.icon; return <button key={item.id} className={`nav-item ${page === item.id ? 'active' : ''}`} onClick={() => changePage(item.id)}>
          <Icon size={18} strokeWidth={1.9} /><span>{item.label}</span>
          {item.id === 'alerts' && openAlerts.length > 0 && <b className="nav-count">{openAlerts.length}</b>}
          {page === item.id && <span className="nav-current" />}
        </button>; })}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-pulse"><span className="pulse-rings"><i /></span><div><b>Todos os canais</b><small><i className="live-dot" />simulação ativa</small></div><span className="status-count">{state.channels.filter(channel => channel.status === 'connected').length}/{state.channels.length}</span></div>
        <button className="nav-item demo-nav" onClick={() => setResetOpen(true)}><RotateCcw size={17} /><span>Restaurar demonstração</span></button>
        <div className="profile-mini"><div className="profile-avatar">LM</div><div><b>LMX Soluções</b><small>Ambiente demonstrativo</small></div><MoreHorizontal size={18} /></div>
      </div>
    </aside>

    <main className="main-area">
      <header className="topbar">
        <button className="mobile-menu icon-button" aria-label="Abrir navegação" onClick={() => setMenuOpen(!menuOpen)}><Menu size={20} /></button>
        <div className="breadcrumbs"><span>Jirau</span><ChevronRight size={14} /><b>{pageTitle}</b></div>
        <div className="topbar-actions">
          <a className="storefront-link" href="/">Portal Jirau <Store size={14} /></a>
          <label className="global-search"><Search size={16} /><input value={search} onChange={event => setSearch(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { setQuery(search); if (page === 'overview') setPage('orders'); } }} placeholder="Buscar pedidos, SKU..." /><kbd>⌘ K</kbd></label>
          <span className="demo-chip"><span className="live-dot" />DEMO ATIVA</span>
          <button className="icon-button notification-button" aria-label={`${openAlerts.length} alertas abertos`} onClick={() => changePage('alerts')}><Bell size={18} />{openAlerts.length > 0 && <i />}</button>
          <button className="avatar-button" aria-label="Perfil de demonstração">S</button>
        </div>
      </header>

      {loading && !state.products.length ? <div className="loading-state"><LoaderCircle className="spin" size={28} /><span>Preparando seu centro de operações...</span></div> : <div className="page-content">
        {page === 'overview' && <Overview state={state} todayOrders={todayOrders} todayRevenue={todayRevenue} availableTotal={availableTotal} openAlerts={openAlerts} onGo={changePage} onSelectOrder={setSelectedOrder} onRetry={(jobId: string) => act(`/api/sync-jobs/${jobId}/retry`, { method: 'POST' }, 'Nova tentativa concluída.')} />}
        {page === 'orders' && <OrdersPage orders={filteredOrders} channels={state.channels} orderFilter={orderFilter} setOrderFilter={setOrderFilter} channelFilter={channelFilter} setChannelFilter={setChannelFilter} query={query} setQuery={setQuery} onSelect={setSelectedOrder} onSimulate={() => { setSaleOpen(true); setSaleProduct(state.products[0]?.id || ''); }} />}
        {page === 'catalog' && <CatalogPage products={filteredProducts} listings={state.listings} onSelect={setSelectedProduct} onImport={() => changePage('sync')} />}
        {page === 'inventory' && <InventoryPage products={state.products} movements={state.movements} onAdjust={product => { setAdjustTarget(product); setAdjustDelta(1); }} />}
        {page === 'channels' && <ChannelsPage channels={state.channels} listings={state.listings} jobs={state.jobs} onSync={slug => act(`/api/channels/${slug}/sync`, { method: 'POST' }, `Conferência do canal ${slug} concluída.`)} onGoSync={() => changePage('sync')} />}
        {page === 'alerts' && <AlertsPage alerts={state.alerts} onAction={(alertId, action) => act(`/api/alerts/${alertId}/${action}`, { method: 'POST' }, action === 'resolve' ? 'Divergência reconciliada.' : 'Alerta dispensado.')} onReconcile={() => act('/api/reconcile', { method: 'POST' }, 'Reconciliação executada nos anúncios simulados.')} onRetry={jobId => act(`/api/sync-jobs/${jobId}/retry`, { method: 'POST' }, 'Nova tentativa concluída.')} />}
        {page === 'sync' && <SyncPage state={state} csvType={csvType} setCsvType={setCsvType} csvRows={csvRows} csvName={csvName} csvError={csvError} fileRef={fileRef} onChooseCsv={chooseCsv} onImport={runCsvImport} onRetry={jobId => act(`/api/sync-jobs/${jobId}/retry`, { method: 'POST' }, 'Nova tentativa concluída.')} busy={busy} />}
      </div>}

      <footer className="app-footer"><span>JIRAU <i>·</i> Operações comerciais demonstrativas</span><span>Desenvolvido por <b>LMX Soluções Digitais/Segundo Almeida</b></span></footer>
    </main>

    <div className="mobile-bottom-nav">{navItems.slice(0, 5).map(item => { const Icon = item.icon; return <button key={item.id} className={page === item.id ? 'active' : ''} onClick={() => changePage(item.id)}><Icon size={18} /><span>{item.label.split(' ')[0]}</span></button>; })}</div>

    {selectedOrder && <OrderDrawer order={state.orders.find(order => order.id === selectedOrder.id) || selectedOrder} onClose={() => setSelectedOrder(null)} onStatus={status => act(`/api/orders/${selectedOrder.id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }, `Pedido atualizado para ${statusLabel[status]}.`)} busy={busy} />}
    {selectedProduct && <ProductModal product={state.products.find(product => product.id === selectedProduct.id) || selectedProduct} listings={state.listings.filter(listing => listing.product_id === selectedProduct.id)} onClose={() => setSelectedProduct(null)} onPrice={(listing, cents) => act(`/api/listings/${listing.id}/price`, { method: 'PATCH', body: JSON.stringify({ price_cents: cents }) }, 'Preço do anúncio alterado; a divergência foi registrada.')} />}
    {saleOpen && <Modal title="Simular uma venda" eyebrow="EVENTO DE CANAL" onClose={() => setSaleOpen(false)}>
      <p className="modal-intro">Gere um pedido fictício para ver a reserva de estoque e a atualização dos outros anúncios.</p>
      <label className="field-label">Canal de origem<select value={saleChannel} onChange={event => setSaleChannel(event.target.value)}>{state.channels.map(channel => <option key={channel.id} value={channel.slug}>{channel.name}</option>)}</select></label>
      <label className="field-label">Produto<select value={saleProduct} onChange={event => setSaleProduct(event.target.value)}>{state.products.map(product => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}</select></label>
      <label className="field-label">Quantidade<input type="number" min={1} max={20} value={saleQuantity} onChange={event => setSaleQuantity(Number(event.target.value))} /></label>
      <button className="button-primary full-button" disabled={busy} onClick={() => void simulateSale()}>{busy ? <LoaderCircle className="spin" size={16} /> : <Zap size={16} />}Criar pedido demonstrativo</button>
    </Modal>}
    {adjustTarget && <Modal title="Ajustar saldo" eyebrow="MOVIMENTO DE ESTOQUE" onClose={() => setAdjustTarget(null)}>
      <div className="adjust-product"><img src={adjustTarget.image_url} alt="" /><span><b>{adjustTarget.name}</b><small>{adjustTarget.sku} · disponível {adjustTarget.available}</small></span></div>
      <label className="field-label">Variação de unidades<input type="number" value={adjustDelta} onChange={event => setAdjustDelta(Number(event.target.value))} /></label>
      <p className="helper-copy">Ajustes abaixo das reservas existentes serão bloqueados. A alteração será registrada e enviada aos anúncios simulados.</p>
      <button className="button-primary full-button" disabled={busy} onClick={async () => { const result = await act(`/api/inventory/${adjustTarget.id}/adjust`, { method: 'POST', body: JSON.stringify({ delta: adjustDelta, reason: 'Ajuste manual pelo painel demonstrativo' }) }, 'Saldo ajustado e sincronizações iniciadas.'); if (result) setAdjustTarget(null); }}><Check size={16} />Aplicar ajuste</button>
    </Modal>}
    {resetOpen && <Modal title="Restaurar Jirau" eyebrow="DADOS DA DEMONSTRAÇÃO" onClose={() => setResetOpen(false)}>
      <div className="reset-callout"><RotateCcw size={18} /><p>Isso repõe produtos, pedidos, estoque, alertas e histórico de exemplo. Os dados fictícios atuais serão substituídos.</p></div>
      <button className="button-primary full-button" disabled={busy} onClick={async () => { const result = await act('/api/demo/reset', { method: 'POST' }, 'Demonstração restaurada ao estado inicial.'); if (result) { setResetOpen(false); setSelectedOrder(null); } }}><RotateCcw size={16} />Restaurar estado inicial</button>
    </Modal>}
    {toast && <div className="toast-message"><span><CheckCircle2 size={17} /></span>{toast}<button aria-label="Fechar aviso" onClick={() => setToast('')}><X size={15} /></button></div>}
  </div>;
}

function PageHeading({ eyebrow, title, copy, actions }: { eyebrow: string; title: string; copy: string; actions?: React.ReactNode }) {
  return <div className="page-heading"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{copy}</p></div>{actions && <div className="heading-actions">{actions}</div>}</div>;
}

function Overview({ state, todayOrders, todayRevenue, availableTotal, openAlerts, onGo, onSelectOrder, onRetry }: { state: AppState; todayOrders: Row[]; todayRevenue: number; availableTotal: number; openAlerts: Row[]; onGo: (page: PageKey) => void; onSelectOrder: (order: Row) => void; onRetry: (jobId: string) => void }) {
  const chartData = useMemo(() => {
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(); date.setDate(date.getDate() - (6 - index));
      const dayOrders = state.orders.filter(order => new Date(order.placed_at).toDateString() === date.toDateString());
      return { day: date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''), orders: dayOrders.length, volume: dayOrders.filter(order => order.status !== 'cancelled').reduce((sum, order) => sum + Number(order.total_cents) / 100, 0) };
    });
  }, [state.orders]);
  const channelData = state.channels.map(channel => ({ name: channel.name.replace(' Comercial', '').replace(' própria', ''), orders: state.orders.filter(order => order.channel_id === channel.id).length, color: channel.color }));
  const statusData = [
    { name: 'Ativos', value: state.orders.filter(order => ['new', 'paid', 'processing'].includes(order.status)).length, color: '#D9EF69' },
    { name: 'Enviados', value: state.orders.filter(order => ['shipped', 'delivered'].includes(order.status)).length, color: '#E34C36' },
    { name: 'Cancelados', value: state.orders.filter(order => order.status === 'cancelled').length, color: '#B6A6D9' },
  ];
  const urgentJob = state.jobs.find(job => job.status === 'failed');
  return <>
    <section className="welcome-band">
      <div className="welcome-copy"><span className="eyebrow light">SEXTA-FEIRA · OPERAÇÃO EM TEMPO REAL</span><h1>O comércio não para.<br /><em>Jirau mantém tudo no lugar.</em></h1><p>Uma visão única para pedidos, estoque e anúncios — em todos os canais.</p><div className="welcome-actions"><button className="button-lime" onClick={() => onGo('orders')}>Acompanhar pedidos <ArrowRight size={16} /></button><span><i className="live-dot" /> dados atualizados agora</span></div></div>
      <div className="welcome-art" aria-hidden="true"><div className="art-ring ring-one" /><div className="art-ring ring-two" /><div className="art-disc disc-top" /><div className="art-disc disc-mid" /><div className="art-disc disc-low" /><span className="art-label label-a">CATÁLOGO</span><span className="art-label label-b">4 CANAIS</span><span className="art-index">J. 018</span></div>
      <div className="welcome-stamp"><span>JIRAU</span><b>COMMERCE<br />CONTROL</b><i>v.01</i></div>
    </section>

    <div className="section-line"><div><span className="eyebrow">AGORA</span><h2>Ritmo da operação</h2></div><button className="subtle-action" onClick={() => onGo('sync')}>Ver histórico <ArrowRight size={15} /></button></div>
    <section className="metrics-grid">
      <MetricCard label="Pedidos de hoje" value={String(todayOrders.length).padStart(2, '0')} note={`${state.meta.active_orders || 0} em andamento`} icon={ShoppingBag} tone="coral" trend="ao vivo" />
      <MetricCard label="Vendas simuladas" value={money(todayRevenue)} note="valor dos pedidos de hoje" icon={TrendingUp} tone="lime" trend="demo" />
      <MetricCard label="Unidades disponíveis" value={String(availableTotal).padStart(3, '0')} note="saldo após as reservas" icon={Boxes} tone="plum" />
      <MetricCard label="Pontos de atenção" value={String(openAlerts.length).padStart(2, '0')} note={`${state.jobs.filter(job => job.status === 'failed').length} falha(s) para tratar`} icon={CircleAlert} tone="ink" />
    </section>

    <section className="overview-grid">
      <article className="panel volume-panel">
        <div className="panel-heading"><div><span className="eyebrow">PULSO DE VENDAS</span><h3>Pedidos por dia</h3></div><button className="mini-select">Últimos 7 dias <ChevronDown size={14} /></button></div>
        <div className="chart-stat"><strong>{state.orders.length}</strong><span>pedidos no período<br /><b><i className="trend-up"><ArrowUpRight size={13} /></i> sincronizados entre canais</b></span></div>
        <div className="chart-wrap"><ResponsiveContainer width="100%" height={195}><AreaChart data={chartData} margin={{ top: 5, right: 4, left: -24, bottom: 0 }}>
          <defs><linearGradient id="ordersGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#E34C36" stopOpacity={0.28} /><stop offset="95%" stopColor="#E34C36" stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid strokeDasharray="2 7" vertical={false} stroke="#e8e3d9" /><XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: '#8C8981', fontSize: 11 }} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#aaa69d', fontSize: 10 }} /><Tooltip contentStyle={{ border: '1px solid #e6e0d6', borderRadius: 12, boxShadow: '0 12px 36px #29251c16' }} /><Area type="monotone" dataKey="orders" name="Pedidos" stroke="#E34C36" strokeWidth={3} fill="url(#ordersGradient)" activeDot={{ r: 5, strokeWidth: 0, fill: '#242321' }} /></AreaChart></ResponsiveContainer></div>
        <div className="chart-foot"><span><i className="legend-dot coral" />Pedidos recebidos</span><span>Fonte: 4 canais simulados</span></div>
      </article>

      <article className="panel channels-panel">
        <div className="panel-heading"><div><span className="eyebrow">ONDE ACONTECE</span><h3>Origem dos pedidos</h3></div><button className="round-link" aria-label="Ver canais" onClick={() => onGo('channels')}><ArrowRight size={16} /></button></div>
        <div className="channel-bars">{channelData.map((channel, index) => <div className="channel-bar-row" key={channel.name}><div className="channel-bar-label"><span className={`channel-mark channel-${state.channels[index]?.slug}`}><ChannelMark slug={state.channels[index]?.slug || 'site'} size={14} /></span><b>{channel.name}</b><small>{channel.orders}</small></div><div className="bar-track"><i style={{ width: `${Math.max(channel.orders * 9, 8)}%`, background: channel.color }} /></div></div>)}</div>
        <div className="channel-foot"><span className="live-dot" />Todos em modo demonstrativo</div>
      </article>

      <article className="panel status-panel">
        <div className="panel-heading"><div><span className="eyebrow">FLUXO ATUAL</span><h3>Pedidos no ciclo</h3></div><button className="round-link" aria-label="Abrir pedidos" onClick={() => onGo('orders')}><ArrowRight size={16} /></button></div>
        <div className="status-chart"><ResponsiveContainer width="100%" height={175}><PieChart><Pie data={statusData} dataKey="value" innerRadius={55} outerRadius={73} paddingAngle={4} stroke="none" cornerRadius={5}>{statusData.map(entry => <Cell key={entry.name} fill={entry.color} />)}</Pie><Tooltip formatter={(value, name) => [value, name]} contentStyle={{ border: '1px solid #e6e0d6', borderRadius: 12 }} /></PieChart></ResponsiveContainer><div className="donut-center"><b>{state.orders.length}</b><span>pedidos</span></div></div>
        <div className="status-legend">{statusData.map(item => <span key={item.name}><i style={{ background: item.color }} />{item.name}<b>{item.value}</b></span>)}</div>
      </article>

      <article className="panel attention-panel">
        <div className="panel-heading"><div><span className="eyebrow">AÇÃO NECESSÁRIA</span><h3>O que precisa de você</h3></div><span className="attention-count">{openAlerts.length.toString().padStart(2, '0')}</span></div>
        <div className="attention-list">{openAlerts.slice(0, 3).map(alert => <button className="attention-item" key={alert.id} onClick={() => onGo('alerts')}><span className={`attention-symbol ${alert.severity}`}><CircleAlert size={16} /></span><span><b>{alert.title}</b><small>{alert.channel_name || 'Operação'} · {alert.product_name || 'Conector'}</small></span><ChevronRight size={16} /></button>)}
          {!openAlerts.length && <div className="empty-inline"><CheckCircle2 size={19} /><span>Sem divergências abertas</span></div>}
        </div>
        {urgentJob && <button className="retry-spotlight" onClick={() => onRetry(String(urgentJob.id))}><span><RefreshCw size={14} />Falha pronta para nova tentativa</span><b>Tentar agora <ArrowRight size={14} /></b></button>}
        <button className="all-alerts-link" onClick={() => onGo('alerts')}>Ver todos os alertas <ArrowRight size={14} /></button>
      </article>

      <article className="panel recent-panel">
        <div className="panel-heading"><div><span className="eyebrow">ENTRARAM AGORA</span><h3>Pedidos recentes</h3></div><button className="subtle-action" onClick={() => onGo('orders')}>Ver todos <ArrowRight size={14} /></button></div>
        <div className="recent-list">{state.orders.slice(0, 4).map(order => <button className="recent-order" key={order.id} onClick={() => onSelectOrder(order)}>
          <span className="recent-product-thumb"><img src={order.items?.[0]?.product_id ? state.products.find(product => product.id === order.items[0].product_id)?.image_url : ''} alt="" /></span>
          <span className="recent-order-main"><b>{order.external_order_id}</b><small>{order.customer_name} · {order.channel_name}</small></span><span className="recent-order-total">{money(order.total_cents)}<small>{timeShort(order.placed_at)}</small></span><StatusPill status={order.status} />
        </button>)}</div>
      </article>

      <article className="panel spotlight-panel">
        <div className="spotlight-header"><span className="eyebrow light">CATÁLOGO VIVO</span><button className="round-link light-link" aria-label="Ver catálogo" onClick={() => onGo('catalog')}><ArrowRight size={15} /></button></div>
        <h3>Um SKU.<br /><em>Quatro vitrines.</em></h3><p>O saldo central muda; os anúncios acompanham.</p>
        <div className="product-ribbon">{state.products.slice(0, 4).map((product, index) => <button key={product.id} className={`ribbon-product ribbon-${index}`} onClick={() => onGo('catalog')}><img src={product.image_url} alt={product.name} /></button>)}</div>
        <div className="spotlight-bottom"><span><i className="live-dot" />{state.products.length} produtos mapeados</span><button onClick={() => onGo('catalog')}>Abrir catálogo <ArrowRight size={14} /></button></div>
      </article>
    </section>
  </>;
}

function OrdersPage({ orders, channels, orderFilter, setOrderFilter, channelFilter, setChannelFilter, query, setQuery, onSelect, onSimulate }: { orders: Row[]; channels: Row[]; orderFilter: string; setOrderFilter: (value: string) => void; channelFilter: string; setChannelFilter: (value: string) => void; query: string; setQuery: (value: string) => void; onSelect: (order: Row) => void; onSimulate: () => void }) {
  const statuses = ['all', 'new', 'paid', 'processing', 'shipped', 'delivered', 'cancelled'];
  return <>
    <PageHeading eyebrow="FLUXO UNIFICADO" title="Pedidos" copy="Cada venda chega com origem, itens e status identificados." actions={<button className="button-primary" onClick={onSimulate}><Plus size={16} />Simular venda</button>} />
    <section className="orders-summary-strip"><div><b>{orders.length}</b><span>pedidos nesta visão</span></div><div><b>{orders.filter(order => ['new', 'paid', 'processing'].includes(order.status)).length}</b><span>em andamento</span></div><div><b>{new Set(orders.map(order => order.channel_slug)).size}</b><span>canais ativos</span></div><div className="summary-illustration"><span className="mini-track track-a" /><span className="mini-track track-b" /><span className="mini-track track-c" /></div></section>
    <div className="filter-toolbar"><div className="filter-tabs">{statuses.map(status => <button key={status} onClick={() => setOrderFilter(status)} className={orderFilter === status ? 'selected' : ''}>{status === 'all' ? 'Todos' : statusLabel[status]}</button>)}</div><div className="filter-tools"><label className="filter-search"><Search size={15} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Pedido, cliente ou SKU" /></label><label className="channel-select"><Filter size={15} /><select value={channelFilter} onChange={event => setChannelFilter(event.target.value)}><option value="all">Todos os canais</option>{channels.map(channel => <option value={channel.slug} key={channel.id}>{channel.name}</option>)}</select><ChevronDown size={13} /></label><button className="icon-button" aria-label="Mais filtros"><SlidersHorizontal size={16} /></button></div></div>
    <div className="orders-board">{orders.length ? orders.map((order, index) => <button className={`order-card order-accent-${index % 4}`} key={order.id} onClick={() => onSelect(order)}>
      <div className="order-card-head"><span className="order-code">{order.external_order_id}</span><MoreHorizontal size={17} /></div>
      <div className="order-channel-line"><ChannelMark slug={order.channel_slug} /><span>{order.channel_name}</span><span className="order-date">{dateShort(order.placed_at)} · {timeShort(order.placed_at)}</span></div>
      <div className="order-card-person"><span className="customer-badge">{String(order.customer_name || 'C').split(' ').map((part: string) => part[0]).slice(0, 2).join('')}</span><span><b>{order.customer_name}</b><small>{(order.items || []).length} {(order.items || []).length === 1 ? 'item' : 'itens'}</small></span><span className="order-total">{money(order.total_cents)}</span></div>
      <div className="order-card-products">{(order.items || []).slice(0, 3).map((item: Row) => <span className="order-product-mini" key={item.id}><img src={item.product_id ? (item.image_url || '') : ''} alt="" onError={event => { const p = order.items.find((x: Row) => x.id === item.id); if (p?.image_url) return; event.currentTarget.style.display = 'none'; }} /><b>{item.sku}</b><i>×{item.quantity}</i></span>)}{(order.items || []).length > 3 && <span className="order-more-items">+{order.items.length - 3}</span>}</div>
      <div className="order-card-bottom"><StatusPill status={order.status} /><span>Ver detalhes <ArrowRight size={14} /></span></div>
    </button>) : <div className="empty-state large-empty"><ShoppingBag size={27} /><h3>Nenhum pedido neste filtro</h3><p>Altere os filtros ou importe um arquivo CSV de exemplo.</p></div>}</div>
  </>;
}

function CatalogPage({ products, listings, onSelect, onImport }: { products: Row[]; listings: Row[]; onSelect: (product: Row) => void; onImport: () => void }) {
  const categories = ['Todas', ...new Set(products.map(product => product.category))];
  const [category, setCategory] = useState('Todas');
  const filtered = category === 'Todas' ? products : products.filter(product => product.category === category);
  return <>
    <PageHeading eyebrow="FONTE CENTRAL" title="Produtos e anúncios" copy="Um SKU central, várias publicações com identidade própria em cada canal." actions={<button className="button-secondary" onClick={onImport}><FileUp size={16} />Importar catálogo</button>} />
    <section className="catalog-feature"><div className="feature-copy"><span className="eyebrow light">MAPEAMENTO DE SKU</span><h2>Uma origem.<br /><em>Múltiplas vitrines.</em></h2><p>O cadastro central preserva preço e disponibilidade de referência. Cada anúncio carrega seu próprio ID, valor publicado e estado de sincronização.</p><button className="button-lime" onClick={() => document.getElementById('product-grid')?.scrollIntoView({ behavior: 'smooth' })}>Explorar produtos <ArrowRight size={15} /></button></div><div className="feature-collage">{products.slice(0, 4).map((product, index) => <img className={`collage-image collage-${index}`} key={product.id} src={product.image_url} alt={product.name} />)}<span className="collage-caption">SKU → 4 CANAIS</span></div><div className="feature-index">01 / {String(products.length).padStart(2, '0')}</div></section>
    <div className="catalog-toolbar"><div><span className="eyebrow">CATÁLOGO-MESTRE</span><h2>{products.length} produtos <span>·</span> {listings.length} anúncios</h2></div><div className="category-pills">{categories.map(item => <button key={item} className={category === item ? 'selected' : ''} onClick={() => setCategory(item)}>{item}</button>)}</div></div>
    <section className="product-grid" id="product-grid">{filtered.map((product, index) => {
      const productListings = listings.filter(listing => listing.product_id === product.id);
      const mismatch = productListings.filter(listing => Number(listing.price_cents) !== Number(product.price_cents) || Number(listing.published_quantity) !== Number(product.available)).length;
      return <button className={`product-card product-card-${index % 4}`} key={product.id} onClick={() => onSelect(product)}>
        <div className={`product-image product-image-${categoryAccent[product.category] || 'clay'}`}><img src={product.image_url} alt={product.name} loading="lazy" /><span className="product-image-index">0{index + 1}</span><span className="product-open"><ArrowUpRight size={17} /></span></div>
        <div className="product-card-body"><div className="product-meta"><span>{product.category}</span>{mismatch > 0 && <span className="mismatch-dot"><i />{mismatch} divergência{mismatch > 1 ? 's' : ''}</span>}</div><h3>{product.name}</h3><div className="product-sku">SKU <b>{product.sku}</b></div><div className="product-price-row"><b>{money(product.price_cents)}</b><span>{product.available} un. disponíveis</span></div><div className="product-listing-stack">{productListings.map(listing => <span key={listing.id} className={Number(listing.price_cents) !== Number(product.price_cents) || Number(listing.published_quantity) !== Number(product.available) ? 'listing-off' : ''}><ChannelMark slug={listing.channel_slug} size={12} />{listing.channel_name}</span>)}</div></div>
      </button>;
    })}</section>
  </>;
}

function InventoryPage({ products, movements, onAdjust }: { products: Row[]; movements: Row[]; onAdjust: (product: Row) => void }) {
  const totalOnHand = products.reduce((sum, product) => sum + Number(product.on_hand), 0);
  const totalReserved = products.reduce((sum, product) => sum + Number(product.reserved), 0);
  return <>
    <PageHeading eyebrow="SALDO CENTRAL" title="Estoque" copy="O saldo disponível é calculado após as reservas. Cada movimento fica rastreável." actions={<span className="simulated-tag"><span className="live-dot" />SOMENTE DEMONSTRATIVO</span>} />
    <section className="inventory-hero"><div className="inventory-hero-copy"><span className="eyebrow light">POSIÇÃO CONSOLIDADA</span><h2>Estoque que<br /><em>acompanha a venda.</em></h2><p>As unidades reservadas saem da disponibilidade anunciada nos outros canais.</p></div><div className="inventory-hero-stats"><div><b>{totalOnHand}</b><span>saldo físico</span></div><div><b>{totalReserved}</b><span>reservadas</span></div><div><b>{totalOnHand - totalReserved}</b><span>disponíveis</span></div></div><div className="inventory-stacked-art"><span /><span /><span /><i /></div></section>
    <div className="inventory-section-heading"><div><span className="eyebrow">POR PRODUTO</span><h2>Visão de disponibilidade</h2></div><span className="inventory-sort"><SlidersHorizontal size={15} />Prioridade: menor saldo</span></div>
    <section className="inventory-grid">{[...products].sort((a, b) => Number(a.available) - Number(b.available)).map((product, index) => <article className={`inventory-card inv-${index % 4}`} key={product.id}>
      <img className="inventory-image" src={product.image_url} alt={product.name} loading="lazy" /><div className="inventory-card-main"><div className="inventory-card-top"><span className="product-category">{product.category}</span><button className="icon-button small" aria-label={`Ajustar ${product.name}`} onClick={() => onAdjust(product)}><MoreHorizontal size={17} /></button></div><span className="product-sku">{product.sku}</span><h3>{product.name}</h3><div className="inventory-value-line"><b>{product.available}</b><span>disponíveis</span><span className={`stock-state ${Number(product.available) <= 5 ? 'low' : Number(product.available) <= 10 ? 'mid' : 'good'}`}><i />{Number(product.available) <= 5 ? 'Baixo' : Number(product.available) <= 10 ? 'Atenção' : 'Saudável'}</span></div><div className="stock-track"><i style={{ width: `${Math.min(100, Number(product.available) / Math.max(Number(product.on_hand), 1) * 100)}%` }} /></div><div className="inventory-details"><span>Físico <b>{product.on_hand}</b></span><span>Reservado <b>{product.reserved}</b></span></div><button className="text-action" onClick={() => onAdjust(product)}><Plus size={14} />Lançar ajuste de saldo</button></div>
    </article>)}</section>
    <section className="panel movement-panel"><div className="panel-heading"><div><span className="eyebrow">LIVRO DE MOVIMENTAÇÕES</span><h3>Últimas alterações</h3></div><span className="muted-note">{movements.length} registros</span></div><div className="movement-list">{movements.slice(0, 8).map(move => <div className="movement-row" key={move.id}><span className={`movement-icon movement-${move.movement_type}`}>{move.movement_type === 'reserved' ? <LockIcon /> : move.movement_type === 'sold' ? <Truck size={15} /> : move.movement_type === 'released' ? <RotateCcw size={15} /> : <Plus size={15} />}</span><span className="movement-copy"><b>{move.product_name}</b><small>{move.note}</small></span><b className={Number(move.quantity) < 0 ? 'negative-qty' : 'positive-qty'}>{Number(move.quantity) > 0 ? '+' : ''}{move.quantity}</b><time>{dateTime(move.created_at)}</time></div>)}</div></section>
  </>;
}

function LockIcon() { return <PackageCheck size={15} />; }

function ChannelsPage({ channels, listings, jobs, onSync, onGoSync }: { channels: Row[]; listings: Row[]; jobs: Row[]; onSync: (slug: string) => void; onGoSync: () => void }) {
  return <>
    <PageHeading eyebrow="PONTOS DE VENDA" title="Canais conectados" copy="Conectores cenográficos para visualizar publicação, retorno e saúde da operação." actions={<span className="simulated-tag"><Cloud size={15} />SEM INTEGRAÇÕES EXTERNAS</span>} />
    <div className="channel-intro-card"><div className="channel-intro-icon"><Layers3 size={22} /></div><div><b>Um centro, vários canais.</b><p>Os conectores abaixo simulam o comportamento dos canais. Eles não acessam nenhuma loja real nem enviam mensagens.</p></div><span className="intro-seal">CONECTORES<br />SIMULADOS</span></div>
    <section className="channel-card-grid">{channels.map((channel, index) => {
      const channelListings = listings.filter(listing => listing.channel_id === channel.id);
      const failed = jobs.filter(job => job.channel_id === channel.id && job.status === 'failed').length;
      const synced = channelListings.filter(listing => listing.status === 'active').length;
      const markSlug = channel.slug;
      return <article key={channel.id} className={`channel-card channel-card-${index}`} style={{ '--channel-color': channel.color } as React.CSSProperties}>
        <div className="channel-card-top"><ChannelMark slug={markSlug} size={20} /><span className={`connection-state ${channel.status}`}><i />{statusLabel[channel.status]}</span><button className="icon-button small" aria-label="Mais opções"><MoreHorizontal size={18} /></button></div>
        <span className="eyebrow">{channel.kind === 'storefront' ? 'CANAL PRÓPRIO' : channel.kind === 'marketplace' ? 'MARKETPLACE' : channel.kind === 'messaging' ? 'ATENDIMENTO DIRETO' : 'SOCIAL COMMERCE'}</span>
        <h2>{channel.name}</h2><p className="external-label">ID de demonstração <b>{channel.external_label}</b></p>
        <div className="channel-card-orbit" aria-hidden="true"><span /><i /></div>
        <div className="channel-stats"><div><b>{channelListings.length}</b><span>anúncios</span></div><div><b>{synced}</b><span>publicados</span></div><div><b>{failed.toString().padStart(2, '0')}</b><span>falhas abertas</span></div></div>
        <div className="channel-sync-foot"><span>Última atividade <b>{dateTime(channel.last_sync_at)}</b></span><button className="button-secondary small-button" onClick={() => onSync(channel.slug)}><RefreshCw size={14} />Conferir canal</button></div>
      </article>;
    })}</section>
    <button className="connector-note" onClick={onGoSync}><span className="connector-note-icon"><CircleHelp size={18} /></span><span><b>O que seria necessário para conectar canais reais?</b><small>Credenciais, permissões oficiais, contratos de API e revisão dos limites do fornecedor.</small></span><ArrowRight size={17} /></button>
  </>;
}

function AlertsPage({ alerts, onAction, onReconcile, onRetry }: { alerts: Row[]; onAction: (id: string, action: 'resolve' | 'dismiss') => void; onReconcile: () => void; onRetry: (jobId: string) => void }) {
  const [filter, setFilter] = useState('open');
  const visible = alerts.filter(alert => filter === 'all' || alert.status === filter);
  const counts = { open: alerts.filter(alert => alert.status === 'open').length, resolved: alerts.filter(alert => alert.status === 'resolved').length, dismissed: alerts.filter(alert => alert.status === 'dismissed').length };
  return <>
    <PageHeading eyebrow="RECONCILIAÇÃO" title="Alertas e divergências" copy="Veja o que se afastou da fonte central e trate cada ocorrência com histórico." actions={<button className="button-primary" onClick={onReconcile}><RefreshCw size={16} />Executar reconciliação</button>} />
    <section className="alert-overview"><div className="alert-overview-symbol"><CircleAlert size={22} /></div><div className="alert-overview-copy"><span className="eyebrow light">CENTRO DE CONTROLE</span><h2>{counts.open ? `${counts.open} ponto${counts.open > 1 ? 's' : ''} em aberto` : 'Tudo sob controle'}</h2><p>Comparação entre catálogo, estoque, anúncios e status dos pedidos.</p></div><div className="alert-counter"><b>{counts.open.toString().padStart(2, '0')}</b><span>abertos</span></div><div className="alert-counter"><b>{counts.resolved.toString().padStart(2, '0')}</b><span>resolvidos</span></div></section>
    <div className="alert-filter-row"><div className="filter-tabs">{['open', 'resolved', 'dismissed', 'all'].map(item => <button key={item} className={filter === item ? 'selected' : ''} onClick={() => setFilter(item)}>{item === 'all' ? 'Todos' : statusLabel[item]} <b>{item === 'all' ? alerts.length : (counts as any)[item]}</b></button>)}</div><span className="muted-note">Ações ficam na trilha de sincronização</span></div>
    <section className="alert-grid">{visible.map(alert => <article className={`alert-card alert-${alert.severity} ${alert.status !== 'open' ? 'alert-closed' : ''}`} key={alert.id}>
      <div className="alert-card-top"><span className={`alert-type-icon ${alert.alert_type}`}><AlertTypeIcon type={alert.alert_type} /></span><span className={`severity-tag ${alert.severity}`}>{alert.severity === 'critical' ? 'CRÍTICO' : alert.severity === 'warning' ? 'ATENÇÃO' : 'INFO'}</span><time>{dateTime(alert.created_at)}</time></div>
      <span className="alert-card-channel"><ChannelMark slug={alert.channel_slug || 'site'} size={13} />{alert.channel_name || 'Operação central'}{alert.sku && <i>· {alert.sku}</i>}{alert.external_order_id && <i>· {alert.external_order_id}</i>}</span>
      <h3>{alert.title}</h3><p>{alert.detail}</p>
      {alert.status === 'open' ? <div className="alert-card-actions">{alert.alert_type === 'sync_failure' && alert.job_id ? <button className="button-primary small-button" onClick={() => onRetry(String(alert.job_id))}><RefreshCw size={14} />Repetir sincronização</button> : <button className="button-primary small-button" onClick={() => onAction(String(alert.id), 'resolve')}><Check size={14} />{alert.alert_type === 'order_status' ? 'Sincronizar status' : 'Reconciliar canal'}</button>}<button className="text-action" onClick={() => onAction(String(alert.id), 'dismiss')}>Dispensar</button></div> : <div className="alert-resolved-stamp"><CheckCircle2 size={15} />{statusLabel[alert.status]}{alert.resolution_note && <span>· {alert.resolution_note}</span>}</div>}
    </article>)}</section>
    {!visible.length && <div className="empty-state large-empty"><CheckCircle2 size={27} /><h3>Nenhum alerta nesta categoria</h3><p>Execute uma reconciliação para comparar anúncios e catálogo.</p></div>}
  </>;
}

function AlertTypeIcon({ type }: { type: string }) { return type === 'price' ? <Tag size={17} /> : type === 'inventory' || type === 'low_stock' ? <Boxes size={17} /> : type === 'sync_failure' ? <RefreshCw size={17} /> : <ShoppingBag size={17} />; }

function SyncPage({ state, csvType, setCsvType, csvRows, csvName, csvError, fileRef, onChooseCsv, onImport, onRetry, busy }: { state: AppState; csvType: 'orders' | 'catalog'; setCsvType: (value: 'orders' | 'catalog') => void; csvRows: Row[]; csvName: string; csvError: string; fileRef: React.RefObject<HTMLInputElement | null>; onChooseCsv: (file?: File) => void; onImport: () => void; onRetry: (jobId: string) => void; busy: boolean }) {
  const failed = state.jobs.filter(job => job.status === 'failed');
  return <>
    <PageHeading eyebrow="CONECTORES SIMULADOS" title="Importação e sincronizações" copy="Traga CSVs fictícios, acompanhe cada tentativa e repita falhas com segurança." actions={<span className="simulated-tag"><Cloud size={15} />DADOS LOCAIS + D1</span>} />
    <section className="sync-stats-strip"><div><span className="sync-stat-orb orb-coral"><FileUp size={18} /></span><b>{state.runs.length.toString().padStart(2, '0')}</b><small>execuções registradas</small></div><div><span className="sync-stat-orb orb-lime"><CheckCircle2 size={18} /></span><b>{state.jobs.filter(job => job.status === 'succeeded').length.toString().padStart(2, '0')}</b><small>concluídas</small></div><div><span className="sync-stat-orb orb-plum"><RefreshCw size={18} /></span><b>{failed.length.toString().padStart(2, '0')}</b><small>precisam de tentativa</small></div><div className="sync-stat-message"><span className="live-dot" /><b>Conectores simulados</b><small>nenhuma chamada externa</small></div></section>
    <div className="sync-main-grid">
      <section className="panel import-panel"><div className="panel-heading"><div><span className="eyebrow">ENTRADA DE DADOS</span><h3>Importar arquivo de exemplo</h3></div><span className="step-tag">01</span></div>
        <div className="import-type-switch"><button className={csvType === 'orders' ? 'selected' : ''} onClick={() => setCsvType('orders')}><ShoppingBag size={15} />Pedidos</button><button className={csvType === 'catalog' ? 'selected' : ''} onClick={() => setCsvType('catalog')}><Package size={15} />Catálogo</button></div>
        <div className={`drop-zone ${csvRows.length ? 'has-file' : ''}`} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); onChooseCsv(event.dataTransfer.files[0]); }}>
          {csvRows.length ? <><span className="drop-icon success"><CheckCircle2 size={22} /></span><b>{csvName}</b><small>{csvRows.length} linhas lidas para prévia</small><button className="text-action" onClick={() => fileRef.current?.click()}>Escolher outro arquivo</button></> : <><span className="drop-icon"><FileUp size={22} /></span><b>Arraste seu arquivo CSV</b><small>ou selecione um arquivo do seu dispositivo</small><button className="button-secondary small-button" onClick={() => fileRef.current?.click()}>Selecionar CSV</button></>}
          <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={event => onChooseCsv(event.target.files?.[0])} />
        </div>
        {csvError && <div className="csv-error"><CircleAlert size={15} />{csvError}</div>}
        {csvRows.length > 0 && <><div className="csv-preview-heading"><b>Prévia de importação</b><span>primeiras {Math.min(4, csvRows.length)} linhas</span></div><div className="csv-preview-cards">{csvRows.slice(0, 4).map((row, index) => <div className="csv-preview-row" key={index}><span className="csv-row-number">{String(index + 1).padStart(2, '0')}</span><span><b>{row.external_order_id || row.sku || 'Linha sem identificador'}</b><small>{row.channel || row.name || '—'} · {row.sku || row.category || '—'}</small></span><span className="preview-quantity">{row.quantity || row.stock || 0}<small>{row.quantity ? 'un.' : 'saldo'}</small></span></div>)}</div><button className="button-primary full-button" disabled={busy || !!csvError} onClick={onImport}>{busy ? <LoaderCircle className="spin" size={16} /> : <FileUp size={16} />}Importar {csvRows.length} linhas</button></>}
        <p className="import-footnote"><CircleHelp size={14} />A importação valida SKU, canal, duplicidade, quantidade e saldo antes de registrar o resultado.</p>
      </section>

      <section className="panel sync-queue-panel"><div className="panel-heading"><div><span className="eyebrow">SAÍDA PARA CANAIS</span><h3>Tentativas recentes</h3></div><span className="queue-count">{state.jobs.length.toString().padStart(2, '0')}</span></div>
        <div className="sync-job-list">{state.jobs.slice(0, 8).map(job => <article className={`sync-job ${job.status}`} key={job.id}><span className={`sync-job-mark ${job.status}`}><RefreshCw size={15} /></span><div className="sync-job-copy"><b>{job.job_type === 'inventory' ? 'Atualização de estoque' : job.job_type === 'price' ? 'Atualização de preço' : 'Sincronização'}</b><small>{job.channel_name} · {job.product_name || 'Catálogo'} · {dateTime(job.updated_at)}</small>{job.last_error && <span className="sync-job-error">{job.last_error}</span>}</div><div className="sync-job-trailing"><StatusPill status={job.status} />{job.status === 'failed' && <button className="icon-action" aria-label="Repetir tentativa" onClick={() => onRetry(String(job.id))}><RefreshCw size={15} /></button>}</div></article>)}</div>
        {!state.jobs.length && <div className="empty-inline"><Activity size={18} />As tentativas aparecerão aqui.</div>}
        <button className="sync-reconcile-button" onClick={() => void api('/api/reconcile', { method: 'POST' }).then(() => window.location.reload())}><RefreshCw size={15} />Conferir todos os anúncios simulados</button>
      </section>
    </div>

    <section className="panel run-history-panel"><div className="panel-heading"><div><span className="eyebrow">RASTREABILIDADE</span><h3>Histórico de execuções</h3></div><span className="muted-note">eventos, importações e reconciliações</span></div><div className="run-history-list">{state.runs.map((run, index) => <div className="run-history-card" key={run.id}><span className={`run-index run-${index % 4}`}>0{index + 1}</span><div className="run-main"><b>{run.source_name || (run.run_type === 'import_orders' ? 'Importação de pedidos' : run.run_type === 'import_catalog' ? 'Importação de catálogo' : 'Sincronização de canal')}</b><small>{run.channel_name || 'Vários canais'} · {dateTime(run.started_at)}</small></div><div className="run-breakdown"><span><i className="run-good" />{run.success_count} sucesso</span><span><i className="run-duplicate" />{run.duplicate_count} repetido</span><span><i className="run-bad" />{run.failure_count} falha</span></div><StatusPill status={run.status} /></div>)}</div></section>
    <section className="simulation-disclaimer"><span className="simulation-mark"><Sparkles size={17} /></span><span><b>O que está sendo simulado?</b><small>As rotinas de envio e retorno usam dados fictícios. Conectar canais reais exigiria credenciais oficiais, contrato de API e configuração por fornecedor.</small></span><ChevronRight size={16} /></section>
  </>;
}

function OrderDrawer({ order, onClose, onStatus, busy }: { order: Row; onClose: () => void; onStatus: (status: OrderStatus) => void; busy: boolean }) {
  const next = order.status === 'new' ? ['paid', 'processing', 'cancelled'] : order.status === 'paid' ? ['processing', 'cancelled'] : order.status === 'processing' ? ['shipped', 'cancelled'] : order.status === 'shipped' ? ['delivered'] : [];
  return <div className="drawer-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}><aside className="order-drawer"><div className="drawer-head"><span className="eyebrow">PEDIDO UNIFICADO</span><button className="icon-button" aria-label="Fechar" onClick={onClose}><X size={18} /></button></div><div className="drawer-order-title"><span className="order-reference">{order.external_order_id}</span><StatusPill status={order.status} /><h2>Pedido de<br /><em>{order.customer_name}</em></h2><div className="drawer-channel"><ChannelMark slug={order.channel_slug} />{order.channel_name}<span>·</span>{dateTime(order.placed_at)}</div><div className="drawer-status-comparison"><span>Status central <StatusPill status={order.status} /></span><span>Status no canal <StatusPill status={order.channel_status || order.status} /></span></div></div>
    <div className="drawer-section"><div className="drawer-section-title"><span>Itens</span><b>{(order.items || []).length}</b></div>{(order.items || []).map((item: Row) => <div className="drawer-line-item" key={item.id}><span className="line-thumb"><Package size={17} /></span><span><b>{item.product_name}</b><small>{item.sku} · {item.quantity} un.</small></span><b>{money(Number(item.unit_price_cents) * Number(item.quantity))}</b></div>)}</div>
    <div className="drawer-total"><span>Total</span><b>{money(order.total_cents)}</b></div>
    <div className="drawer-section order-trail"><div className="drawer-section-title"><span>Linha do tempo</span><Clock3 size={15} /></div><div className="timeline-item"><i className="timeline-dot filled" /><span><b>Pedido recebido no canal</b><small>{dateTime(order.created_at)}</small></span></div><div className="timeline-item"><i className="timeline-dot" /><span><b>Reserva de estoque</b><small>{['new', 'paid', 'processing'].includes(order.status) ? 'Unidades reservadas na origem central' : 'Sem reserva pendente'}</small></span></div></div>
    {next.length > 0 && <div className="drawer-actions"><span className="eyebrow">PRÓXIMA AÇÃO</span>{next.filter(status => status !== 'cancelled').map(status => <button key={status} className="button-primary full-button" disabled={busy} onClick={() => onStatus(status as OrderStatus)}>{status === 'paid' ? 'Confirmar pagamento' : status === 'processing' ? 'Iniciar separação' : status === 'shipped' ? 'Registrar despacho' : 'Confirmar entrega'}<ArrowRight size={15} /></button>)}{next.includes('cancelled') && <button className="cancel-order-button" disabled={busy} onClick={() => onStatus('cancelled')}>Cancelar pedido e liberar reserva</button>}</div>}
  </aside></div>;
}

function ProductModal({ product, listings, onClose, onPrice }: { product: Row; listings: Row[]; onClose: () => void; onPrice: (listing: Row, cents: number) => void }) {
  return <Modal title={product.name} eyebrow={product.sku} onClose={onClose} size="wide"><div className="product-modal-layout"><div className="product-modal-photo"><img src={product.image_url} alt={product.name} /><span>{product.category}</span></div><div className="product-modal-info"><div className="product-price-large">{money(product.price_cents)}<small>preço central</small></div><p>{product.description}</p><div className="inventory-inline-stats"><span><b>{product.on_hand}</b>físico</span><span><b>{product.reserved}</b>reservado</span><span><b>{product.available}</b>disponível</span></div><span className="eyebrow">ANÚNCIOS MAPEADOS</span><div className="listing-edit-list">{listings.map(listing => <ListingPriceEditor key={listing.id} listing={listing} centralPrice={Number(product.price_cents)} onPrice={onPrice} />)}</div><p className="helper-copy">Alterar um anúncio fora do preço central cria uma divergência para a equipe tratar.</p></div></div></Modal>;
}

function ListingPriceEditor({ listing, centralPrice, onPrice }: { listing: Row; centralPrice: number; onPrice: (listing: Row, cents: number) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState((Number(listing.price_cents) / 100).toFixed(2));
  const mismatch = Number(listing.price_cents) !== centralPrice;
  return <div className="listing-edit-row"><ChannelMark slug={listing.channel_slug} /><span className="listing-edit-name"><b>{listing.channel_name}</b><small>{listing.external_listing_id} · {listing.published_quantity} un.</small></span>{editing ? <><input aria-label={`Preço no canal ${listing.channel_name}`} value={value} onChange={event => setValue(event.target.value)} /><button className="mini-save" onClick={() => { onPrice(listing, Math.round(Number(value.replace(',', '.')) * 100)); setEditing(false); }}><Check size={14} /></button></> : <><b className={mismatch ? 'price-mismatch' : ''}>{money(listing.price_cents)}</b><button className="mini-edit" onClick={() => setEditing(true)}>Ajustar</button></>}</div>;
}

function Modal({ title, eyebrow, children, onClose, size }: { title: string; eyebrow: string; children: React.ReactNode; onClose: () => void; size?: 'wide' }) {
  useEffect(() => { const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, [onClose]);
  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}><section className={`modal-card ${size === 'wide' ? 'modal-wide' : ''}`}><div className="modal-header"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div><button className="icon-button" aria-label="Fechar janela" onClick={onClose}><X size={18} /></button></div><div className="modal-content">{children}</div></section></div>;
}

export default function App() {
  const [operations, setOperations] = useState(() => window.location.hash === '#painel' || window.location.pathname === '/painel' || window.location.pathname.startsWith('/painel/'));
  useEffect(() => {
    const syncRoute = () => setOperations(window.location.hash === '#painel' || window.location.pathname === '/painel' || window.location.pathname.startsWith('/painel/'));
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    return () => { window.removeEventListener('hashchange', syncRoute); window.removeEventListener('popstate', syncRoute); };
  }, []);
  return operations ? <OperationsApp /> : <Storefront />;
}
