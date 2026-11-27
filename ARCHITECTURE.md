# Jirau — divisão funcional e modelo operacional

## Objetivo

Centro demonstrativo de operações omnichannel. O mesmo catálogo e estoque alimentam anúncios simulados em site próprio, marketplace e atendimento social. Nenhum conector transmite dados para lojas ou serviços externos.

## Módulos de produto

1. **Visão Geral** — volume e valor de pedidos, disponibilidade, reservas, saúde dos conectores, alertas e eventos recentes. Gráficos e cartões em vez de grade tabular.
2. **Pedidos** — busca e filtros combináveis; cartões por status; detalhe lateral com canal, itens, reserva, origem e trilha de eventos; status central comparado ao status recebido no canal; cancelamento controlado.
3. **Produtos e Anúncios** — catálogo mestre por SKU, ficha de produto e imagem própria; cada anúncio é uma linha lógica `listing` ligada ao mesmo produto e a um canal, com preço e disponibilidade publicados próprios.
4. **Estoque** — saldo físico, reservado e disponível, ajuste demonstrativo e livro de movimentações; não permite saldo físico inferior ao que já está reservado.
5. **Canais** — conectores simulados com identidade, estado, última execução, contagem de anúncios e ação de sincronização.
6. **Alertas e Reconciliação** — divergências de preço, disponibilidade ou status do pedido; comparar catálogo e pedidos centrais com os canais; reconciliar, repetir ou dispensar com registro.
7. **Importação e Sincronizações** — upload CSV com prévia e validação, importação de catálogo/pedidos, execução simulada de eventos e histórico com detalhe de tentativas e falhas.
8. **Demonstração** — aviso permanente de simulação, download dos CSVs de exemplo e restauração do estado inicial.

## Entidades D1

- `channels`: canais demonstrativos e estado do conector.
- `products`: registro central, SKU único, preço de referência e imagem.
- `listings`: anúncio externo simulado; chave composta de canal + referência de anúncio; várias linhas para o mesmo produto/SKU.
- `inventory` e `inventory_movements`: saldo físico, reservado e disponível calculado; movimentos auditáveis.
- `orders` e `order_items`: pedido por canal + identificador externo único; `status` é o estado central e `channel_status` guarda o estado informado pelo canal; linhas preservam nome/SKU/preço recebidos.
- `channel_events`: evento original de venda, atualização ou cancelamento com chave idempotente e estado de processamento.
- `sync_jobs` e `sync_attempts`: trabalho de saída e cada tentativa, resposta e falha.
- `alerts`: divergência de catálogo, estoque, pedido ou sincronização com status aberta/resolvida/dispensada e forma de resolução.
- `demo_meta`: versão/estado da semente usada para restaurar a demonstração.

## Regras e transições

- Identidade externa de pedido: `(channel_id, external_order_id)`. Reimportar o mesmo evento ou pedido registra duplicidade no histórico e não gera outro pedido nem outra reserva.
- SKU é a identidade interna do produto. Cada `listing` referencia `product_id`, `channel_id` e seu próprio `external_listing_id`, `channel_price_cents` e `published_quantity`.
- `new`, `paid` e `processing` reservam unidades. `shipped` consome unidades físicas e libera a reserva. `cancelled` libera reserva uma única vez; um pedido enviado não pode ser cancelado por esse fluxo.
- Mudança de saldo central gera movimentação e trabalhos de atualização de disponibilidade para os anúncios. Falha simulada permanece visível no histórico e pode ser repetida.
- Uma divergência não altera silenciosamente o cadastro central; o painel permite reconciliar a listagem para a fonte central ou manter a exceção.
- Uma divergência de pedido mantém separados os estados central e do canal; a reconciliação cria uma tentativa simulada e só marca o alerta como resolvido após atualizar o estado do canal.
- A restauração substitui dados fictícios pelo conjunto inicial; é separada de exclusão de usuários ou dados de produção porque este case não contém dados reais.

## Limites do case

Site, marketplace, WhatsApp e seus identificadores são fictícios. Não existe autenticação OAuth, captura real de pedidos, publicação de preço/estoque, envio de mensagens ou cobrança. Uma versão conectada exigiria credenciais e escopos oficiais por canal, mapeamento validado, webhooks/polling conforme suporte, reconciliação e revisão de termos/limites do fornecedor.

## Direção visual

“Estrutura suspensa”: camadas gráficas deslocadas, vermelho urucum e lima elétrica sobre grafite/papel mineral, imagens de produto variadas e locais. Evitar telas em grade, planilhas, selo de marca SaaS genérico e ícones de carrinho. Rodapé obrigatório: **Desenvolvido por LMX Soluções Digitais/Segundo Almeida**.
