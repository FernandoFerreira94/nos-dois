# Nós Dois — PWA de Contas do Casal: plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para executar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`).

**Objetivo:** PWA instalável para Fernando e Fernanda lançarem, pagarem, dividirem e acertarem as contas do mês. Quando um registra um pagamento, o celular do outro recebe um aviso (Web Push).

**Arquitetura:** um serviço Node (Hono) na Railway serve a API `/api/*` e os arquivos estáticos do PWA (Vite + React). O banco é Postgres da Railway, acessado com SQL puro (`postgres`, sem ORM). As regras de dinheiro ficam em funções puras compartilhadas entre o servidor e o app. O push usa VAPID (`web-push`) com o service worker do `vite-plugin-pwa` em modo `injectManifest`.

**Stack:** Node 22, TypeScript 5.9, Hono 4 + `@hono/node-server`, `postgres` 3, `web-push` 3, React 19, Vite 7, `vite-plugin-pwa`, Tailwind v4, componentes `@webcode` (registry shadcn), Vitest, Playwright + axe-core.

**Spec:** página do Notion "Nós Dois — PWA de Contas do Casal" (📁 Projetos Web), https://app.notion.com/p/429d66ddfe93811a8cc7d49e74a8bbfb, mais as pranchas v1 em `nos-dois/pranchas/` (layout) e o código delas em `nos-dois/pranchas-fonte/src/` (telas para portar).

## Restrições globais

- Só 2 pessoas fixas: `fernando` e `fernanda`. Não existe cadastro de usuário.
- Não há login com senha. O acesso é pelo **código do casal** (≥ 128 bits, 22+ caracteres base64url). O servidor guarda só o hash SHA-256 dele. O aparelho guarda o código e o perfil em `localStorage`.
- O perfil (Fernando/Fernanda) só identifica quem lançou o registro. Ele não dá nenhuma permissão.
- Toda rota `/api/*`, menos `/api/health` e `/api/push/chave`, exige `Authorization: Bearer <código>`. Além disso, há rate limit por IP e o tráfego é só HTTPS.
- Dinheiro é sempre em **centavos inteiros** (`*_centavos`). Nada de float. A formatação usa `pt-BR` e `BRL`.
- O mês é `AAAA-MM`. "Hoje" é calculado em `America/Sao_Paulo`.
- Origens iniciais: Nubank, Mercado Pago, Caixa, Débito, Pix (+ nova). Categorias iniciais: Mercado, Gasolina, Viagem, Casa, Lazer, Camping, Empréstimo, Assinaturas (+ nova).
- Divisão: `nenhuma | 50_50 | percentual | valor`. Repetição: `avulsa | fixa | parcelada` (parcela x/y).
- O comprovante é opcional: só imagem (jpeg, png, webp, heic), até 5 MB.
- Web Push no iPhone só funciona com o PWA instalado na tela inicial (iOS 16.4+). O pedido de permissão segue o padrão `permission-priming` do design system: só depois de um toque da pessoa, explicando o benefício, e o app funciona normalmente sem a permissão.
- Visual: tema **Grafite e brasa** (`nos-dois/tema/theme-nos-dois.json`, base clean-saas, abre no escuro). Fernando é `--chart-1` (azul) e Fernanda é `--chart-2` (laranja). A cor de pessoa sempre vem com o nome. Use só componentes `@webcode`. O que faltar entra numa lista para o repo do design system e não vira variante local.
- Mobile first em 390×844, alvo de toque ≥ 44px, contraste AA, `prefers-reduced-motion` respeitado e safe areas. Textos de interface em pt-BR.
- Fora do MVP (não fazer): colar mensagem do WhatsApp, lembrete de vencimento.

## Foco da revisão

1. **Inscrição de push vencida ou removida (HTTP 404/410 do serviço de push):** o pagamento é salvo mesmo assim, a inscrição é apagada e nada quebra. Teste na Tarefa 8.
2. **Conta sem valor (ex.: "Caixa" em janeiro):** pode ser paga informando um valor. Esse valor vira o valor da conta e o status passa a "pago". Teste na Tarefa 7.
3. **Fechar o mês duas vezes, ou com a última parcela (10/10):** não duplica nenhuma conta e não cria a parcela 11/10. Teste na Tarefa 9.
4. **Código trocado ou errado num aparelho já configurado:** a API responde 401, o app limpa a sessão e volta para "Quem é você?" sem perder nada no servidor. Testes nas Tarefas 5 e 11.
5. **Divisão com centavo ímpar (R$ 113,25 em 50/50):** a soma das partes é sempre igual ao valor, e o centavo extra fica com quem pagou. Teste na Tarefa 3.

---

## Estrutura de arquivos

