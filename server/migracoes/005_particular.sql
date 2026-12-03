-- Conta particular: só o dono vê e paga; fica fora das contas e do total do casal.
alter table conta add column particular boolean not null default false;
