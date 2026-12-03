# Publicar o Nós Dois na Railway

## 1. Projeto
1. Railway → New Project → Deploy from GitHub repo → `nos-dois`. O `railway.json` já define build, start (`npm run migrar && npm start`) e o healthcheck `/api/health`.
2. Add → Database → PostgreSQL.
3. No serviço do app → Settings → Volumes → montar em `/data`.
4. Settings → Networking → Generate Domain (HTTPS).

## 2. Variáveis do serviço
Gere as chaves uma vez no seu computador: `npx web-push generate-vapid-keys`.

| Variável | Valor |
|---|---|
| `DATABASE_URL` | referência `${{Postgres.DATABASE_URL}}` |
| `VAPID_PUBLIC_KEY` | chave pública gerada |
| `VAPID_PRIVATE_KEY` | chave privada gerada (nunca no repositório) |
| `VAPID_SUBJECT` | `mailto:` + seu e-mail |
| `DIR_COMPROVANTES` | `/data/comprovantes` |
| `PIX_FERNANDO` / `PIX_FERNANDA` | opcional: reserva da chave Pix. O normal é preencher em Ajustes → Chaves Pix (fica no banco e vale mais que a variável) |

Trocar as chaves VAPID depois invalida todas as inscrições: os dois precisam ligar os avisos de novo.

## 3. Conferir e gerar o código
1. `curl https://<domínio>/api/health` → `{"ok":true}`.
2. `railway run npm run codigo:novo` → mostra o código do casal **uma vez**. Entregue aos dois por canal privado (não pelo grupo).
3. Alternativa sem acesso ao banco: gere um código com `node -e` (16 bytes base64url), ponha só o SHA-256 dele em `CODIGO_HASH_INICIAL`; o `migrar` grava se ainda não houver casal. Depois troque em Ajustes → Gerar novo código se quiser.
4. Opcional, só para demonstração: `railway run npm run seed:demo` (dezembro e janeiro do Notion).

## 4. Checklist nos dois iPhones (iOS 16.4+)
- [ ] Safari → abrir o domínio → Compartilhar → Adicionar à Tela de Início.
- [ ] Abrir pelo ícone, escolher o perfil e colar o código (um como Fernando, outro como Fernanda).
- [ ] Ajustes → ligar "Avisos de pagamento" → permitir.
- [ ] "Enviar aviso de teste" chega no próprio celular.
- [ ] Fernando paga uma conta → o aviso chega no celular da Fernanda em até 10 s; tocar nele abre Contas do mês certo.
- [ ] O mesmo no sentido contrário.
- [ ] "Marcar acertado" pelo Fernando → a Fernanda recebe "Fernando acertou com você".

## Problemas comuns
- Aviso não chega no iPhone: o app precisa estar instalado na Tela de Início e os avisos ligados em Ajustes. Em Ajustes do iOS → Notificações → Nós Dois, confira se está permitido.
- Depois de "Gerar novo código", os avisos dos dois aparelhos são desligados de propósito: entre com o novo código e ligue de novo.
