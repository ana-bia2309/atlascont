-- Nomes de tipos de atividade, tipos de gasto e regras de SLA eram únicos no
-- sistema inteiro: uma empresa nova não conseguia criar "Inspeção" se outra já
-- tivesse. Agora a regra vale dentro de cada empresa.
alter table public.tipos_atividade drop constraint if exists tipos_atividade_nome_key;
alter table public.tipos_atividade add constraint tipos_atividade_company_nome_key unique (company_id, nome);
alter table public.tipos_gasto drop constraint if exists tipos_gasto_nome_key;
alter table public.tipos_gasto add constraint tipos_gasto_company_nome_key unique (company_id, nome);
alter table public.sla_definicoes drop constraint if exists sla_definicoes_tipo_servico_prioridade_key;
alter table public.sla_definicoes add constraint sla_definicoes_company_tipo_prioridade_key unique (company_id, tipo_servico, prioridade);
