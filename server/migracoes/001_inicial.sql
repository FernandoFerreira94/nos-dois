create table casal (
  id int primary key check (id = 1),
  codigo_hash text not null,
  criado_em timestamptz not null default now()
);

create table pessoa (
  id text primary key check (id in ('fernando', 'fernanda')),
  nome text not null
);
insert into pessoa (id, nome) values ('fernando', 'Fernando'), ('fernanda', 'Fernanda');

create table origem (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  dono text null references pessoa(id)
);
insert into origem (nome) values ('Nubank'), ('Mercado Pago'), ('Caixa'), ('Débito'), ('Pix');

create table categoria (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique
);
insert into categoria (nome) values
  ('Mercado'), ('Gasolina'), ('Viagem'), ('Casa'), ('Lazer'), ('Camping'), ('Empréstimo'), ('Assinaturas');

create table conta (
  id uuid primary key default gen_random_uuid(),
  mes char(7) not null check (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  descricao text not null check (length(descricao) between 1 and 80),
  valor_centavos int null check (valor_centavos >= 0),
  pagador_id text not null references pessoa(id),
  origem_id uuid null references origem(id),
  vencimento_dia smallint null check (vencimento_dia between 1 and 31),
  tipo text not null check (tipo in ('avulsa', 'fixa', 'parcelada')),
  parcela_atual smallint null,
  parcelas_total smallint null,
  divisao text not null check (divisao in ('nenhuma', '50_50', 'percentual', 'valor')),
  -- percentual: % do Fernando; valor: centavos do Fernando
  divisao_param int null,
  parte_fernando_centavos int not null,
  parte_fernanda_centavos int not null,
  origem_conta_id uuid null,
  criado_em timestamptz not null default now(),
  excluida_em timestamptz null,
  unique (origem_conta_id, mes),
  check (tipo <> 'parcelada' or (parcela_atual between 1 and parcelas_total and parcelas_total <= 99))
);
create index conta_mes on conta (mes) where excluida_em is null;

create table pagamento (
  id uuid primary key default gen_random_uuid(),
  conta_id uuid not null references conta(id) on delete cascade,
  valor_centavos int not null check (valor_centavos > 0),
  pago_em date not null,
  categoria_id uuid null references categoria(id),
  comprovante_id text null,
  registrado_por text not null references pessoa(id),
  criado_em timestamptz not null default now()
);
create index pagamento_conta on pagamento (conta_id);

create table acerto (
  id uuid primary key default gen_random_uuid(),
  mes char(7) not null unique,
  de_id text not null references pessoa(id),
  para_id text not null references pessoa(id),
  valor_centavos int not null check (valor_centavos > 0),
  acertado_em timestamptz not null default now()
);

create table mes_fechado (
  mes char(7) primary key,
  fechado_em timestamptz not null default now()
);

create table push_subscription (
  id uuid primary key default gen_random_uuid(),
  pessoa_id text not null references pessoa(id),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  criado_em timestamptz not null default now()
);