```
nos-dois/
  package.json  tsconfig.json  vite.config.ts  vitest.config.ts  playwright.config.ts  components.json
  shared/
    tipos.ts          # Pessoa, Conta, Pagamento, Divisao, Repeticao, ResumoMes (servidor e app)
    dinheiro.ts       # regras puras: dividir, statusConta, acertoDoMes, totaisDoMes, mesSeguinte, brl
    aviso.ts          # textoDoAviso(): título/corpo do push (puro)
  server/
    index.ts          # app Hono: /api + estáticos + fallback SPA; exporta `criarApp(deps)`
    env.ts            # lê e valida variáveis de ambiente
    db.ts             # cliente `postgres`
    migrar.ts         # aplica server/migracoes/*.sql em ordem, registra em `_migracoes`
    migracoes/001_inicial.sql
    auth.ts           # middleware do código do casal + rate limit
    codigo.ts         # gerarCodigo(), hashCodigo(); CLI `npm run codigo:novo`
    push.ts           # avisarParceiro(): envia e limpa inscrições mortas
    comprovantes.ts   # validação e gravação no volume
    rotas/{meses,contas,pagamentos,acerto,push,casal,catalogo}.ts
    seed-demo.ts      # dados reais de dez/2026 e jan/2027 (opcional)
  web/
    index.html  main.tsx  app.tsx (roteador)  sw.ts
    lib/{sessao,api,push,navegacao}.ts
    telas/{quem-e-voce,inicio,contas,nova-conta,resumo,ajustes}.tsx  telas/pagar-sheet.tsx
    components/ui/*   # instalados via `npx shadcn add @webcode/...`
  tests/  (unit e integração, ao lado do que testam: *.test.ts)
  e2e/    (Playwright)
```

---

### Tarefa 1: Esqueleto do repositório e servidor de pé

**Arquivos:**
- Criar: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `server/index.ts`, `server/env.ts`, `web/index.html`, `web/main.tsx`, `.env.example`, `.gitignore`, `CLAUDE.md` (o modelo `docs/modelos/CLAUDE.md` do webcode-design, preenchido com tema `nos-dois` e blueprint `mobile-app`)
- Teste: `server/index.test.ts`

**Interfaces:**
- Produz: `criarApp(deps: { sql: Sql; enviarPush: EnviarPush; agora: () => Date; dirComprovantes: string }): Hono`. Toda rota usa `deps`, o que permite trocar banco, push e relógio nos testes.
- Produz: `lerEnv(): { DATABASE_URL: string; PORT: number; VAPID_PUBLIC_KEY: string; VAPID_PRIVATE_KEY: string; VAPID_SUBJECT: string; DIR_COMPROVANTES: string }`. Lança erro com o nome da variável que faltar.
- Scripts: `dev` (Vite + `tsx watch server/index.ts`), `build` (`vite build` → `dist/web`), `start` (`node --import tsx server/index.ts`), `test` (`vitest run`), `e2e`, `typecheck`, `migrar`, `codigo:novo`, `seed:demo`.

- [ ] **Passo 1: teste que falha.** `GET /api/health` responde 200 com `{ ok: true }`. `GET /qualquer/rota` sem `/api` responde 200 com o `index.html` (fallback de SPA).
- [ ] **Passo 2:** `npx vitest run server/index.test.ts` → FAIL (módulo não existe).
- [ ] **Passo 3:** implemente `criarApp` (Hono, `serveStatic` de `dist/web` com fallback para `index.html`) e `lerEnv`. O `main` de `server/index.ts` só sobe o `@hono/node-server` quando executado diretamente.
- [ ] **Passo 4:** `npx vitest run server/index.test.ts` → PASS. `npm run typecheck` → sem erros.
- [ ] **Passo 5:** commit `chore: esqueleto Vite + Hono`.

### Tarefa 2: Tema Grafite e brasa e componentes @webcode

**Arquivos:**
- Criar: `components.json` (com `"registries": { "@webcode": "https://webcode-design.vercel.app/r/{name}.json" }`), `web/estilos.css`, `web/components/ui/*`
- Copiar: `nos-dois/tema/theme-nos-dois.json` para a raiz
- Teste: `web/estilos.test.ts`

**Interfaces:**
- Produz: as variáveis `--chart-1` (Fernando) e `--chart-2` (Fernanda) e o atributo `data-wc-theme` no `<html>`.
- Componentes a instalar (os mesmos das pranchas): `npx shadcn@latest add ./theme-nos-dois.json @webcode/navigation-bar @webcode/tab-bar @webcode/card @webcode/number-ticker @webcode/progress @webcode/segmented-bar @webcode/list-group @webcode/swipe-actions @webcode/toggle-group @webcode/stat-card @webcode/badge @webcode/avatar @webcode/radio-group @webcode/field @webcode/input @webcode/input-currency @webcode/select-list @webcode/native-select @webcode/quantity-stepper @webcode/switch @webcode/slider @webcode/drawer @webcode/file-upload @webcode/bar-chart @webcode/copy-button @webcode/action-sheet @webcode/capsule-toast @webcode/install-prompt @webcode/notification-banner @webcode/pull-to-refresh`

