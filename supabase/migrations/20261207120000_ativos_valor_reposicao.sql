-- Fase 3 (dez/2026) — já aplicado no banco em 07/12/2026.
alter table public.ativos add column if not exists valor_reposicao numeric;
comment on column public.ativos.valor_reposicao is 'Quanto custaria comprar um equipamento novo equivalente (R$). Usado no indicador "trocar ou continuar consertando".';
