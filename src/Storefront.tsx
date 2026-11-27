import { useEffect, useMemo, useState } from 'react';
import { Activity, ArrowDown, ArrowRight, ArrowUpRight, Boxes, CheckCircle2, CircleAlert, Layers3, LoaderCircle, Package, RefreshCw, Search, ShoppingBag, Sparkles, Store, Truck } from 'lucide-react';

type Product = { id: string; sku: string; name: string; category: string; description: string; image_url: string; price_cents: number; available: number };
type DemoData = { products: Product[]; listings: { product_id: string; channel_slug: string; channel_name: string; status?: string }[]; orders: any[]; channels: any[]; alerts: any[]; meta?: any };
const money = (cents: number) => (Number(cents) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function Storefront() {
  const [data, setData] = useState<DemoData>({ products: [], listings: [], orders: [], channels: [], alerts: [] });
  const [loading, setLoading] = useState(true);
  const [syncState, setSyncState] = useState<'loading' | 'synced' | 'error'>('loading');
  const [category, setCategory] = useState('Todas');
  const [query, setQuery] = useState('');
  useEffect(() => {
    let active = true;
    let pending = false;
    const refresh = async () => {
      if (document.visibilityState !== 'visible' || pending) return;
      pending = true;
      try {
        const response = await fetch('/api/state', { cache: 'no-store' });
        if (!response.ok) throw new Error('Não foi possível atualizar o catálogo.');
        const next = await response.json() as DemoData;
        if (active) {
          setData({ ...next, products: Array.isArray(next.products) ? next.products : [], listings: Array.isArray(next.listings) ? next.listings : [] });
          setSyncState('synced');
        }
      } catch {
        if (active) setSyncState('error');
      } finally {
        pending = false;
        if (active) setLoading(false);
      }
    };
    void refresh();
    const interval = window.setInterval(() => void refresh(), 30000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  const categories = useMemo(() => ['Todas', ...Array.from(new Set(data.products.map(p => p.category)))], [data.products]);
  const products = data.products.filter(p => (category === 'Todas' || p.category === category) && `${p.name} ${p.category} ${p.sku}`.toLowerCase().includes(query.toLowerCase()));
  const availableUnits = data.products.reduce((sum, p) => sum + Number(p.available || 0), 0);
  const openAlerts = data.alerts.filter(a => a.status === 'open').length;
  return <div className="jirau-front">
    <div className="front-strip"><span className="front-live"><i /> AMBIENTE DEMONSTRATIVO</span><span>Pedidos · catálogo · estoque · canais em um só lugar</span><a href="/#painel">Abrir operações <ArrowUpRight size={14} /></a></div>
    <header className="front-header">
      <a className="front-logo" href="/" aria-label="Jirau início"><img src="/brand/jirau-logo.webp" alt="Jirau" /></a>
      <nav className="front-nav"><a href="#plataforma">Plataforma</a><a href="#catalogo">Catálogo de demonstração</a><a href="#fluxo">Como funciona</a></nav>
      <a className="front-cta-small" href="/#painel">Acessar painel <ArrowRight size={15} /></a>
    </header>
    <main>
      <section className="front-hero">
        <div className="front-hero-copy"><span className="front-kicker"><Sparkles size={14} /> COMÉRCIO OMNICHANNEL · CASE DEMONSTRATIVO</span><h1>Seus canais.<br /><em>Uma operação só.</em></h1><p>A Jirau reúne pedidos, catálogo e estoque em uma visão central para sua equipe acompanhar cada movimento do comércio.</p><div className="front-hero-actions"><a className="front-button-primary" href="/#painel">Explorar o painel <ArrowRight size={16} /></a><a className="front-button-quiet" href="#plataforma">Conhecer a plataforma <ArrowDown size={14} /></a></div><div className="front-proof"><span><CheckCircle2 size={15} /> Demonstração interativa</span><span><CheckCircle2 size={15} /> Dados fictícios</span></div></div>
        <div className="front-showcase" aria-label="Prévia visual das operações Jirau"><div className="front-showcase-top"><span><i /> Visão geral</span><small>JIRAU / OPERAÇÕES</small></div><div className="front-product-wall" aria-label="Produtos variados do catálogo">{data.products.slice(0,4).map((product,index)=><figure className={`front-wall-tile wall-tile-${index}`} key={product.id}><img src={product.image_url} alt={product.name} loading="eager"/><figcaption>{product.name}</figcaption></figure>)}</div><div className="front-showcase-title">O comércio não para.<br /><b>Jirau mantém tudo no lugar.</b></div><div className="front-showcase-metrics"><article><span>Pedidos integrados</span><b>{data.orders.length || '—'}</b><small><ShoppingBag size={12} /> em vários canais</small></article><article><span>Produtos no catálogo</span><b>{data.products.length || '—'}</b><small><Package size={12} /> SKUs mapeados</small></article><article><span>Unidades disponíveis</span><b>{availableUnits ? availableUnits.toLocaleString('pt-BR') : '—'}</b><small><Boxes size={12} /> saldo central</small></article></div><div className="front-channel-row"><span>ORIGEM DOS PEDIDOS</span>{data.channels.slice(0,4).map((c:any)=><b key={c.id}><i style={{background:c.color}} />{c.name}</b>)}</div><span className="front-stamp">MULTICANAL<br />EM UM SÓ LUGAR <b>J.018</b></span></div>
      </section>
      <div className="front-marquee"><span>CATÁLOGO CENTRAL</span><i/><span>ESTOQUE UNIFICADO</span><i/><span>PEDIDOS POR CANAL</span><i/><span>ALERTAS E SINCRONIZAÇÃO</span><i/><span>CATÁLOGO CENTRAL</span></div>
      <section className="front-platform" id="plataforma"><div className="front-section-intro"><span className="front-kicker">UMA VISÃO PARA CADA MOVIMENTO</span><h2>O que acontece em cada canal,<br /><em>aparece para o time inteiro.</em></h2><p>Um centro demonstrativo para acompanhar o ciclo comercial e tratar divergências antes que virem retrabalho.</p></div><div className="front-module-grid"><article className="front-module module-dark"><span className="module-icon"><ShoppingBag /></span><small>01 / PEDIDOS</small><h3>Da entrada à entrega.</h3><p>Reúna pedidos, itens, canal de origem e status em uma fila única para a equipe acompanhar.</p><a href="/#painel">Ver módulo <ArrowRight size={14}/></a><b className="module-decoration">01</b></article><article className="front-module module-red"><span className="module-icon"><Package /></span><small>02 / CATÁLOGO</small><h3>Uma base. Muitos anúncios.</h3><p>Organize SKUs, preços e vínculos entre o produto central e cada canal de venda.</p><a href="/#painel">Ver módulo <ArrowRight size={14}/></a><b className="module-decoration">02</b></article><article className="front-module module-lime"><span className="module-icon"><Boxes /></span><small>03 / ESTOQUE</small><h3>Saldo em movimento.</h3><p>Visualize unidades físicas, reservas e disponibilidade com histórico de movimentação.</p><a href="/#painel">Ver módulo <ArrowRight size={14}/></a><b className="module-decoration">03</b></article><article className="front-module module-purple"><span className="module-icon"><Activity /></span><small>04 / CONTROLE</small><h3>Divergência não se perde.</h3><p>Identifique alertas, simule sincronizações e acompanhe tentativas em um só lugar.</p><a href="/#painel">Ver módulo <ArrowRight size={14}/></a><b className="module-decoration">04</b></article></div></section>
      <section className="front-catalog" id="catalogo"><div className="front-catalog-heading"><div><span className="front-kicker">AMOSTRA DO CATÁLOGO CENTRAL</span><h2>Produtos em foco.<br /><em>Operação em sincronia.</em></h2><p>Imagens, preços, disponibilidade e anúncios vêm da mesma base demonstrativa usada pelo painel.</p></div><div className="front-catalog-number"><b>{loading ? '…' : data.products.length.toString().padStart(2,'0')}</b><span>PRODUTOS<br />NO AMBIENTE</span></div></div><div className="front-catalog-toolbar"><div className="front-filter-wrap"><div className="front-filters" aria-label="Filtrar produtos por categoria">{categories.map(c=><button key={c} onClick={()=>setCategory(c)} className={category===c?'active':''} aria-pressed={category===c}>{c}<small>{c==='Todas'?data.products.length:data.products.filter(p=>p.category===c).length}</small></button>)}</div><span className={`front-sync-note ${syncState}`}><i/>{syncState==='synced'?'Sincronizado com o painel':syncState==='loading'?'Atualizando base do painel':'Sem atualização · mostrando último dado'}</span></div><label className="front-search"><Search size={16}/><input aria-label="Buscar no catálogo" placeholder="Buscar produto, categoria ou SKU" value={query} onChange={e=>setQuery(e.target.value)}/></label></div>{loading?<div className="front-loading"><LoaderCircle className="spin"/> Carregando catálogo sincronizado...</div>:products.length?<div className="front-products">{products.map(product=>{const listingCount=data.listings.filter(listing=>listing.product_id===product.id&&listing.status==='active').length;return <article className="front-product" key={product.id}><div className="front-product-photo"><img src={product.image_url} alt={product.name} loading="lazy" decoding="async" sizes="(max-width: 600px) 46vw, (max-width: 1000px) 30vw, 22vw"/><span>{product.category}</span></div><div className="front-product-info"><div><small>{product.sku}</small><h3>{product.name}</h3><p>{product.description}</p></div><strong>{money(product.price_cents)}</strong></div><div className="front-product-stock"><span className={Number(product.available)<=5?'low-stock':''}><i/> {product.available} un. disponíveis</span><span>{listingCount} anúncios ativos</span></div></article>})}</div>:syncState==='error'?<div className="front-empty"><Package size={24}/><b>Não foi possível sincronizar o catálogo</b><span>Recarregue a página para tentar buscar os dados do painel novamente.</span><button onClick={()=>window.location.reload()}>Tentar novamente</button></div>:<div className="front-empty"><Package size={24}/><b>Nenhum produto encontrado</b><span>Ajuste a busca ou a categoria selecionada.</span><button onClick={()=>{setCategory('Todas');setQuery('')}}>Limpar filtros</button></div>}<div className="front-catalog-footer"><span>Dados atualizados ao voltar ao portal e automaticamente a cada 30 segundos.</span><a href="/#painel">Gerenciar catálogo no painel <ArrowRight size={15}/></a></div></section>
      <section className="front-flow" id="fluxo"><div className="front-flow-heading"><span className="front-kicker">OPERAÇÃO CONECTADA</span><h2>Um produto. Quatro canais.<br /><em>Um único saldo central.</em></h2><p>Conectores fictícios mostram como a sincronização de demonstração percorre o fluxo entre catálogo, pedidos e estoque.</p><a className="front-button-lime" href="/#painel">Abrir ambiente demonstrativo <ArrowRight size={16}/></a></div><div className="front-flow-visual"><div className="flow-core"><img src="/brand/jirau-logo.webp" alt="Jirau"/><b>ESTOQUE<br/>CENTRAL</b><span>{availableUnits ? availableUnits.toLocaleString('pt-BR') : '—'} un.</span></div><div className="flow-node flow-site"><Store/><b>Site próprio</b><small>pedidos e catálogo</small></div><div className="flow-node flow-market"><Layers3/><b>Marketplace</b><small>anúncios e saldo</small></div><div className="flow-node flow-whats"><Truck/><b>WhatsApp</b><small>vendas assistidas</small></div><div className="flow-node flow-social"><RefreshCw/><b>Social commerce</b><small>eventos simulados</small></div><span className="flow-line flow-line-a"/><span className="flow-line flow-line-b"/><span className="flow-line flow-line-c"/><span className="flow-line flow-line-d"/><span className="flow-node-alert"><CircleAlert size={16}/>{openAlerts} alertas de exemplo</span></div></section>
    </main>
    <footer className="front-footer"><a className="front-footer-logo" href="/"><img src="/brand/jirau-logo.webp" alt="Jirau"/></a><span>Centro demonstrativo de operações comerciais omnichannel.<br/>Canais simulados · dados fictícios · sem integrações pagas.</span><a href="/#painel">Acessar operações <ArrowUpRight size={15}/></a><b>Desenvolvido por LMX Soluções Digitais/Segundo Almeida</b></footer>
  </div>;
}