- [ ] **Passo 1: teste que falha.** Ler `web/estilos.css` compilado pelo Vite: deve conter `--chart-1` e `--chart-2` nos dois modos e a fonte `-apple-system`.
- [ ] **Passo 2:** `npx vitest run web/estilos.test.ts` → FAIL.
- [ ] **Passo 3:** rode o comando de instalação acima. Em `web/estilos.css`: importe o tema e adicione `@custom-variant dark` como no `site/app/globals.css` do design system, mais as classes `.nd-press` (escala 0.97 no `:active`) e a view transition de push lateral de `pranchas-fonte/src/app.css`.
- [ ] **Passo 4:** teste → PASS. `npm run build` → sem erros.
- [ ] **Passo 5:** commit `feat: tema Grafite e brasa + componentes @webcode`.

### Tarefa 3: Regras de dinheiro (funções puras)

**Arquivos:**
- Criar: `shared/tipos.ts`, `shared/dinheiro.ts`, `shared/fixtures.ts` (exporta `DEZEMBRO: Conta[]` e `JANEIRO: Conta[]` com os dados reais do Notion; reaproveitados pelo `seedDemo` e pelos testes)
- Teste: `shared/dinheiro.test.ts`

**Interfaces:**
- Produz (`shared/tipos.ts`):
  - `type Pessoa = "fernando" | "fernanda"`
  - `type Divisao = { tipo: "nenhuma" } | { tipo: "50_50" } | { tipo: "percentual"; fernandoPct: number } | { tipo: "valor"; fernandoCentavos: number }`
  - `type Repeticao = { tipo: "avulsa" } | { tipo: "fixa" } | { tipo: "parcelada"; atual: number; total: number }`
  - `type Conta = { id: string; mes: string; descricao: string; valorCentavos: number | null; pagador: Pessoa; origemId: string | null; vencimentoDia: number | null; repeticao: Repeticao; divisao: Divisao; parteFernando: number; parteFernanda: number; pagamentos: Pagamento[] }`
  - `type Pagamento = { id: string; contaId: string; valorCentavos: number; pagoEm: string; categoriaId: string | null; comprovanteId: string | null; registradoPor: Pessoa }`
  - `type Acerto = { de: Pessoa; para: Pessoa; valorCentavos: number } | null`
- Produz (`shared/dinheiro.ts`):
  - `dividir(valor: number, divisao: Divisao, pagador: Pessoa): { fernando: number; fernanda: number }`
  - `statusConta(c: Conta): { status: "pendente" | "parcial" | "pago"; pagoCentavos: number; restanteCentavos: number | null }`
  - `totaisDoMes(contas: Conta[]): { total: number; pago: number; falta: number; fernando: number; fernanda: number }`
  - `acertoDoMes(contas: Conta[]): Acerto`
  - `mesSeguinte(mes: string): string`, `mesDe(data: Date): string` (fuso America/Sao_Paulo)
  - `brl(centavos: number): string`

- [ ] **Passo 1: testes que falham**, com os dados reais do Notion:
  - `dividir(11324, {tipo:"50_50"}, "fernanda")` → `{ fernando: 5662, fernanda: 5662 }`
  - `dividir(11325, {tipo:"50_50"}, "fernanda")` → `{ fernando: 5662, fernanda: 5663 }` (o centavo extra fica com quem pagou)
  - `dividir(10000, {tipo:"percentual", fernandoPct:30}, "fernando")` → `{ fernando: 3000, fernanda: 7000 }`
  - `dividir(6700, {tipo:"nenhuma"}, "fernando")` → `{ fernando: 6700, fernanda: 0 }`
  - `dividir(5000, {tipo:"valor", fernandoCentavos: 9000}, "fernanda")` → erro `"parte maior que o valor"`
  - `totaisDoMes(dezembro)` → `{ total: 73724, pago: 17024, falta: 56700, fernando: 12400, fernanda: 61324 }`
  - `totaisDoMes(janeiro).total` → `89713` (Caixa sem valor conta como 0)
  - `acertoDoMes(dezembro)` → `{ de: "fernando", para: "fernanda", valorCentavos: 5662 }`
  - `acertoDoMes(janeiro)` → `null`
  - `statusConta` com 3000 pagos de 6700 → `{ status: "parcial", pagoCentavos: 3000, restanteCentavos: 3700 }`
  - `mesSeguinte("2026-12")` → `"2027-01"`
  - `brl(73724)` → `"R$ 737,24"` (compare com ` ` normalizado)
- [ ] **Passo 2:** `npx vitest run shared/dinheiro.test.ts` → FAIL.
- [ ] **Passo 3:** implemente. O acerto usa o que **foi pago**: para cada pagamento de uma conta dividida, o outro deve `round(pagamento × parteDoOutro / valorDaConta)`. O resultado é a soma líquida entre os dois. Saldo 0 → `null`.
- [ ] **Passo 4:** teste → PASS.
- [ ] **Passo 5:** commit `feat: regras de divisão, status e acerto`.

