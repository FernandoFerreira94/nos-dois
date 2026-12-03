-- Conta criada sem valor ("Caixa"): o pagamento define o valor do mês, mas a cópia do mês seguinte volta sem valor.
alter table conta add column valor_variavel boolean not null default false;
update conta set valor_variavel = true where valor_centavos is null;
-- Um mês pode ter mais de um acerto (pagamentos divididos depois do primeiro acerto).
alter table acerto drop constraint acerto_mes_key;
create index acerto_mes on acerto (mes);
