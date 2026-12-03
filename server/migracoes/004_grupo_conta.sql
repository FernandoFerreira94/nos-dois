-- Conta dividida vira uma conta por pessoa (cada um paga a sua parte); grupo_id liga as partes da mesma conta.
alter table conta add column grupo_id uuid null;
create index conta_grupo on conta (grupo_id) where grupo_id is not null;