### Tarefa 4: Banco, migração e dados iniciais

**Arquivos:**
- Criar: `server/db.ts`, `server/migrar.ts`, `server/migracoes/001_inicial.sql`, `server/seed-demo.ts`
- Teste: `server/migrar.test.ts` (usa `DATABASE_URL_TESTE`; os testes de integração rodam num schema descartável por arquivo)

**Interfaces:**
- Produz: as tabelas do Notion (seção 8), com nomes em snake_case:
  - `casal(id int primary key check (id = 1), codigo_hash text not null, criado_em timestamptz)`
  - `pessoa(id text primary key check (id in ('fernando','fernanda')), nome text)`
  - `origem(id uuid, nome text unique, dono text null references pessoa)` e `categoria(id uuid, nome text unique)`
  - `conta(id uuid, mes char(7), descricao text, valor_centavos int null check (>= 0), pagador_id, origem_id null, vencimento_dia smallint null check (1..31), tipo text check in ('avulsa','fixa','parcelada'), parcela_atual smallint null, parcelas_total smallint null, divisao text check in ('nenhuma','50_50','percentual','valor'), parte_fernando_centavos int, parte_fernanda_centavos int, origem_conta_id uuid null, excluida_em timestamptz null)`, com `unique (origem_conta_id, mes)`
  - `pagamento(id uuid, conta_id, valor_centavos int check (> 0), pago_em date, categoria_id null, comprovante_id text null, registrado_por)`
  - `acerto(id uuid, mes char(7) unique, de_id, para_id, valor_centavos int, acertado_em timestamptz)`
  - `mes_fechado(mes char(7) primary key, fechado_em timestamptz)`
  - `push_subscription(id uuid, pessoa_id, endpoint text unique, p256dh text, auth text, criado_em)`
- Produz: `migrar(sql: Sql): Promise<string[]>`, que devolve as migrações aplicadas. `seedDemo(sql)` insere `DEZEMBRO` e `JANEIRO` de `shared/fixtures.ts`.

- [ ] **Passo 1: testes que falham.** `migrar` aplicado duas vezes devolve `["001_inicial"]` e depois `[]`. Depois da migração existem 2 pessoas, 5 origens e 8 categorias.
- [ ] **Passo 2:** `npx vitest run server/migrar.test.ts` → FAIL.
- [ ] **Passo 3:** implemente a migração (com os inserts iniciais) e o runner com a tabela `_migracoes`, tudo dentro de uma transação.
- [ ] **Passo 4:** teste → PASS.
- [ ] **Passo 5:** commit `feat: schema inicial`.

### Tarefa 5: Código do casal, autenticação e rate limit

**Arquivos:**
- Criar: `server/codigo.ts`, `server/auth.ts`, `server/rotas/casal.ts`
- Teste: `server/auth.test.ts`

**Interfaces:**
- Produz: `gerarCodigo(): string` (16 bytes de `crypto.randomBytes`, em base64url, 22 caracteres), `hashCodigo(c: string): string` (sha256 em hex) e `exigirCodigo(sql): MiddlewareHandler`. O middleware compara com `timingSafeEqual` e põe `c.set("pessoa", header X-Pessoa)` quando o header é `fernando|fernanda`; senão responde 400.
- Produz: `POST /api/casal/entrar` → `{ ok: true }` (só valida o código). `POST /api/casal/novo-codigo` → `{ codigo }`: grava o novo hash e apaga todas as `push_subscription`.
- CLI: `npm run codigo:novo` imprime o código uma única vez e faz upsert de `casal(id=1)`.
- Rate limit: um `Map` em memória por IP. **10 falhas em 15 min → 429** com `Retry-After`. O contador zera quando o código está certo.

- [ ] **Passo 1: testes que falham.**
  - Sem header → 401
  - Código errado → 401
  - Código certo e `X-Pessoa: fernando` → 200
  - 11ª falha do mesmo IP → 429
  - Depois de `novo-codigo`, o código antigo → 401 e `select count(*) from push_subscription` → 0
- [ ] **Passo 2:** `npx vitest run server/auth.test.ts` → FAIL.
- [ ] **Passo 3:** implemente.
- [ ] **Passo 4:** teste → PASS.
- [ ] **Passo 5:** commit `feat: acesso pelo código do casal`.

### Tarefa 6: API de meses e contas

**Arquivos:**
- Criar: `server/rotas/meses.ts`, `server/rotas/contas.ts`, `server/rotas/catalogo.ts`
- Teste: `server/contas.test.ts`

