# JIRAU

Portal demonstrativo de operações omnichannel. Reúne catálogo, anúncios, pedidos e estoque em uma vitrine pública e em um painel operacional responsivo.

## Arquitetura

- **Netlify:** entrega a aplicação React/Vite no endereço `jirau.netlify.app`.
- **Cloudflare Workers:** executa a API compartilhada pela vitrine e pelo painel. O Netlify encaminha as rotas `/api/*` ao Worker.
- **Cloudflare D1:** guarda produtos, anúncios por canal, pedidos, estoque, movimentações e eventos de sincronização.
- **GitHub:** repositório público `Salmeida-webdev/JIRAU`.

As rotas de proxy e a política CSP ficam em `netlify.toml`. A política permite scripts da própria aplicação e bloqueia scripts inline injetados pela hospedagem, sem alterar os arquivos do projeto.

## Desenvolvimento local

Requisitos: Node.js 22 ou superior e npm.

```bash
npm install
npm run db:migrate:local
npm run dev
```

O Vite serve a interface e a API usa o Worker local. A demonstração preenche os dados de exemplo na primeira abertura.

## Publicação

O deploy da interface usa o comando `npm run build` e publica `dist/client`. O Worker de API usa `wrangler.api.jsonc` e o banco D1 já configurado para este projeto:

```bash
npm run build:api
npm run deploy:api
```

Para aplicar as migrações remotas, use a conta Cloudflare autorizada para o projeto:

```bash
npx wrangler d1 migrations apply jirau-omnichannel --remote --config wrangler.api.jsonc
```

Não coloque tokens Cloudflare ou segredos de integração no repositório. O D1 contém dados demonstrativos; vendas e anúncios não se conectam a serviços externos.

## Fluxos disponíveis

- Canais de venda simulados: loja própria, marketplace, WhatsApp comercial e social commerce.
- Catálogo central com 24 produtos de demonstração, cada um com imagem própria e anúncios separados por canal.
- Pedidos agrupados por canal e identificador externo, com reserva e liberação de estoque.
- Eventos idempotentes, trilha de alterações, sincronizações e tentativas registradas.
- Importação CSV de catálogo ou pedidos, com prévia e validação por linha.
- Alertas de divergência, reconciliação, repetição de falhas e restauração do estado inicial.
- Estado do pedido separado por origem: o painel guarda o status central e o status informado pelo canal, alerta quando divergem e registra a tentativa de alinhamento.

## Demonstração e integrações

Todos os canais, pedidos e falhas são fictícios. Os conectores apenas simulam leitura e envio de dados dentro da aplicação. Não há chamadas para marketplaces, WhatsApp, lojas, provedores pagos ou APIs externas.

Uma integração real exigiria credenciais e permissões por canal, webhooks ou rotinas de sincronização, tratamento de limites e falhas de cada API, além de regras comerciais e operacionais específicas. Nenhum desses acessos está configurado neste projeto.

## Identidade

O logotipo e os oito retratos de produto foram criados para o JIRAU e estão em `public/brand/` e `public/products/`. O rodapé identifica **LMX Soluções Digitais/Segundo Almeida**.
