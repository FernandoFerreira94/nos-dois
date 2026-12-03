-- Quem criou a conta (pode apontar uma conta para a outra pessoa pagar). Contas antigas: desconhecido (null).
alter table conta add column criado_por text null references pessoa(id);