**Interfaces:**
- Consome: `dividir`, `totaisDoMes`, `acertoDoMes`, `statusConta` (Tarefa 3) e `exigirCodigo` (Tarefa 5).
- Produz:
  - `GET /api/meses/:mes` → `ResumoMes = { mes; fechado: boolean; contas: (Conta & ReturnType<typeof statusConta>)[]; totais; acerto: Acerto; acertado: boolean; parceiroComAvisos: boolean; porCategoria: { categoria: string; centavos: number }[] }`. `parceiroComAvisos` indica se a outra pessoa (pelo `X-Pessoa`) tem alguma `push_subscription`. Quem não tem categoria entra em `"Sem categoria"`.
  - `POST /api/contas` com o corpo `NovaConta = Omit<Conta, "id"|"pagamentos"|"parteFernando"|"parteFernanda">` → `Conta`. O servidor calcula as partes com `dividir` e nunca confia nas partes que vierem do cliente.
  - `PATCH /api/contas/:id` (mesmos campos, parciais) e `DELETE /api/contas/:id` (exclusão lógica em `excluida_em`, que permite desfazer). `POST /api/contas/:id/restaurar` desfaz.
  - `GET /api/catalogo` → `{ origens, categorias }`. `POST /api/origens` e `POST /api/categorias` com `{ nome }` → 201, ou 409 se o nome repetir.
  - Mês fechado → `POST/PATCH/DELETE` de conta desse mês → 409 `"mês fechado"`.
  - Validação: `valorCentavos` inteiro ≥ 0 ou null; `vencimentoDia` entre 1 e 31; `parcelada` exige `1 ≤ atual ≤ total ≤ 99`. Erro → 422 com `{ campo, mensagem }` em pt-BR.

- [ ] **Passo 1: testes que falham.**
  - Com `seedDemo`: `GET /api/meses/2026-12` → `totais.total = 73724` e `acerto.valorCentavos = 5662`.
  - `POST` Viagem 11325 em 50/50 paga pela Fernanda → `parteFernando 5662, parteFernanda 5663`.
  - `vencimentoDia: 32` → 422 com `campo: "vencimentoDia"`.
  - `DELETE` + `restaurar` → a conta volta.
  - Conta em mês fechado → 409.
- [ ] **Passo 2:** `npx vitest run server/contas.test.ts` → FAIL.
- [ ] **Passo 3:** implemente. Valide os corpos à mão (sem biblioteca), com uma função `validarNovaConta(body): NovaConta | ErroCampo` em `server/rotas/contas.ts`.
- [ ] **Passo 4:** teste → PASS.
- [ ] **Passo 5:** commit `feat: API de contas e meses`.

### Tarefa 7: Pagamentos e comprovante

**Arquivos:**
- Criar: `server/rotas/pagamentos.ts`, `server/comprovantes.ts`
- Teste: `server/pagamentos.test.ts`

**Interfaces:**
- Produz:
  - `POST /api/comprovantes` (multipart, campo `arquivo`) → `{ id }`. Aceita só jpeg/png/webp/heic, conferindo os bytes iniciais e não só o MIME. Mais de 5 MB → 413. Grava em `${DIR_COMPROVANTES}/<uuid>.<ext>`.
  - `GET /api/comprovantes/:id` → a imagem (com auth; o app busca como blob).
  - `POST /api/contas/:id/pagamentos` com `{ valorCentavos, pagoEm, categoriaId?, comprovanteId? }` → `{ pagamento, status }`. `registradoPor` vem do `X-Pessoa`.
  - `DELETE /api/pagamentos/:id` (desfazer).
  - Depois de gravar, a rota chama `avisarParceiro` (Tarefa 8) **sem esperar** e com `catch`, para que o aviso nunca atrase nem derrube a resposta.
- Regras: um pagamento maior que o restante → 422 `"maior que o que falta"`. Numa conta com `valor_centavos` nulo, o primeiro pagamento define o valor da conta e recalcula as partes.

- [ ] **Passo 1: testes que falham.**
  - Pagar 3000 de Nubank 6700 → `status.status = "parcial"` e `restanteCentavos = 3700`.
  - Pagar mais 3700 → `"pago"`.
  - Pagar 1 centavo a mais → 422.
  - Pagar 5000 na "Caixa" (sem valor) → `valorCentavos` da conta passa a 5000 e o status é `"pago"`.
  - Arquivo `.pdf` renomeado para `.png` → 415.
  - 6 MB → 413.
- [ ] **Passo 2:** `npx vitest run server/pagamentos.test.ts` → FAIL.
- [ ] **Passo 3:** implemente, com a gravação do pagamento e o recálculo dentro de `sql.begin`.
- [ ] **Passo 4:** teste → PASS.
- [ ] **Passo 5:** commit `feat: pagamentos parciais e comprovante`.

### Tarefa 8: Push entre o casal (servidor)

**Arquivos:**
- Criar: `shared/aviso.ts`, `server/push.ts`, `server/rotas/push.ts`
- Teste: `shared/aviso.test.ts`, `server/push.test.ts`

