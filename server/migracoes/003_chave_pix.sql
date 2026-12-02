-- Chave Pix de cada pessoa, editável no app (Ajustes). Vazia = null.
alter table pessoa add column chave_pix text null check (char_length(chave_pix) <= 140);