**Interfaces:**
- Produz: `type EnviarPush = (sub: { endpoint: string; keys: { p256dh: string; auth: string } }, payload: string) => Promise<{ statusCode: number }>`. Em produção é `webpush.sendNotification` com VAPID; nos testes, um fake que grava as chamadas.
- Produz: `textoDoAviso(e: EventoAviso): { titulo: string; corpo: string; url: string; tag: string }` com `EventoAviso = { tipo: "pagamento"; quem: Pessoa; conta: string; valor: number; restante: number | null; mes: string } | { tipo: "acerto"; de: Pessoa; para: Pessoa; valor: number; mes: string }`.
- Produz: `avisarParceiro(sql, enviar, quem: Pessoa, e: EventoAviso): Promise<{ enviados: number; removidos: number }>`. Envia para **todas as inscrições da outra pessoa** e nunca para quem registrou. Apaga a inscrição quando o serviço responde 404 ou 410.
- Rotas: `GET /api/push/chave` → `{ chave: VAPID_PUBLIC_KEY }` (pública). `POST /api/push/inscricao` com `PushSubscriptionJSON` → 201 (upsert por `endpoint`, ligado ao `X-Pessoa`). `DELETE /api/push/inscricao` com `{ endpoint }` → 204. `POST /api/push/teste` manda um aviso para **a própria pessoa** (botão "Enviar teste" em Ajustes).
- Payload JSON: `{ titulo, corpo, url, tag }`, com `TTL` de 24 h e `urgency: "normal"`.

- [ ] **Passo 1: testes que falham.**
  - `textoDoAviso({tipo:"pagamento", quem:"fernando", conta:"Nubank", valor:6700, restante:0, mes:"2026-12"})` → `{ titulo: "Fernando pagou Nubank", corpo: "R$ 67,00 · dezembro", url: "/contas?mes=2026-12", tag: "pagamento-2026-12-Nubank" }`
  - Pagamento parcial (`valor 3000, restante 3700`) → `corpo: "R$ 30,00 · faltam R$ 37,00"`
  - Acerto → `{ titulo: "Fernando acertou com você", corpo: "R$ 56,62 de dezembro" }`
  - `avisarParceiro` com 2 inscrições da Fernanda e 1 do Fernando, registrado por Fernando → o fake é chamado 2 vezes, só com endpoints da Fernanda.
  - Fake respondendo 410 para uma inscrição → `removidos: 1` e a linha some do banco.
  - Fake lançando erro de rede → `avisarParceiro` não rejeita e o pagamento continua gravado (teste junto da rota da Tarefa 7).
- [ ] **Passo 2:** `npx vitest run shared/aviso.test.ts server/push.test.ts` → FAIL.
- [ ] **Passo 3:** implemente e ligue `avisarParceiro` na rota de pagamento (Tarefa 7) e na de acerto (Tarefa 9).
- [ ] **Passo 4:** teste → PASS.
- [ ] **Passo 5:** commit `feat: aviso por push para o parceiro`.

### Tarefa 9: Acerto e fechar mês

**Arquivos:**
- Criar: `server/rotas/acerto.ts`, e adicionar `POST /api/meses/:mes/fechar` em `server/rotas/meses.ts`
- Teste: `server/fechar.test.ts`

**Interfaces:**
- Produz: `POST /api/meses/:mes/acerto` → grava `acerto` com o valor de `acertoDoMes` e manda o aviso `{tipo:"acerto"}`. Repetir → 409. Sem acerto devido → 422.
- Produz: `POST /api/meses/:mes/fechar` → `{ copiadas: number; mesSeguinte: string }`. Copia as contas `fixa` (mesmos dados, sem pagamentos) e as `parcelada` com `atual < total` (com `atual + 1`) para `mesSeguinte`, preenchendo `origem_conta_id`. Grava `mes_fechado`. Tudo numa transação.
- Usa `on conflict (origem_conta_id, mes) do nothing` para ser idempotente.

- [ ] **Passo 1: testes que falham.**
  - Dezembro com Empréstimo `parcelada 3/10` + Nubank `fixa` → `fechar` → `{ copiadas: 2, mesSeguinte: "2027-01" }`, e o Empréstimo de janeiro tem `parcela_atual = 4`.
  - Fechar de novo → `{ copiadas: 0 }`.
  - Parcela `10/10` → não é copiada.
  - `acerto` em dezembro → 201, e o fake de push recebe 1 chamada para a Fernanda.
  - `acerto` de novo → 409.
- [ ] **Passo 2:** `npx vitest run server/fechar.test.ts` → FAIL.
- [ ] **Passo 3:** implemente.
- [ ] **Passo 4:** teste → PASS.
- [ ] **Passo 5:** commit `feat: acerto e fechar mês`.

### Tarefa 10: PWA (manifest, service worker e recebimento do push)

**Arquivos:**
- Modificar: `vite.config.ts` (`VitePWA({ strategies: "injectManifest", srcDir: "web", filename: "sw.ts", manifest: {...} })`)
- Criar: `web/sw.ts`, `web/public/icones/*` (192, 512, maskable, apple-touch-icon 180)
- Teste: `web/sw.test.ts` (lógica pura extraída) e `e2e/pwa.spec.ts`

**Interfaces:**
- Manifest: `name: "Nós Dois"`, `short_name: "Nós Dois"`, `display: "standalone"`, `start_url: "/"`, `lang: "pt-BR"`, `background_color` e `theme_color` = o `bg` escuro do tema (`#0f1013`). No `index.html`: `viewport-fit=cover`, `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style=black-translucent`.
- `sw.ts`: faz o precache do shell (`self.__WB_MANIFEST`) e não guarda nenhuma resposta de `/api` em cache. No evento `push`: `showNotification(titulo, { body: corpo, tag, data: { url }, icon, badge })`. No `notificationclick`: foca uma janela já aberta e navega para `url`, ou abre uma nova.
- Produz: `lerAviso(data: string | null): { titulo; corpo; url; tag }`. Se o JSON vier inválido, devolve `{ titulo: "Nós Dois", corpo: "Nova atualização nas contas", url: "/", tag: "geral" }`.

- [ ] **Passo 1: testes que falham.** `lerAviso("{x")` devolve o fallback. O `e2e/pwa.spec.ts` confere, no build, que o `manifest.webmanifest` tem `display: "standalone"` e que `navigator.serviceWorker.ready` resolve.
- [ ] **Passo 2:** `npx vitest run web/sw.test.ts` → FAIL.
- [ ] **Passo 3:** implemente.
- [ ] **Passo 4:** `npx vitest run web/sw.test.ts && npm run build && npx playwright test e2e/pwa.spec.ts` → PASS.
- [ ] **Passo 5:** commit `feat: PWA instalável com push`.

### Tarefa 11: Sessão, "Quem é você?" e Ajustes (com avisos)

**Arquivos:**
- Criar: `web/lib/sessao.ts`, `web/lib/api.ts`, `web/lib/push.ts`, `web/lib/navegacao.ts`, `web/app.tsx`, `web/telas/quem-e-voce.tsx`, `web/telas/ajustes.tsx`
- Teste: `web/lib/api.test.ts`, `e2e/entrar.spec.ts`

**Interfaces:**
- Produz: `lerSessao(): { codigo: string; pessoa: Pessoa } | null`, `salvarSessao(s)`, `sair()` (sobre `localStorage`, com try/catch).
- Produz: `api<T>(caminho: string, init?: RequestInit): Promise<T>`. Envia `Authorization` e `X-Pessoa`. Com 401, chama `sair()` e navega para `/entrar`. Os erros 422/409 viram `ErroApi { status; campo?; mensagem }`.
- Produz: `estadoAvisos(): "sem-suporte" | "precisa-instalar" | "perguntar" | "ativo" | "negado"`. Retorna `precisa-instalar` no iOS quando `!matchMedia("(display-mode: standalone)").matches`. Também `ativarAvisos(): Promise<estado>` (pede a permissão, faz `pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })` e chama `POST /api/push/inscricao`) e `desativarAvisos()`.
- Produz: o roteador `navegar(rota: string)` com a History API, as rotas `/entrar, /, /contas, /nova, /resumo, /ajustes` e `document.startViewTransition` quando existir (push lateral; com movimento reduzido, só um fade).
- Tela Ajustes (ListGroup):
  - "Avisos de pagamento": um Switch que segue o padrão `permission-priming`. Antes de ligar, explica: "Receba um aviso no celular quando {parceiro} pagar uma conta." No estado `precisa-instalar` mostra o passo a passo "Compartilhar → Adicionar à Tela de Início" (com o `install-prompt` do design system no Android).
  - "Enviar aviso de teste".
  - "Trocar aparelho / sair".
  - "Gerar novo código": usa ActionSheet destrutivo e mostra o código novo uma vez, com CopyButton.

- [ ] **Passo 1: testes que falham.** No `api.test.ts`, um `fetch` falso que responde 401 faz `lerSessao()` virar `null`. No `e2e/entrar.spec.ts`: entrar com o código certo leva ao Início, e o código errado mostra "Código não confere. Confira com {parceiro}." no `FieldError`.
- [ ] **Passo 2:** os testes → FAIL.
- [ ] **Passo 3:** implemente. Porte o layout de `pranchas-fonte/src/screens/quem-e-voce.tsx`.
- [ ] **Passo 4:** testes → PASS.
- [ ] **Passo 5:** commit `feat: entrada pelo código e ajustes de avisos`.

### Tarefa 12: Telas Início, Contas, Nova conta, Pagar e Resumo ligadas à API

**Arquivos:**
- Criar: `web/telas/{inicio,contas,nova-conta,pagar-sheet,resumo}.tsx`, `web/lib/use-mes.ts`
- Teste: `e2e/fluxos.spec.ts` (contra o servidor com `seed:demo` e o push fake via `PUSH_FAKE=1`)

**Interfaces:**
- Consome: `api` (Tarefa 11), as rotas das Tarefas 6, 7 e 9, e `brl`, `dividir` e `statusConta` (Tarefa 3, para a prévia da divisão na tela, que é a mesma regra do servidor).
- Produz: `useMes(): { mes: string; resumo: ResumoMes | undefined; carregando: boolean; erro?: ErroApi; irPara(mes: string): void; recarregar(): void }`. O mês fica na URL (`?mes=2026-12`) e o padrão é `mesDe(new Date())`.
- Porte as telas de `pranchas-fonte/src/screens/*` trocando o mock por `useMes()`. Mudanças em relação às pranchas:
  - O status "parcial" ganha um Badge `warning` com "Falta R$ x".
  - Excluir mostra um CapsuleToast com "Desfazer", que chama `restaurar`.
  - Copiar Pix usa a variável `PIX_FERNANDO` / `PIX_FERNANDA` vinda do `GET /api/catalogo`. **A chave Pix de cada um não está no Notion: peça ao Fernando antes de publicar.**
  - Os estados de carregando (skeleton com o mesmo layout), erro com "Tentar de novo" e sem internet usam o `notification-banner`.
  - Mês vazio em Contas mostra o estado vazio com "Adicionar conta".
  - Pull-to-refresh (`@webcode/pull-to-refresh`) em Início, Contas e Resumo chama `recarregar()`.
  - Resumo busca também `GET /api/meses/<mês anterior>` para a comparação entre meses (barras por pessoa e a variação em %).
- Depois de confirmar o pagamento: CapsuleToast com "{conta} marcada como paga" e "{parceiro} recebe um aviso" (só quando `resumo.parceiroComAvisos`).

- [ ] **Passo 1: testes que falham** em `e2e/fluxos.spec.ts`:
  - O Início de dezembro mostra "R$ 737,24", "Pago R$ 170,24" e "Fernando deve para Fernanda R$ 56,62".
  - Trocar para janeiro mostra "R$ 897,13".
  - Nova conta "Mercado" de R$ 50,00 em 50/50, paga pelo Fernando → aparece em Contas com "Pendente".
  - Pagar R$ 30,00 do Nubank → "Falta R$ 37,00", e o push fake recebe o título "Fernando pagou Nubank".
  - Fechar dezembro → o Empréstimo aparece em janeiro com a parcela avançada.
  - axe sem violações WCAG 2.2 AA em claro e escuro nas 6 telas.
  - Nada transborda na horizontal em 390px.
- [ ] **Passo 2:** `npx playwright test e2e/fluxos.spec.ts --trace off` → FAIL.
- [ ] **Passo 3:** implemente.
- [ ] **Passo 4:** os testes → PASS.
- [ ] **Passo 5:** commit `feat: telas do app ligadas à API`.

### Tarefa 13: Publicar na Railway e testar o push entre os dois iPhones

**Arquivos:**
- Criar: `railway.json` (build `npm ci && npm run build`, start `npm run migrar && npm start`, healthcheck `/api/health`), `docs/publicar.md`

**Interfaces:**
- Na Railway: 1 serviço (do repositório GitHub), Postgres, um Volume montado em `/data` com `DIR_COMPROVANTES=/data/comprovantes`, e as variáveis `VAPID_*` (de `npx web-push generate-vapid-keys`; `VAPID_SUBJECT=mailto:` do Fernando) e `DATABASE_URL` (referência ao Postgres). Domínio gerado pela Railway (HTTPS).

- [ ] **Passo 1:** faça o deploy e confira que `curl https://<domínio>/api/health` devolve `{"ok":true}`.
- [ ] **Passo 2:** rode `railway run npm run codigo:novo` e entregue o código aos dois por um canal privado (não pelo WhatsApp do grupo).
- [ ] **Passo 3:** checklist manual em `docs/publicar.md`:
  - Instalar nos dois iPhones (Safari → Compartilhar → Adicionar à Tela de Início).
  - Entrar como cada um.
  - Ajustes → Avisos ligados.
  - "Enviar aviso de teste" chega.
  - Fernando paga uma conta → a notificação chega no celular da Fernanda em até 10 s, e tocar nela abre Contas do mês certo.
  - O mesmo no sentido contrário.
- [ ] **Passo 4:** commit `chore: deploy na Railway`.

---

## Decisões em aberto (não bloqueiam as Tarefas 1 a 11)

- **Chave Pix** de cada um para o "Copiar Pix" (Tarefa 12).
- **Laranja da Fernanda × brasa do botão:** em Grafite e brasa os dois são laranjas. Hoje o nome sempre acompanha a cor, então a leitura não quebra. Se incomodar nas telas reais, mude o `--chart-2` para âmbar (mais amarelo) no `theme-nos-dois.json`, sem mexer em mais nada.
