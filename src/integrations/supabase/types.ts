export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      activity_logs: {
        Row: {
          action_type: string
          company_id: string | null
          created_at: string
          description: string | null
          device: string | null
          id: string
          ip: string | null
          module: string | null
          new_value: Json | null
          old_value: Json | null
          user_id: string | null
          user_name: string | null
        }
        Insert: {
          action_type: string
          company_id?: string | null
          created_at?: string
          description?: string | null
          device?: string | null
          id?: string
          ip?: string | null
          module?: string | null
          new_value?: Json | null
          old_value?: Json | null
          user_id?: string | null
          user_name?: string | null
        }
        Update: {
          action_type?: string
          company_id?: string | null
          created_at?: string
          description?: string | null
          device?: string | null
          id?: string
          ip?: string | null
          module?: string | null
          new_value?: Json | null
          old_value?: Json | null
          user_id?: string | null
          user_name?: string | null
        }
        Relationships: []
      }
      agenda_eventos: {
        Row: {
          company_id: string | null
          concluido: boolean | null
          cor: string | null
          created_at: string | null
          data_fim: string | null
          data_inicio: string
          descricao: string | null
          dia_inteiro: boolean | null
          id: string
          prioridade: string | null
          tipo: string | null
          titulo: string
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          company_id?: string | null
          concluido?: boolean | null
          cor?: string | null
          created_at?: string | null
          data_fim?: string | null
          data_inicio: string
          descricao?: string | null
          dia_inteiro?: boolean | null
          id?: string
          prioridade?: string | null
          tipo?: string | null
          titulo: string
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          company_id?: string | null
          concluido?: boolean | null
          cor?: string | null
          created_at?: string | null
          data_fim?: string | null
          data_inicio?: string
          descricao?: string | null
          dia_inteiro?: boolean | null
          id?: string
          prioridade?: string | null
          tipo?: string | null
          titulo?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      agenda_links: {
        Row: {
          company_id: string
          created_at: string
          escopo: string
          id: string
          token: string
          ultimo_acesso: string | null
          user_id: string
        }
        Insert: {
          company_id: string
          created_at?: string
          escopo: string
          id?: string
          token: string
          ultimo_acesso?: string | null
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          escopo?: string
          id?: string
          token?: string
          ultimo_acesso?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_links_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      anexos_os: {
        Row: {
          bucket_name: string
          company_id: string | null
          created_at: string | null
          file_path: string | null
          id: string
          nome_arquivo: string
          os_id: string
          tamanho_arquivo: number | null
          tipo_arquivo: string | null
          url_arquivo: string
        }
        Insert: {
          bucket_name?: string
          company_id?: string | null
          created_at?: string | null
          file_path?: string | null
          id?: string
          nome_arquivo: string
          os_id: string
          tamanho_arquivo?: number | null
          tipo_arquivo?: string | null
          url_arquivo: string
        }
        Update: {
          bucket_name?: string
          company_id?: string | null
          created_at?: string | null
          file_path?: string | null
          id?: string
          nome_arquivo?: string
          os_id?: string
          tamanho_arquivo?: number | null
          tipo_arquivo?: string | null
          url_arquivo?: string
        }
        Relationships: [
          {
            foreignKeyName: "anexos_os_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
        ]
      }
      atividades_ordem_preventiva: {
        Row: {
          company_id: string | null
          concluido: boolean
          concluido_em: string | null
          concluido_por: string | null
          created_at: string
          data_inicio: string | null
          data_termino: string | null
          descricao: string | null
          id: string
          nome: string
          ordem: number
          ordem_preventiva_id: string
          responsavel: string | null
          status: string
          timer_paused_at: string | null
          timer_started_at: string | null
          timer_status: string
          timer_total_seconds: number
          timer_user_id: string | null
          tipo_atividade: string | null
          tipo_medicao: string | null
          unidade_medicao: string | null
          updated_at: string
          valor_medido: string | null
        }
        Insert: {
          company_id?: string | null
          concluido?: boolean
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          data_inicio?: string | null
          data_termino?: string | null
          descricao?: string | null
          id?: string
          nome: string
          ordem?: number
          ordem_preventiva_id: string
          responsavel?: string | null
          status?: string
          timer_paused_at?: string | null
          timer_started_at?: string | null
          timer_status?: string
          timer_total_seconds?: number
          timer_user_id?: string | null
          tipo_atividade?: string | null
          tipo_medicao?: string | null
          unidade_medicao?: string | null
          updated_at?: string
          valor_medido?: string | null
        }
        Update: {
          company_id?: string | null
          concluido?: boolean
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          data_inicio?: string | null
          data_termino?: string | null
          descricao?: string | null
          id?: string
          nome?: string
          ordem?: number
          ordem_preventiva_id?: string
          responsavel?: string | null
          status?: string
          timer_paused_at?: string | null
          timer_started_at?: string | null
          timer_status?: string
          timer_total_seconds?: number
          timer_user_id?: string | null
          tipo_atividade?: string | null
          tipo_medicao?: string | null
          unidade_medicao?: string | null
          updated_at?: string
          valor_medido?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "atividades_ordem_preventiva_concluido_por_fkey"
            columns: ["concluido_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "atividades_ordem_preventiva_ordem_preventiva_id_fkey"
            columns: ["ordem_preventiva_id"]
            isOneToOne: false
            referencedRelation: "ordens_preventivas"
            referencedColumns: ["id"]
          },
        ]
      }
      atividades_os: {
        Row: {
          company_id: string | null
          created_at: string
          data_inicio: string
          data_termino: string
          id: string
          nome: string
          os_id: string
          responsavel: string | null
          status: string
          timer_paused_at: string | null
          timer_started_at: string | null
          timer_status: string
          timer_total_seconds: number
          timer_user_id: string | null
          tipo_atividade: string | null
          tipo_medicao: string | null
          unidade_medicao: string | null
          updated_at: string
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          data_inicio: string
          data_termino: string
          id?: string
          nome: string
          os_id: string
          responsavel?: string | null
          status?: string
          timer_paused_at?: string | null
          timer_started_at?: string | null
          timer_status?: string
          timer_total_seconds?: number
          timer_user_id?: string | null
          tipo_atividade?: string | null
          tipo_medicao?: string | null
          unidade_medicao?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          data_inicio?: string
          data_termino?: string
          id?: string
          nome?: string
          os_id?: string
          responsavel?: string | null
          status?: string
          timer_paused_at?: string | null
          timer_started_at?: string | null
          timer_status?: string
          timer_total_seconds?: number
          timer_user_id?: string | null
          tipo_atividade?: string | null
          tipo_medicao?: string | null
          unidade_medicao?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "atividades_os_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "atividades_os_timer_user_id_fkey"
            columns: ["timer_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      atividades_preventiva: {
        Row: {
          ativo_id: string | null
          automatico: boolean
          bloco_id: string | null
          company_id: string | null
          concluido: boolean
          concluido_em: string | null
          concluido_por: string | null
          created_at: string
          descricao: string | null
          frequencia: string
          id: string
          nome: string
          ordem: number
          preventiva_id: string
          prioridade: string
          responsavel_id: string | null
          status: string
          tipo_atividade: string | null
          tipo_medicao: string | null
          tipo_servico: string | null
          unidade_medicao: string | null
          updated_at: string
        }
        Insert: {
          ativo_id?: string | null
          automatico?: boolean
          bloco_id?: string | null
          company_id?: string | null
          concluido?: boolean
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          descricao?: string | null
          frequencia?: string
          id?: string
          nome: string
          ordem?: number
          preventiva_id: string
          prioridade?: string
          responsavel_id?: string | null
          status?: string
          tipo_atividade?: string | null
          tipo_medicao?: string | null
          tipo_servico?: string | null
          unidade_medicao?: string | null
          updated_at?: string
        }
        Update: {
          ativo_id?: string | null
          automatico?: boolean
          bloco_id?: string | null
          company_id?: string | null
          concluido?: boolean
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          descricao?: string | null
          frequencia?: string
          id?: string
          nome?: string
          ordem?: number
          preventiva_id?: string
          prioridade?: string
          responsavel_id?: string | null
          status?: string
          tipo_atividade?: string | null
          tipo_medicao?: string | null
          tipo_servico?: string | null
          unidade_medicao?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "atividades_preventiva_concluido_por_fkey"
            columns: ["concluido_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "atividades_preventiva_preventiva_id_fkey"
            columns: ["preventiva_id"]
            isOneToOne: false
            referencedRelation: "manutencao_preventiva"
            referencedColumns: ["id"]
          },
        ]
      }
      ativo_manutencoes: {
        Row: {
          ativo_id: string | null
          company_id: string | null
          created_at: string | null
          data_fim: string | null
          data_inicio: string
          id: string
          observacao: string | null
          status: string
          tempo_parado_minutos: number | null
        }
        Insert: {
          ativo_id?: string | null
          company_id?: string | null
          created_at?: string | null
          data_fim?: string | null
          data_inicio?: string
          id?: string
          observacao?: string | null
          status: string
          tempo_parado_minutos?: number | null
        }
        Update: {
          ativo_id?: string | null
          company_id?: string | null
          created_at?: string | null
          data_fim?: string | null
          data_inicio?: string
          id?: string
          observacao?: string | null
          status?: string
          tempo_parado_minutos?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ativo_manutencoes_ativo_id_fkey"
            columns: ["ativo_id"]
            isOneToOne: false
            referencedRelation: "ativos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ativo_manutencoes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      ativos: {
        Row: {
          andar: string | null
          area_climatizada: number | null
          area_pavimento: string | null
          bloco_id: string | null
          capacidade_btu: number | null
          carga_termica: number | null
          categoria: string | null
          codigo_identificacao: string | null
          company_id: string | null
          corrente: number | null
          criado_em: string
          data_instalacao: string | null
          data_ultima_manutencao: string | null
          disponibilidade: string | null
          disponibilidade_status: string | null
          grupo_areas: string | null
          grupo_equipamentos: string | null
          id: string
          identificacao_ambiente: string | null
          indisponivel_desde: string | null
          marca: string | null
          modelo: string | null
          nome: string
          numero_serie: string | null
          observacoes: string | null
          ocupantes_fixos: number | null
          ocupantes_flutuantes: number | null
          patrimonio: string | null
          potencia: number | null
          responsavel_tecnico: string | null
          sala: string | null
          sistema: string | null
          status: string
          tensao: number | null
          tipo: string | null
          tipo_atividade: string | null
          valor_reposicao: number | null
        }
        Insert: {
          andar?: string | null
          area_climatizada?: number | null
          area_pavimento?: string | null
          bloco_id?: string | null
          capacidade_btu?: number | null
          carga_termica?: number | null
          categoria?: string | null
          codigo_identificacao?: string | null
          company_id?: string | null
          corrente?: number | null
          criado_em?: string
          data_instalacao?: string | null
          data_ultima_manutencao?: string | null
          disponibilidade?: string | null
          disponibilidade_status?: string | null
          grupo_areas?: string | null
          grupo_equipamentos?: string | null
          id?: string
          identificacao_ambiente?: string | null
          indisponivel_desde?: string | null
          marca?: string | null
          modelo?: string | null
          nome: string
          numero_serie?: string | null
          observacoes?: string | null
          ocupantes_fixos?: number | null
          ocupantes_flutuantes?: number | null
          patrimonio?: string | null
          potencia?: number | null
          responsavel_tecnico?: string | null
          sala?: string | null
          sistema?: string | null
          status?: string
          tensao?: number | null
          tipo?: string | null
          tipo_atividade?: string | null
          valor_reposicao?: number | null
        }
        Update: {
          andar?: string | null
          area_climatizada?: number | null
          area_pavimento?: string | null
          bloco_id?: string | null
          capacidade_btu?: number | null
          carga_termica?: number | null
          categoria?: string | null
          codigo_identificacao?: string | null
          company_id?: string | null
          corrente?: number | null
          criado_em?: string
          data_instalacao?: string | null
          data_ultima_manutencao?: string | null
          disponibilidade?: string | null
          disponibilidade_status?: string | null
          grupo_areas?: string | null
          grupo_equipamentos?: string | null
          id?: string
          identificacao_ambiente?: string | null
          indisponivel_desde?: string | null
          marca?: string | null
          modelo?: string | null
          nome?: string
          numero_serie?: string | null
          observacoes?: string | null
          ocupantes_fixos?: number | null
          ocupantes_flutuantes?: number | null
          patrimonio?: string | null
          potencia?: number | null
          responsavel_tecnico?: string | null
          sala?: string | null
          sistema?: string | null
          status?: string
          tensao?: number | null
          tipo?: string | null
          tipo_atividade?: string | null
          valor_reposicao?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ativos_bloco_id_fkey"
            columns: ["bloco_id"]
            isOneToOne: false
            referencedRelation: "blocos"
            referencedColumns: ["id"]
          },
        ]
      }
      avaliacoes_os: {
        Row: {
          avaliado_em: string | null
          avaliado_por: string | null
          avaliado_por_nome: string | null
          comentarios_fiscal: string | null
          company_id: string | null
          created_at: string
          decisao: string | null
          id: string
          justificativa_reprovacao: string | null
          nota_atendimento_expectativas: number | null
          nota_cumprimento_prazo: number | null
          nota_geral: number | null
          nota_organizacao_limpeza: number | null
          nota_qualidade_execucao: number | null
          os_id: string
          rascunho: boolean
          reaberto_em: string | null
          reaberto_por: string | null
          status: string
          sugestoes_melhoria: string | null
          updated_at: string
        }
        Insert: {
          avaliado_em?: string | null
          avaliado_por?: string | null
          avaliado_por_nome?: string | null
          comentarios_fiscal?: string | null
          company_id?: string | null
          created_at?: string
          decisao?: string | null
          id?: string
          justificativa_reprovacao?: string | null
          nota_atendimento_expectativas?: number | null
          nota_cumprimento_prazo?: number | null
          nota_geral?: never
          nota_organizacao_limpeza?: number | null
          nota_qualidade_execucao?: number | null
          os_id: string
          rascunho?: boolean
          reaberto_em?: string | null
          reaberto_por?: string | null
          status?: string
          sugestoes_melhoria?: string | null
          updated_at?: string
        }
        Update: {
          avaliado_em?: string | null
          avaliado_por?: string | null
          avaliado_por_nome?: string | null
          comentarios_fiscal?: string | null
          company_id?: string | null
          created_at?: string
          decisao?: string | null
          id?: string
          justificativa_reprovacao?: string | null
          nota_atendimento_expectativas?: number | null
          nota_cumprimento_prazo?: number | null
          nota_geral?: never
          nota_organizacao_limpeza?: number | null
          nota_qualidade_execucao?: number | null
          os_id?: string
          rascunho?: boolean
          reaberto_em?: string | null
          reaberto_por?: string | null
          status?: string
          sugestoes_melhoria?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "avaliacoes_os_avaliado_por_fkey"
            columns: ["avaliado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avaliacoes_os_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avaliacoes_os_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: true
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avaliacoes_os_reaberto_por_fkey"
            columns: ["reaberto_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      blocos: {
        Row: {
          cep: string | null
          cidade: string | null
          classificacao: string | null
          codigo: string | null
          company_id: string | null
          created_at: string | null
          descricao: string | null
          documento: string | null
          endereco: string | null
          estado: string | null
          id: string
          inscricao_estadual: string | null
          nome: string | null
          nome_fantasia: string | null
          pais: string | null
          razao_social: string | null
          resp_celular: string | null
          resp_cep: string | null
          resp_cidade: string | null
          resp_classificacao: string | null
          resp_documento: string | null
          resp_endereco: string | null
          resp_estado: string | null
          resp_pais: string | null
          resp_razao_social: string | null
          resp_telefone: string | null
          resp_tipo: string | null
          situacao_imovel: string | null
          status: string
        }
        Insert: {
          cep?: string | null
          cidade?: string | null
          classificacao?: string | null
          codigo?: string | null
          company_id?: string | null
          created_at?: string | null
          descricao?: string | null
          documento?: string | null
          endereco?: string | null
          estado?: string | null
          id?: string
          inscricao_estadual?: string | null
          nome?: string | null
          nome_fantasia?: string | null
          pais?: string | null
          razao_social?: string | null
          resp_celular?: string | null
          resp_cep?: string | null
          resp_cidade?: string | null
          resp_classificacao?: string | null
          resp_documento?: string | null
          resp_endereco?: string | null
          resp_estado?: string | null
          resp_pais?: string | null
          resp_razao_social?: string | null
          resp_telefone?: string | null
          resp_tipo?: string | null
          situacao_imovel?: string | null
          status?: string
        }
        Update: {
          cep?: string | null
          cidade?: string | null
          classificacao?: string | null
          codigo?: string | null
          company_id?: string | null
          created_at?: string | null
          descricao?: string | null
          documento?: string | null
          endereco?: string | null
          estado?: string | null
          id?: string
          inscricao_estadual?: string | null
          nome?: string | null
          nome_fantasia?: string | null
          pais?: string | null
          razao_social?: string | null
          resp_celular?: string | null
          resp_cep?: string | null
          resp_cidade?: string | null
          resp_classificacao?: string | null
          resp_documento?: string | null
          resp_endereco?: string | null
          resp_estado?: string | null
          resp_pais?: string | null
          resp_razao_social?: string | null
          resp_telefone?: string | null
          resp_tipo?: string | null
          situacao_imovel?: string | null
          status?: string
        }
        Relationships: []
      }
      boletos: {
        Row: {
          banco_emissor: string | null
          categoria: string | null
          codigo_barras: string | null
          company_id: string | null
          comprovante_path: string | null
          comprovante_url: string | null
          cpf_cnpj: string | null
          created_at: string | null
          created_by: string | null
          data_pagamento: string | null
          data_vencimento: string
          descricao: string
          favorecido: string | null
          foto_boleto_url: string | null
          id: string
          observacoes: string | null
          recorrencia: string | null
          status: string | null
          updated_at: string | null
          valor: number
          valor_pago: number | null
        }
        Insert: {
          banco_emissor?: string | null
          categoria?: string | null
          codigo_barras?: string | null
          company_id?: string | null
          comprovante_path?: string | null
          comprovante_url?: string | null
          cpf_cnpj?: string | null
          created_at?: string | null
          created_by?: string | null
          data_pagamento?: string | null
          data_vencimento: string
          descricao: string
          favorecido?: string | null
          foto_boleto_url?: string | null
          id?: string
          observacoes?: string | null
          recorrencia?: string | null
          status?: string | null
          updated_at?: string | null
          valor: number
          valor_pago?: number | null
        }
        Update: {
          banco_emissor?: string | null
          categoria?: string | null
          codigo_barras?: string | null
          company_id?: string | null
          comprovante_path?: string | null
          comprovante_url?: string | null
          cpf_cnpj?: string | null
          created_at?: string | null
          created_by?: string | null
          data_pagamento?: string | null
          data_vencimento?: string
          descricao?: string
          favorecido?: string | null
          foto_boleto_url?: string | null
          id?: string
          observacoes?: string | null
          recorrencia?: string | null
          status?: string | null
          updated_at?: string | null
          valor?: number
          valor_pago?: number | null
        }
        Relationships: []
      }
      canvas_boards: {
        Row: {
          company_id: string | null
          created_at: string | null
          id: string
          nome: string
          snapshot: string | null
          thumbnail: string | null
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          company_id?: string | null
          created_at?: string | null
          id?: string
          nome: string
          snapshot?: string | null
          thumbnail?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          company_id?: string | null
          created_at?: string | null
          id?: string
          nome?: string
          snapshot?: string | null
          thumbnail?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      canvas_elementos: {
        Row: {
          altura: number | null
          board_id: string | null
          conteudo: string | null
          cor: string | null
          cor_fundo: string | null
          created_at: string | null
          id: string
          largura: number | null
          ordem: number | null
          tamanho_fonte: number | null
          tipo: string
          x: number | null
          y: number | null
        }
        Insert: {
          altura?: number | null
          board_id?: string | null
          conteudo?: string | null
          cor?: string | null
          cor_fundo?: string | null
          created_at?: string | null
          id?: string
          largura?: number | null
          ordem?: number | null
          tamanho_fonte?: number | null
          tipo: string
          x?: number | null
          y?: number | null
        }
        Update: {
          altura?: number | null
          board_id?: string | null
          conteudo?: string | null
          cor?: string | null
          cor_fundo?: string | null
          created_at?: string | null
          id?: string
          largura?: number | null
          ordem?: number | null
          tamanho_fonte?: number | null
          tipo?: string
          x?: number | null
          y?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "canvas_elementos_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "canvas_boards"
            referencedColumns: ["id"]
          },
        ]
      }
      chamados: {
        Row: {
          ambiente: string | null
          analisado_em: string | null
          analisado_por: string | null
          analisado_por_nome: string | null
          andar: string | null
          area: string | null
          ativo_codigo: string | null
          ativo_id: string | null
          ativo_nome: string | null
          avaliacao: number | null
          avaliacao_comentario: string | null
          avaliado_em: string | null
          bloco_id: string | null
          bloco_nome: string | null
          canal: string
          cancelado_em: string | null
          codigo: string
          company_id: string | null
          created_at: string
          descricao_problema: string
          foto_path: string | null
          id: string
          justificativa_recusa: string | null
          os_id: string | null
          ramal: string | null
          responsavel_id: string | null
          sala: string | null
          solicitante_id: string | null
          solicitante_nome: string | null
          status: string
          telefone: string | null
          updated_at: string
        }
        Insert: {
          ambiente?: string | null
          analisado_em?: string | null
          analisado_por?: string | null
          analisado_por_nome?: string | null
          andar?: string | null
          area?: string | null
          ativo_codigo?: string | null
          ativo_id?: string | null
          ativo_nome?: string | null
          avaliacao?: number | null
          avaliacao_comentario?: string | null
          avaliado_em?: string | null
          bloco_id?: string | null
          bloco_nome?: string | null
          canal?: string
          cancelado_em?: string | null
          codigo?: string
          company_id?: string | null
          created_at?: string
          descricao_problema: string
          foto_path?: string | null
          id?: string
          justificativa_recusa?: string | null
          os_id?: string | null
          ramal?: string | null
          responsavel_id?: string | null
          sala?: string | null
          solicitante_id?: string | null
          solicitante_nome?: string | null
          status?: string
          telefone?: string | null
          updated_at?: string
        }
        Update: {
          ambiente?: string | null
          analisado_em?: string | null
          analisado_por?: string | null
          analisado_por_nome?: string | null
          andar?: string | null
          area?: string | null
          ativo_codigo?: string | null
          ativo_id?: string | null
          ativo_nome?: string | null
          avaliacao?: number | null
          avaliacao_comentario?: string | null
          avaliado_em?: string | null
          bloco_id?: string | null
          bloco_nome?: string | null
          canal?: string
          cancelado_em?: string | null
          codigo?: string
          company_id?: string | null
          created_at?: string
          descricao_problema?: string
          foto_path?: string | null
          id?: string
          justificativa_recusa?: string | null
          os_id?: string | null
          ramal?: string | null
          responsavel_id?: string | null
          sala?: string | null
          solicitante_id?: string | null
          solicitante_nome?: string | null
          status?: string
          telefone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      chamados_complementos: {
        Row: {
          autor_nome: string | null
          autor_profile_id: string | null
          chamado_id: string
          company_id: string
          created_at: string
          foto_path: string | null
          id: string
          texto: string | null
        }
        Insert: {
          autor_nome?: string | null
          autor_profile_id?: string | null
          chamado_id: string
          company_id: string
          created_at?: string
          foto_path?: string | null
          id?: string
          texto?: string | null
        }
        Update: {
          autor_nome?: string | null
          autor_profile_id?: string | null
          chamado_id?: string
          company_id?: string
          created_at?: string
          foto_path?: string | null
          id?: string
          texto?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chamados_complementos_autor_profile_id_fkey"
            columns: ["autor_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_complementos_chamado_id_fkey"
            columns: ["chamado_id"]
            isOneToOne: false
            referencedRelation: "chamados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chamados_complementos_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_os: {
        Row: {
          company_id: string | null
          concluido: boolean
          concluido_em: string | null
          concluido_por: string | null
          created_at: string
          descricao: string
          id: string
          ordem: number
          os_id: string
        }
        Insert: {
          company_id?: string | null
          concluido?: boolean
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          descricao: string
          id?: string
          ordem?: number
          os_id: string
        }
        Update: {
          company_id?: string | null
          concluido?: boolean
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          descricao?: string
          id?: string
          ordem?: number
          os_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_os_concluido_por_fkey"
            columns: ["concluido_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_os_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_template_items: {
        Row: {
          company_id: string | null
          created_at: string
          descricao: string
          id: string
          ordem: number
          template_id: string
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          descricao: string
          id?: string
          ordem?: number
          template_id: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          descricao?: string
          id?: string
          ordem?: number
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_template_items_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "checklist_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_templates: {
        Row: {
          company_id: string | null
          created_at: string
          id: string
          tipo_servico: string
          titulo: string
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          id?: string
          tipo_servico: string
          titulo: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          id?: string
          tipo_servico?: string
          titulo?: string
        }
        Relationships: []
      }
      comentarios_op: {
        Row: {
          autor_id: string | null
          autor_nome: string | null
          created_at: string | null
          id: string
          op_id: string | null
          texto: string
        }
        Insert: {
          autor_id?: string | null
          autor_nome?: string | null
          created_at?: string | null
          id?: string
          op_id?: string | null
          texto: string
        }
        Update: {
          autor_id?: string | null
          autor_nome?: string | null
          created_at?: string | null
          id?: string
          op_id?: string | null
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "comentarios_op_op_id_fkey"
            columns: ["op_id"]
            isOneToOne: false
            referencedRelation: "ordens_preventivas"
            referencedColumns: ["id"]
          },
        ]
      }
      comentarios_os: {
        Row: {
          autor_id: string | null
          autor_nome: string
          company_id: string | null
          created_at: string
          deleted_at: string | null
          id: string
          os_id: string
          texto: string
          updated_at: string | null
        }
        Insert: {
          autor_id?: string | null
          autor_nome: string
          company_id?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          os_id: string
          texto: string
          updated_at?: string | null
        }
        Update: {
          autor_id?: string | null
          autor_nome?: string
          company_id?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          os_id?: string
          texto?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "comentarios_os_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
        ]
      }
      comentarios_os_leituras: {
        Row: {
          company_id: string
          id: string
          lida_em: string
          os_id: string
          user_id: string
        }
        Insert: {
          company_id: string
          id?: string
          lida_em?: string
          os_id: string
          user_id: string
        }
        Update: {
          company_id?: string
          id?: string
          lida_em?: string
          os_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comentarios_os_leituras_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          cnpj: string | null
          created_at: string | null
          endereco: string | null
          id: string
          is_active: boolean | null
          logo_url: string | null
          modulos_habilitados: string[] | null
          name: string
          owner_id: string | null
          plan: string | null
          plano_id: string | null
          slug: string | null
          telefone: string | null
        }
        Insert: {
          cnpj?: string | null
          created_at?: string | null
          endereco?: string | null
          id?: string
          is_active?: boolean | null
          logo_url?: string | null
          modulos_habilitados?: string[] | null
          name: string
          owner_id?: string | null
          plan?: string | null
          plano_id?: string | null
          slug?: string | null
          telefone?: string | null
        }
        Update: {
          cnpj?: string | null
          created_at?: string | null
          endereco?: string | null
          id?: string
          is_active?: boolean | null
          logo_url?: string | null
          modulos_habilitados?: string[] | null
          name?: string
          owner_id?: string | null
          plan?: string | null
          plano_id?: string | null
          slug?: string | null
          telefone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "companies_plano_id_fkey"
            columns: ["plano_id"]
            isOneToOne: false
            referencedRelation: "planos_modulos"
            referencedColumns: ["id"]
          },
        ]
      }
      contrato_convites: {
        Row: {
          company_id: string
          contrato_id: string
          convidado_por: string | null
          created_at: string
          email: string | null
          id: string
          nome: string | null
          profile_id: string | null
        }
        Insert: {
          company_id: string
          contrato_id: string
          convidado_por?: string | null
          created_at?: string
          email?: string | null
          id?: string
          nome?: string | null
          profile_id?: string | null
        }
        Update: {
          company_id?: string
          contrato_id?: string
          convidado_por?: string | null
          created_at?: string
          email?: string | null
          id?: string
          nome?: string | null
          profile_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contrato_convites_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contrato_convites_contrato_id_fkey"
            columns: ["contrato_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contrato_convites_convidado_por_fkey"
            columns: ["convidado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contrato_convites_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      contrato_gestores: {
        Row: {
          company_id: string
          contrato_id: string
          created_at: string
          id: string
          profile_id: string
        }
        Insert: {
          company_id: string
          contrato_id: string
          created_at?: string
          id?: string
          profile_id: string
        }
        Update: {
          company_id?: string
          contrato_id?: string
          created_at?: string
          id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contrato_gestores_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contrato_gestores_contrato_id_fkey"
            columns: ["contrato_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contrato_gestores_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      contratos: {
        Row: {
          ativo: boolean
          bloco_ids: string[]
          cliente_documento: string | null
          cliente_nome: string
          cobrar_materiais: boolean
          company_id: string
          created_at: string
          data_fim: string | null
          data_inicio: string | null
          faixas_imr: Json
          id: string
          numero: string
          objeto: string | null
          observacoes: string | null
          relatorio_mensal_ativo: boolean
          relatorio_mensal_emails: string[]
          updated_at: string
          valor_mensal: number
        }
        Insert: {
          ativo?: boolean
          bloco_ids?: string[]
          cliente_documento?: string | null
          cliente_nome: string
          cobrar_materiais?: boolean
          company_id: string
          created_at?: string
          data_fim?: string | null
          data_inicio?: string | null
          faixas_imr?: Json
          id?: string
          numero: string
          objeto?: string | null
          observacoes?: string | null
          relatorio_mensal_ativo?: boolean
          relatorio_mensal_emails?: string[]
          updated_at?: string
          valor_mensal?: number
        }
        Update: {
          ativo?: boolean
          bloco_ids?: string[]
          cliente_documento?: string | null
          cliente_nome?: string
          cobrar_materiais?: boolean
          company_id?: string
          created_at?: string
          data_fim?: string | null
          data_inicio?: string | null
          faixas_imr?: Json
          id?: string
          numero?: string
          objeto?: string | null
          observacoes?: string | null
          relatorio_mensal_ativo?: boolean
          relatorio_mensal_emails?: string[]
          updated_at?: string
          valor_mensal?: number
        }
        Relationships: [
          {
            foreignKeyName: "contratos_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      cronogramas: {
        Row: {
          company_id: string | null
          criado_em: string
          data_fim: string | null
          data_inicio: string | null
          descricao: string | null
          id: string
          status: string
          titulo: string
        }
        Insert: {
          company_id?: string | null
          criado_em?: string
          data_fim?: string | null
          data_inicio?: string | null
          descricao?: string | null
          id?: string
          status?: string
          titulo: string
        }
        Update: {
          company_id?: string | null
          criado_em?: string
          data_fim?: string | null
          data_inicio?: string | null
          descricao?: string | null
          id?: string
          status?: string
          titulo?: string
        }
        Relationships: []
      }
      diagnostico_falhas: {
        Row: {
          causas: Json | null
          company_id: string | null
          created_at: string | null
          id: string
          problema: string
          sistema: string
          updated_at: string | null
        }
        Insert: {
          causas?: Json | null
          company_id?: string | null
          created_at?: string | null
          id?: string
          problema: string
          sistema: string
          updated_at?: string | null
        }
        Update: {
          causas?: Json | null
          company_id?: string | null
          created_at?: string | null
          id?: string
          problema?: string
          sistema?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "diagnostico_falhas_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      documentos_prediais: {
        Row: {
          alertar_dias: number
          arquivo_nome: string | null
          arquivo_path: string | null
          ativo_id: string | null
          bloco_id: string | null
          company_id: string
          created_at: string
          created_by: string | null
          data_emissao: string | null
          data_validade: string | null
          id: string
          numero: string | null
          observacoes: string | null
          orgao_emissor: string | null
          responsavel: string | null
          tipo: string
          titulo: string | null
          updated_at: string
        }
        Insert: {
          alertar_dias?: number
          arquivo_nome?: string | null
          arquivo_path?: string | null
          ativo_id?: string | null
          bloco_id?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          data_emissao?: string | null
          data_validade?: string | null
          id?: string
          numero?: string | null
          observacoes?: string | null
          orgao_emissor?: string | null
          responsavel?: string | null
          tipo: string
          titulo?: string | null
          updated_at?: string
        }
        Update: {
          alertar_dias?: number
          arquivo_nome?: string | null
          arquivo_path?: string | null
          ativo_id?: string | null
          bloco_id?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          data_emissao?: string | null
          data_validade?: string | null
          id?: string
          numero?: string | null
          observacoes?: string | null
          orgao_emissor?: string | null
          responsavel?: string | null
          tipo?: string
          titulo?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "documentos_prediais_ativo_id_fkey"
            columns: ["ativo_id"]
            isOneToOne: false
            referencedRelation: "ativos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_prediais_bloco_id_fkey"
            columns: ["bloco_id"]
            isOneToOne: false
            referencedRelation: "blocos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_prediais_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      email_config: {
        Row: {
          alertas: Json
          ativo: boolean
          company_id: string
          destinatarios_extras: string[]
          enviar_para_admins: boolean
          updated_at: string
        }
        Insert: {
          alertas?: Json
          ativo?: boolean
          company_id: string
          destinatarios_extras?: string[]
          enviar_para_admins?: boolean
          updated_at?: string
        }
        Update: {
          alertas?: Json
          ativo?: boolean
          company_id?: string
          destinatarios_extras?: string[]
          enviar_para_admins?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_config_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      email_fila: {
        Row: {
          company_id: string
          created_at: string
          dados: Json
          id: string
          processado_em: string | null
          referencia: string
          tipo: string
        }
        Insert: {
          company_id: string
          created_at?: string
          dados?: Json
          id?: string
          processado_em?: string | null
          referencia: string
          tipo: string
        }
        Update: {
          company_id?: string
          created_at?: string
          dados?: Json
          id?: string
          processado_em?: string | null
          referencia?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_fila_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      emails_enviados: {
        Row: {
          assunto: string
          company_id: string
          created_at: string
          erro: string | null
          id: string
          para: string[]
          referencia: string
          status: string
          tipo: string
        }
        Insert: {
          assunto: string
          company_id: string
          created_at?: string
          erro?: string | null
          id?: string
          para?: string[]
          referencia: string
          status: string
          tipo: string
        }
        Update: {
          assunto?: string
          company_id?: string
          created_at?: string
          erro?: string | null
          id?: string
          para?: string[]
          referencia?: string
          status?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "emails_enviados_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      emprestimo_historico: {
        Row: {
          created_at: string
          emprestimo_id: string
          fotos: string[] | null
          id: string
          observacoes: string | null
          status_anterior: string | null
          status_novo: string
          usuario_id: string | null
          usuario_nome: string | null
        }
        Insert: {
          created_at?: string
          emprestimo_id: string
          fotos?: string[] | null
          id?: string
          observacoes?: string | null
          status_anterior?: string | null
          status_novo: string
          usuario_id?: string | null
          usuario_nome?: string | null
        }
        Update: {
          created_at?: string
          emprestimo_id?: string
          fotos?: string[] | null
          id?: string
          observacoes?: string | null
          status_anterior?: string | null
          status_novo?: string
          usuario_id?: string | null
          usuario_nome?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "emprestimo_historico_emprestimo_id_fkey"
            columns: ["emprestimo_id"]
            isOneToOne: false
            referencedRelation: "emprestimos"
            referencedColumns: ["id"]
          },
        ]
      }
      emprestimo_itens: {
        Row: {
          created_at: string
          emprestimo_id: string
          estado_conservacao: string | null
          id: string
          material_categoria: string | null
          material_codigo: string | null
          material_id: string
          material_nome: string
          material_unidade: string | null
          observacoes_item: string | null
          quantidade: number
        }
        Insert: {
          created_at?: string
          emprestimo_id: string
          estado_conservacao?: string | null
          id?: string
          material_categoria?: string | null
          material_codigo?: string | null
          material_id: string
          material_nome: string
          material_unidade?: string | null
          observacoes_item?: string | null
          quantidade?: number
        }
        Update: {
          created_at?: string
          emprestimo_id?: string
          estado_conservacao?: string | null
          id?: string
          material_categoria?: string | null
          material_codigo?: string | null
          material_id?: string
          material_nome?: string
          material_unidade?: string | null
          observacoes_item?: string | null
          quantidade?: number
        }
        Relationships: [
          {
            foreignKeyName: "emprestimo_itens_emprestimo_id_fkey"
            columns: ["emprestimo_id"]
            isOneToOne: false
            referencedRelation: "emprestimos"
            referencedColumns: ["id"]
          },
        ]
      }
      emprestimos: {
        Row: {
          colaborador_id: string
          colaborador_nome: string | null
          company_id: string
          confirmado_por_id: string | null
          confirmado_por_nome: string | null
          created_at: string
          criado_por_id: string | null
          criado_por_nome: string | null
          data_confirmacao_recebimento: string | null
          data_devolucao: string | null
          data_emprestimo: string
          data_solicitacao_devolucao: string | null
          encaminhar_manutencao: boolean | null
          id: string
          observacoes: string | null
          observacoes_conferencia: string | null
          os_codigo: string | null
          os_id: string | null
          possui_avaria: boolean | null
          prazo_devolucao: string | null
          status: string
          updated_at: string
        }
        Insert: {
          colaborador_id: string
          colaborador_nome?: string | null
          company_id: string
          confirmado_por_id?: string | null
          confirmado_por_nome?: string | null
          created_at?: string
          criado_por_id?: string | null
          criado_por_nome?: string | null
          data_confirmacao_recebimento?: string | null
          data_devolucao?: string | null
          data_emprestimo?: string
          data_solicitacao_devolucao?: string | null
          encaminhar_manutencao?: boolean | null
          id?: string
          observacoes?: string | null
          observacoes_conferencia?: string | null
          os_codigo?: string | null
          os_id?: string | null
          possui_avaria?: boolean | null
          prazo_devolucao?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          colaborador_id?: string
          colaborador_nome?: string | null
          company_id?: string
          confirmado_por_id?: string | null
          confirmado_por_nome?: string | null
          created_at?: string
          criado_por_id?: string | null
          criado_por_nome?: string | null
          data_confirmacao_recebimento?: string | null
          data_devolucao?: string | null
          data_emprestimo?: string
          data_solicitacao_devolucao?: string | null
          encaminhar_manutencao?: boolean | null
          id?: string
          observacoes?: string | null
          observacoes_conferencia?: string | null
          os_codigo?: string | null
          os_id?: string | null
          possui_avaria?: boolean | null
          prazo_devolucao?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      erros_sistema: {
        Row: {
          company_id: string | null
          created_at: string
          detalhes: string | null
          id: string
          mensagem: string
          navegador: string | null
          origem: string | null
          resolvido_em: string | null
          rota: string | null
          user_email: string | null
          user_id: string | null
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          detalhes?: string | null
          id?: string
          mensagem: string
          navegador?: string | null
          origem?: string | null
          resolvido_em?: string | null
          rota?: string | null
          user_email?: string | null
          user_id?: string | null
        }
        Update: {
          company_id?: string | null
          created_at?: string
          detalhes?: string | null
          id?: string
          mensagem?: string
          navegador?: string | null
          origem?: string | null
          resolvido_em?: string | null
          rota?: string | null
          user_email?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "erros_sistema_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      estoque: {
        Row: {
          aviso_baixo_enviado: boolean
          company_id: string | null
          created_at: string | null
          id: string
          material_id: string | null
          quantidade_disponivel: number | null
          quantidade_maxima: number | null
          quantidade_minima: number | null
          updated_at: string | null
        }
        Insert: {
          aviso_baixo_enviado?: boolean
          company_id?: string | null
          created_at?: string | null
          id?: string
          material_id?: string | null
          quantidade_disponivel?: number | null
          quantidade_maxima?: number | null
          quantidade_minima?: number | null
          updated_at?: string | null
        }
        Update: {
          aviso_baixo_enviado?: boolean
          company_id?: string | null
          created_at?: string | null
          id?: string
          material_id?: string | null
          quantidade_disponivel?: number | null
          quantidade_maxima?: number | null
          quantidade_minima?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "estoque_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "materiais"
            referencedColumns: ["id"]
          },
        ]
      }
      estoque_anexos: {
        Row: {
          created_at: string | null
          file_path: string | null
          id: string
          movimentacao_id: string | null
          nome_arquivo: string | null
          url_arquivo: string | null
        }
        Insert: {
          created_at?: string | null
          file_path?: string | null
          id?: string
          movimentacao_id?: string | null
          nome_arquivo?: string | null
          url_arquivo?: string | null
        }
        Update: {
          created_at?: string | null
          file_path?: string | null
          id?: string
          movimentacao_id?: string | null
          nome_arquivo?: string | null
          url_arquivo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "estoque_anexos_movimentacao_id_fkey"
            columns: ["movimentacao_id"]
            isOneToOne: false
            referencedRelation: "estoque_movimentacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      estoque_movimentacoes: {
        Row: {
          company_id: string | null
          created_at: string | null
          created_by: string | null
          data_movimentacao: string | null
          fornecedor: string | null
          id: string
          material_id: string | null
          numero_nf: string | null
          observacoes: string | null
          os_id: string | null
          pedido_compra_id: string | null
          quantidade: number
          tipo: string | null
        }
        Insert: {
          company_id?: string | null
          created_at?: string | null
          created_by?: string | null
          data_movimentacao?: string | null
          fornecedor?: string | null
          id?: string
          material_id?: string | null
          numero_nf?: string | null
          observacoes?: string | null
          os_id?: string | null
          pedido_compra_id?: string | null
          quantidade: number
          tipo?: string | null
        }
        Update: {
          company_id?: string | null
          created_at?: string | null
          created_by?: string | null
          data_movimentacao?: string | null
          fornecedor?: string | null
          id?: string
          material_id?: string | null
          numero_nf?: string | null
          observacoes?: string | null
          os_id?: string | null
          pedido_compra_id?: string | null
          quantidade?: number
          tipo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "estoque_movimentacoes_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "materiais"
            referencedColumns: ["id"]
          },
        ]
      }
      gastos: {
        Row: {
          company_id: string
          created_at: string | null
          data_gasto: string | null
          descricao: string
          id: string
          os_id: string | null
          tipo_gasto: string | null
          tipo_gasto_id: string | null
          user_id: string
          valor: number
        }
        Insert: {
          company_id: string
          created_at?: string | null
          data_gasto?: string | null
          descricao: string
          id?: string
          os_id?: string | null
          tipo_gasto?: string | null
          tipo_gasto_id?: string | null
          user_id: string
          valor?: number
        }
        Update: {
          company_id?: string
          created_at?: string | null
          data_gasto?: string | null
          descricao?: string
          id?: string
          os_id?: string | null
          tipo_gasto?: string | null
          tipo_gasto_id?: string | null
          user_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "gastos_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastos_tipo_gasto_id_fkey"
            columns: ["tipo_gasto_id"]
            isOneToOne: false
            referencedRelation: "tipos_gasto"
            referencedColumns: ["id"]
          },
        ]
      }
      historico_ativos: {
        Row: {
          acao: string
          ativo_id: string
          company_id: string | null
          created_at: string | null
          detalhes: string | null
          id: string
        }
        Insert: {
          acao: string
          ativo_id: string
          company_id?: string | null
          created_at?: string | null
          detalhes?: string | null
          id?: string
        }
        Update: {
          acao?: string
          ativo_id?: string
          company_id?: string | null
          created_at?: string | null
          detalhes?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "historico_ativos_ativo_id_fkey"
            columns: ["ativo_id"]
            isOneToOne: false
            referencedRelation: "ativos"
            referencedColumns: ["id"]
          },
        ]
      }
      historico_os: {
        Row: {
          acao: string
          company_id: string | null
          created_at: string | null
          detalhes: string | null
          id: string
          new_value: Json | null
          old_value: Json | null
          ordem_servico_id: string
          usuario_id: string | null
          usuario_nome: string | null
        }
        Insert: {
          acao: string
          company_id?: string | null
          created_at?: string | null
          detalhes?: string | null
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          ordem_servico_id: string
          usuario_id?: string | null
          usuario_nome?: string | null
        }
        Update: {
          acao?: string
          company_id?: string | null
          created_at?: string | null
          detalhes?: string | null
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          ordem_servico_id?: string
          usuario_id?: string | null
          usuario_nome?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "historico_os_ordem_servico_id_fkey"
            columns: ["ordem_servico_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historico_os_usuario_id_fkey"
            columns: ["usuario_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      historico_preventiva: {
        Row: {
          company_id: string | null
          data_geracao: string
          id: string
          observacao: string | null
          ordem_preventiva_id: string | null
          os_id: string | null
          preventiva_id: string
        }
        Insert: {
          company_id?: string | null
          data_geracao?: string
          id?: string
          observacao?: string | null
          ordem_preventiva_id?: string | null
          os_id?: string | null
          preventiva_id: string
        }
        Update: {
          company_id?: string | null
          data_geracao?: string
          id?: string
          observacao?: string | null
          ordem_preventiva_id?: string | null
          os_id?: string | null
          preventiva_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "historico_preventiva_ordem_preventiva_id_fkey"
            columns: ["ordem_preventiva_id"]
            isOneToOne: false
            referencedRelation: "ordens_preventivas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historico_preventiva_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historico_preventiva_preventiva_id_fkey"
            columns: ["preventiva_id"]
            isOneToOne: false
            referencedRelation: "manutencao_preventiva"
            referencedColumns: ["id"]
          },
        ]
      }
      horas_atividade: {
        Row: {
          atividade_id: string | null
          atividade_op_id: string | null
          company_id: string | null
          created_at: string
          data_registro: string
          descricao: string | null
          hora_fim: string | null
          hora_inicio: string | null
          id: string
          ordem_preventiva_id: string | null
          origem: string
          os_id: string | null
          tipo: string
          total_minutos: number
          updated_at: string
          user_id: string
        }
        Insert: {
          atividade_id?: string | null
          atividade_op_id?: string | null
          company_id?: string | null
          created_at?: string
          data_registro?: string
          descricao?: string | null
          hora_fim?: string | null
          hora_inicio?: string | null
          id?: string
          ordem_preventiva_id?: string | null
          origem?: string
          os_id?: string | null
          tipo?: string
          total_minutos?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          atividade_id?: string | null
          atividade_op_id?: string | null
          company_id?: string | null
          created_at?: string
          data_registro?: string
          descricao?: string | null
          hora_fim?: string | null
          hora_inicio?: string | null
          id?: string
          ordem_preventiva_id?: string | null
          origem?: string
          os_id?: string | null
          tipo?: string
          total_minutos?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "horas_atividade_atividade_id_fkey"
            columns: ["atividade_id"]
            isOneToOne: false
            referencedRelation: "atividades_os"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "horas_atividade_atividade_op_id_fkey"
            columns: ["atividade_op_id"]
            isOneToOne: false
            referencedRelation: "atividades_ordem_preventiva"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "horas_atividade_ordem_preventiva_id_fkey"
            columns: ["ordem_preventiva_id"]
            isOneToOne: false
            referencedRelation: "ordens_preventivas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "horas_atividade_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "horas_atividade_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ideias: {
        Row: {
          company_id: string | null
          created_at: string | null
          descricao: string | null
          id: string
          status: string | null
          tema: string | null
          titulo: string
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          company_id?: string | null
          created_at?: string | null
          descricao?: string | null
          id?: string
          status?: string | null
          tema?: string | null
          titulo: string
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          company_id?: string | null
          created_at?: string | null
          descricao?: string | null
          id?: string
          status?: string | null
          tema?: string | null
          titulo?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      kanban_cards: {
        Row: {
          coluna_id: string | null
          concluido: boolean | null
          created_at: string | null
          descricao: string | null
          id: string
          ordem: number | null
          prazo: string | null
          prioridade: string | null
          projeto_id: string | null
          responsavel: string | null
          titulo: string
          updated_at: string | null
        }
        Insert: {
          coluna_id?: string | null
          concluido?: boolean | null
          created_at?: string | null
          descricao?: string | null
          id?: string
          ordem?: number | null
          prazo?: string | null
          prioridade?: string | null
          projeto_id?: string | null
          responsavel?: string | null
          titulo: string
          updated_at?: string | null
        }
        Update: {
          coluna_id?: string | null
          concluido?: boolean | null
          created_at?: string | null
          descricao?: string | null
          id?: string
          ordem?: number | null
          prazo?: string | null
          prioridade?: string | null
          projeto_id?: string | null
          responsavel?: string | null
          titulo?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kanban_cards_coluna_id_fkey"
            columns: ["coluna_id"]
            isOneToOne: false
            referencedRelation: "kanban_colunas"
            referencedColumns: ["id"]
          },
        ]
      }
      kanban_colunas: {
        Row: {
          cor: string | null
          created_at: string | null
          id: string
          nome: string
          ordem: number | null
          projeto_id: string | null
        }
        Insert: {
          cor?: string | null
          created_at?: string | null
          id?: string
          nome: string
          ordem?: number | null
          projeto_id?: string | null
        }
        Update: {
          cor?: string | null
          created_at?: string | null
          id?: string
          nome?: string
          ordem?: number | null
          projeto_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kanban_colunas_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "kanban_projetos"
            referencedColumns: ["id"]
          },
        ]
      }
      kanban_projetos: {
        Row: {
          company_id: string | null
          cor: string | null
          created_at: string | null
          descricao: string | null
          id: string
          nome: string
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          company_id?: string | null
          cor?: string | null
          created_at?: string | null
          descricao?: string | null
          id?: string
          nome: string
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          company_id?: string | null
          cor?: string | null
          created_at?: string | null
          descricao?: string | null
          id?: string
          nome?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      manutencao_preventiva: {
        Row: {
          andar: string | null
          ativo: boolean
          ativo_id: string | null
          bloco_id: string | null
          company_id: string | null
          created_at: string
          descricao: string | null
          frequencia: string
          id: string
          ordem_grandeza: string | null
          plano_id: string | null
          prioridade: string
          proxima_execucao: string
          qr_code_obrigatorio: boolean
          responsavel_id: string | null
          sala: string | null
          tipo_atividade: string | null
          tipo_medicao: string | null
          tipo_servico: string | null
          titulo: string
          ultima_execucao: string | null
          unidade_medicao: string | null
          updated_at: string
        }
        Insert: {
          andar?: string | null
          ativo?: boolean
          ativo_id?: string | null
          bloco_id?: string | null
          company_id?: string | null
          created_at?: string
          descricao?: string | null
          frequencia?: string
          id?: string
          ordem_grandeza?: string | null
          plano_id?: string | null
          prioridade?: string
          proxima_execucao: string
          qr_code_obrigatorio?: boolean
          responsavel_id?: string | null
          sala?: string | null
          tipo_atividade?: string | null
          tipo_medicao?: string | null
          tipo_servico?: string | null
          titulo: string
          ultima_execucao?: string | null
          unidade_medicao?: string | null
          updated_at?: string
        }
        Update: {
          andar?: string | null
          ativo?: boolean
          ativo_id?: string | null
          bloco_id?: string | null
          company_id?: string | null
          created_at?: string
          descricao?: string | null
          frequencia?: string
          id?: string
          ordem_grandeza?: string | null
          plano_id?: string | null
          prioridade?: string
          proxima_execucao?: string
          qr_code_obrigatorio?: boolean
          responsavel_id?: string | null
          sala?: string | null
          tipo_atividade?: string | null
          tipo_medicao?: string | null
          tipo_servico?: string | null
          titulo?: string
          ultima_execucao?: string | null
          unidade_medicao?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "manutencao_preventiva_ativo_id_fkey"
            columns: ["ativo_id"]
            isOneToOne: false
            referencedRelation: "ativos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manutencao_preventiva_bloco_id_fkey"
            columns: ["bloco_id"]
            isOneToOne: false
            referencedRelation: "blocos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manutencao_preventiva_plano_id_fkey"
            columns: ["plano_id"]
            isOneToOne: false
            referencedRelation: "planos_manutencao"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manutencao_preventiva_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      materiais: {
        Row: {
          categoria: string | null
          codigo: string | null
          company_id: string | null
          created_at: string | null
          data_compra: string | null
          descricao: string
          fornecedor: string | null
          id: string
          status: string | null
          tipo_sistema: string | null
          unidade: string | null
          updated_at: string | null
          valor_unitario: number | null
        }
        Insert: {
          categoria?: string | null
          codigo?: string | null
          company_id?: string | null
          created_at?: string | null
          data_compra?: string | null
          descricao: string
          fornecedor?: string | null
          id?: string
          status?: string | null
          tipo_sistema?: string | null
          unidade?: string | null
          updated_at?: string | null
          valor_unitario?: number | null
        }
        Update: {
          categoria?: string | null
          codigo?: string | null
          company_id?: string | null
          created_at?: string | null
          data_compra?: string | null
          descricao?: string
          fornecedor?: string | null
          id?: string
          status?: string | null
          tipo_sistema?: string | null
          unidade?: string | null
          updated_at?: string | null
          valor_unitario?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "materiais_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      materiais_os: {
        Row: {
          company_id: string | null
          created_at: string | null
          custo_total_item: number | null
          custo_unitario: number
          data_compra: string | null
          fornecedor: string | null
          id: string
          material_id: string | null
          nome_material: string
          os_id: string
          quantidade: number
          unidade: string | null
          updated_at: string | null
        }
        Insert: {
          company_id?: string | null
          created_at?: string | null
          custo_total_item?: never
          custo_unitario?: number
          data_compra?: string | null
          fornecedor?: string | null
          id?: string
          material_id?: string | null
          nome_material: string
          os_id: string
          quantidade?: number
          unidade?: string | null
          updated_at?: string | null
        }
        Update: {
          company_id?: string | null
          created_at?: string | null
          custo_total_item?: never
          custo_unitario?: number
          data_compra?: string | null
          fornecedor?: string | null
          id?: string
          material_id?: string | null
          nome_material?: string
          os_id?: string
          quantidade?: number
          unidade?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "materiais_os_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "materiais"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "materiais_os_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
        ]
      }
      materiais_seq: {
        Row: {
          company_id: string
          last_seq: number
        }
        Insert: {
          company_id: string
          last_seq?: number
        }
        Update: {
          company_id?: string
          last_seq?: number
        }
        Relationships: []
      }
      medicoes: {
        Row: {
          company_id: string
          competencia: string
          contrato_id: string
          created_at: string
          created_by: string | null
          desconto_imr_pct: number
          descontos: Json
          fechada_em: string | null
          fechada_por_nome: string | null
          id: string
          imr: number | null
          indicadores: Json
          itens_os: Json
          observacoes: string | null
          outros_descontos: number
          periodo_fim: string
          periodo_inicio: string
          status: string
          updated_at: string
          valor_desconto_imr: number
          valor_eventuais: number
          valor_fixo: number
          valor_total: number
        }
        Insert: {
          company_id: string
          competencia: string
          contrato_id: string
          created_at?: string
          created_by?: string | null
          desconto_imr_pct?: number
          descontos?: Json
          fechada_em?: string | null
          fechada_por_nome?: string | null
          id?: string
          imr?: number | null
          indicadores?: Json
          itens_os?: Json
          observacoes?: string | null
          outros_descontos?: number
          periodo_fim: string
          periodo_inicio: string
          status?: string
          updated_at?: string
          valor_desconto_imr?: number
          valor_eventuais?: number
          valor_fixo?: number
          valor_total?: number
        }
        Update: {
          company_id?: string
          competencia?: string
          contrato_id?: string
          created_at?: string
          created_by?: string | null
          desconto_imr_pct?: number
          descontos?: Json
          fechada_em?: string | null
          fechada_por_nome?: string | null
          id?: string
          imr?: number | null
          indicadores?: Json
          itens_os?: Json
          observacoes?: string | null
          outros_descontos?: number
          periodo_fim?: string
          periodo_inicio?: string
          status?: string
          updated_at?: string
          valor_desconto_imr?: number
          valor_eventuais?: number
          valor_fixo?: number
          valor_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "medicoes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medicoes_contrato_id_fkey"
            columns: ["contrato_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id"]
          },
        ]
      }
      memorial_materiais: {
        Row: {
          company_id: string
          created_at: string | null
          custo_unitario: number | null
          id: string
          material_id: string | null
          material_nome: string
          material_unidade: string | null
          os_id: string
        }
        Insert: {
          company_id: string
          created_at?: string | null
          custo_unitario?: number | null
          id?: string
          material_id?: string | null
          material_nome: string
          material_unidade?: string | null
          os_id: string
        }
        Update: {
          company_id?: string
          created_at?: string | null
          custo_unitario?: number | null
          id?: string
          material_id?: string | null
          material_nome?: string
          material_unidade?: string | null
          os_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memorial_materiais_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "materiais"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memorial_materiais_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
        ]
      }
      memorial_materiais_quantidades: {
        Row: {
          ativo_id: string
          id: string
          memorial_id: string
          quantidade: number | null
        }
        Insert: {
          ativo_id: string
          id?: string
          memorial_id: string
          quantidade?: number | null
        }
        Update: {
          ativo_id?: string
          id?: string
          memorial_id?: string
          quantidade?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "memorial_materiais_quantidades_ativo_id_fkey"
            columns: ["ativo_id"]
            isOneToOne: false
            referencedRelation: "ativos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memorial_materiais_quantidades_memorial_id_fkey"
            columns: ["memorial_id"]
            isOneToOne: false
            referencedRelation: "memorial_materiais"
            referencedColumns: ["id"]
          },
        ]
      }
      notas: {
        Row: {
          categoria: string | null
          company_id: string | null
          conteudo: string | null
          created_at: string | null
          favorita: boolean | null
          id: string
          titulo: string
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          categoria?: string | null
          company_id?: string | null
          conteudo?: string | null
          created_at?: string | null
          favorita?: boolean | null
          id?: string
          titulo: string
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          categoria?: string | null
          company_id?: string | null
          conteudo?: string | null
          created_at?: string | null
          favorita?: boolean | null
          id?: string
          titulo?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      orcamento_links: {
        Row: {
          assinatura: string | null
          cliente_documento: string | null
          cliente_nome: string | null
          company_id: string
          created_at: string
          criado_por: string | null
          decisao: string | null
          expira_em: string
          id: string
          itens_enviados: Json
          justificativa: string | null
          os_id: string
          respondido_em: string | null
          revogado: boolean
          token: string
          total_enviado: number
        }
        Insert: {
          assinatura?: string | null
          cliente_documento?: string | null
          cliente_nome?: string | null
          company_id: string
          created_at?: string
          criado_por?: string | null
          decisao?: string | null
          expira_em?: string
          id?: string
          itens_enviados?: Json
          justificativa?: string | null
          os_id: string
          respondido_em?: string | null
          revogado?: boolean
          token: string
          total_enviado?: number
        }
        Update: {
          assinatura?: string | null
          cliente_documento?: string | null
          cliente_nome?: string | null
          company_id?: string
          created_at?: string
          criado_por?: string | null
          decisao?: string | null
          expira_em?: string
          id?: string
          itens_enviados?: Json
          justificativa?: string | null
          os_id?: string
          respondido_em?: string | null
          revogado?: boolean
          token?: string
          total_enviado?: number
        }
        Relationships: [
          {
            foreignKeyName: "orcamento_links_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orcamento_links_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
        ]
      }
      ordens_preventivas: {
        Row: {
          andar: string | null
          ativo_id: string | null
          bloco_id: string | null
          codigo_op: string
          company_id: string | null
          created_at: string
          criado_por: string | null
          cronograma_id: string | null
          data_inicio: string | null
          data_termino: string | null
          editado_em: string | null
          editado_por: string | null
          equipamentos: string | null
          finalizado_em: string | null
          finalizado_por: string | null
          id: string
          observacoes: string | null
          prazo: string | null
          preventiva_id: string | null
          prioridade: string
          qr_code_obrigatorio: boolean
          responsible_user_id: string | null
          sala: string | null
          status: string
          timer_paused_at: string | null
          timer_started_at: string | null
          timer_status: string
          timer_total_seconds: number
          timer_user_id: string | null
          tipo_servico: string | null
          titulo: string | null
          updated_at: string
        }
        Insert: {
          andar?: string | null
          ativo_id?: string | null
          bloco_id?: string | null
          codigo_op?: string
          company_id?: string | null
          created_at?: string
          criado_por?: string | null
          cronograma_id?: string | null
          data_inicio?: string | null
          data_termino?: string | null
          editado_em?: string | null
          editado_por?: string | null
          equipamentos?: string | null
          finalizado_em?: string | null
          finalizado_por?: string | null
          id?: string
          observacoes?: string | null
          prazo?: string | null
          preventiva_id?: string | null
          prioridade?: string
          qr_code_obrigatorio?: boolean
          responsible_user_id?: string | null
          sala?: string | null
          status?: string
          timer_paused_at?: string | null
          timer_started_at?: string | null
          timer_status?: string
          timer_total_seconds?: number
          timer_user_id?: string | null
          tipo_servico?: string | null
          titulo?: string | null
          updated_at?: string
        }
        Update: {
          andar?: string | null
          ativo_id?: string | null
          bloco_id?: string | null
          codigo_op?: string
          company_id?: string | null
          created_at?: string
          criado_por?: string | null
          cronograma_id?: string | null
          data_inicio?: string | null
          data_termino?: string | null
          editado_em?: string | null
          editado_por?: string | null
          equipamentos?: string | null
          finalizado_em?: string | null
          finalizado_por?: string | null
          id?: string
          observacoes?: string | null
          prazo?: string | null
          preventiva_id?: string | null
          prioridade?: string
          qr_code_obrigatorio?: boolean
          responsible_user_id?: string | null
          sala?: string | null
          status?: string
          timer_paused_at?: string | null
          timer_started_at?: string | null
          timer_status?: string
          timer_total_seconds?: number
          timer_user_id?: string | null
          tipo_servico?: string | null
          titulo?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ordens_preventivas_ativo_id_fkey"
            columns: ["ativo_id"]
            isOneToOne: false
            referencedRelation: "ativos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordens_preventivas_bloco_id_fkey"
            columns: ["bloco_id"]
            isOneToOne: false
            referencedRelation: "blocos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordens_preventivas_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordens_preventivas_cronograma_id_fkey"
            columns: ["cronograma_id"]
            isOneToOne: false
            referencedRelation: "cronogramas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordens_preventivas_editado_por_fkey"
            columns: ["editado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordens_preventivas_finalizado_por_fkey"
            columns: ["finalizado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordens_preventivas_preventiva_id_fkey"
            columns: ["preventiva_id"]
            isOneToOne: false
            referencedRelation: "manutencao_preventiva"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordens_preventivas_responsible_user_id_fkey"
            columns: ["responsible_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ordens_servico: {
        Row: {
          analisado_em: string | null
          andar: string | null
          aprovado_em: string | null
          aprovado_por_nome: string | null
          arquivada: boolean
          arquivada_em: string | null
          arquivada_por: string | null
          assinatura_em: string | null
          assinatura_tecnico: string | null
          ativo_ambiente: string | null
          ativo_area: string | null
          ativo_codigo: string | null
          ativo_id: string | null
          bloco_id: string | null
          clima_condicao: string | null
          clima_registrado_em: string | null
          clima_temperatura: number | null
          codigo_os: string | null
          company_id: string | null
          created_at: string | null
          criado_por: string | null
          cronograma_id: string | null
          custo_total: number | null
          data_inicio: string | null
          data_termino: string | null
          descricao: string | null
          editado_em: string | null
          editado_por: string | null
          equipamentos: string | null
          finalizado_em: string | null
          finalizado_por: string | null
          id: string
          natureza_servico: string | null
          numero_os_externo: string | null
          observacoes: string | null
          observacoes_fiscais: string | null
          orcamento_status: string | null
          origem: string
          prazo: string | null
          prioridade: string
          responsible_user_id: string | null
          sala: string | null
          sla_prazo_limite: string | null
          status: string | null
          time_tracking_mode: string | null
          tipo_servico: string | null
          titulo: string | null
        }
        Insert: {
          analisado_em?: string | null
          andar?: string | null
          aprovado_em?: string | null
          aprovado_por_nome?: string | null
          arquivada?: boolean
          arquivada_em?: string | null
          arquivada_por?: string | null
          assinatura_em?: string | null
          assinatura_tecnico?: string | null
          ativo_ambiente?: string | null
          ativo_area?: string | null
          ativo_codigo?: string | null
          ativo_id?: string | null
          bloco_id?: string | null
          clima_condicao?: string | null
          clima_registrado_em?: string | null
          clima_temperatura?: number | null
          codigo_os?: string | null
          company_id?: string | null
          created_at?: string | null
          criado_por?: string | null
          cronograma_id?: string | null
          custo_total?: number | null
          data_inicio?: string | null
          data_termino?: string | null
          descricao?: string | null
          editado_em?: string | null
          editado_por?: string | null
          equipamentos?: string | null
          finalizado_em?: string | null
          finalizado_por?: string | null
          id?: string
          natureza_servico?: string | null
          numero_os_externo?: string | null
          observacoes?: string | null
          observacoes_fiscais?: string | null
          orcamento_status?: string | null
          origem?: string
          prazo?: string | null
          prioridade?: string
          responsible_user_id?: string | null
          sala?: string | null
          sla_prazo_limite?: string | null
          status?: string | null
          time_tracking_mode?: string | null
          tipo_servico?: string | null
          titulo?: string | null
        }
        Update: {
          analisado_em?: string | null
          andar?: string | null
          aprovado_em?: string | null
          aprovado_por_nome?: string | null
          arquivada?: boolean
          arquivada_em?: string | null
          arquivada_por?: string | null
          assinatura_em?: string | null
          assinatura_tecnico?: string | null
          ativo_ambiente?: string | null
          ativo_area?: string | null
          ativo_codigo?: string | null
          ativo_id?: string | null
          bloco_id?: string | null
          clima_condicao?: string | null
          clima_registrado_em?: string | null
          clima_temperatura?: number | null
          codigo_os?: string | null
          company_id?: string | null
          created_at?: string | null
          criado_por?: string | null
          cronograma_id?: string | null
          custo_total?: number | null
          data_inicio?: string | null
          data_termino?: string | null
          descricao?: string | null
          editado_em?: string | null
          editado_por?: string | null
          equipamentos?: string | null
          finalizado_em?: string | null
          finalizado_por?: string | null
          id?: string
          natureza_servico?: string | null
          numero_os_externo?: string | null
          observacoes?: string | null
          observacoes_fiscais?: string | null
          orcamento_status?: string | null
          origem?: string
          prazo?: string | null
          prioridade?: string
          responsible_user_id?: string | null
          sala?: string | null
          sla_prazo_limite?: string | null
          status?: string | null
          time_tracking_mode?: string | null
          tipo_servico?: string | null
          titulo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_bloco"
            columns: ["bloco_id"]
            isOneToOne: false
            referencedRelation: "blocos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordens_servico_arquivada_por_fkey"
            columns: ["arquivada_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordens_servico_ativo_id_fkey"
            columns: ["ativo_id"]
            isOneToOne: false
            referencedRelation: "ativos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordens_servico_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordens_servico_cronograma_id_fkey"
            columns: ["cronograma_id"]
            isOneToOne: false
            referencedRelation: "cronogramas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordens_servico_editado_por_fkey"
            columns: ["editado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordens_servico_finalizado_por_fkey"
            columns: ["finalizado_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordens_servico_responsible_user_id_fkey"
            columns: ["responsible_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      os_ativos_vinculados: {
        Row: {
          ativo_id: string | null
          company_id: string | null
          created_at: string | null
          disponibilidade: string | null
          disponivel_em: string | null
          id: string
          indisponivel_desde: string | null
          os_id: string | null
          tempo_total_indisponivel: number | null
        }
        Insert: {
          ativo_id?: string | null
          company_id?: string | null
          created_at?: string | null
          disponibilidade?: string | null
          disponivel_em?: string | null
          id?: string
          indisponivel_desde?: string | null
          os_id?: string | null
          tempo_total_indisponivel?: number | null
        }
        Update: {
          ativo_id?: string | null
          company_id?: string | null
          created_at?: string | null
          disponibilidade?: string | null
          disponivel_em?: string | null
          id?: string
          indisponivel_desde?: string | null
          os_id?: string | null
          tempo_total_indisponivel?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "os_ativos_vinculados_ativo_id_fkey"
            columns: ["ativo_id"]
            isOneToOne: false
            referencedRelation: "ativos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "os_ativos_vinculados_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
        ]
      }
      os_campos_config: {
        Row: {
          campo: string
          company_id: string | null
          created_at: string | null
          id: string
          obrigatorio: boolean | null
        }
        Insert: {
          campo: string
          company_id?: string | null
          created_at?: string | null
          id?: string
          obrigatorio?: boolean | null
        }
        Update: {
          campo?: string
          company_id?: string | null
          created_at?: string | null
          id?: string
          obrigatorio?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "os_campos_config_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      os_colaboradores: {
        Row: {
          company_id: string | null
          created_at: string
          id: string
          os_id: string
          profile_id: string
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          id?: string
          os_id: string
          profile_id: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          id?: string
          os_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_colaboradores_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "os_colaboradores_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      os_fiscais: {
        Row: {
          created_at: string | null
          id: string
          os_id: string | null
          profile_id: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          os_id?: string | null
          profile_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          os_id?: string | null
          profile_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "os_fiscais_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "os_fiscais_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      os_notifications: {
        Row: {
          created_at: string
          id: string
          mensagem: string | null
          os_id: string
          read: boolean
          tipo: string | null
          titulo: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          mensagem?: string | null
          os_id: string
          read?: boolean
          tipo?: string | null
          titulo?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          mensagem?: string | null
          os_id?: string
          read?: boolean
          tipo?: string | null
          titulo?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_notifications_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "os_notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      os_photos: {
        Row: {
          company_id: string | null
          created_at: string
          id: string
          momento: string | null
          os_id: string
          photo_url: string
          user_id: string
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          id?: string
          momento?: string | null
          os_id: string
          photo_url: string
          user_id: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          id?: string
          momento?: string | null
          os_id?: string
          photo_url?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_photos_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "os_photos_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      os_responsaveis: {
        Row: {
          company_id: string | null
          created_at: string
          id: string
          os_id: string
          profile_id: string
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          id?: string
          os_id: string
          profile_id: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          id?: string
          os_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_responsaveis_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: false
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "os_responsaveis_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      os_timers: {
        Row: {
          company_id: string | null
          created_at: string
          id: string
          os_id: string
          paused_at: string | null
          started_at: string | null
          status: string
          total_seconds: number
          updated_at: string
          user_id: string
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          id?: string
          os_id: string
          paused_at?: string | null
          started_at?: string | null
          status?: string
          total_seconds?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          id?: string
          os_id?: string
          paused_at?: string | null
          started_at?: string | null
          status?: string
          total_seconds?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "os_timers_os_id_fkey"
            columns: ["os_id"]
            isOneToOne: true
            referencedRelation: "ordens_servico"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "os_timers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pavimentos: {
        Row: {
          bloco_id: string | null
          company_id: string
          criado_em: string
          id: string
          nome: string
        }
        Insert: {
          bloco_id?: string | null
          company_id: string
          criado_em?: string
          id?: string
          nome: string
        }
        Update: {
          bloco_id?: string | null
          company_id?: string
          criado_em?: string
          id?: string
          nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "pavimentos_bloco_id_fkey"
            columns: ["bloco_id"]
            isOneToOne: false
            referencedRelation: "blocos"
            referencedColumns: ["id"]
          },
        ]
      }
      pedidos_compra: {
        Row: {
          company_id: string | null
          created_at: string | null
          estoque_entrada_em: string | null
          estoque_entrada_por: string | null
          id: string
          numero: string | null
          observacoes: string | null
          prazo: string | null
          responsavel_id: string | null
          solicitante_id: string | null
          status: string | null
          updated_at: string | null
        }
        Insert: {
          company_id?: string | null
          created_at?: string | null
          estoque_entrada_em?: string | null
          estoque_entrada_por?: string | null
          id?: string
          numero?: string | null
          observacoes?: string | null
          prazo?: string | null
          responsavel_id?: string | null
          solicitante_id?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          company_id?: string | null
          created_at?: string | null
          estoque_entrada_em?: string | null
          estoque_entrada_por?: string | null
          id?: string
          numero?: string | null
          observacoes?: string | null
          prazo?: string | null
          responsavel_id?: string | null
          solicitante_id?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      pedidos_compra_itens: {
        Row: {
          created_at: string | null
          id: string
          material_id: string | null
          nome_material: string
          observacoes: string | null
          pedido_id: string | null
          quantidade: number
          unidade: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          material_id?: string | null
          nome_material: string
          observacoes?: string | null
          pedido_id?: string | null
          quantidade: number
          unidade?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          material_id?: string | null
          nome_material?: string
          observacoes?: string | null
          pedido_id?: string | null
          quantidade?: number
          unidade?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pedidos_compra_itens_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos_compra"
            referencedColumns: ["id"]
          },
        ]
      }
      pedidos_compra_seq: {
        Row: {
          company_id: string
          last_seq: number
        }
        Insert: {
          company_id: string
          last_seq?: number
        }
        Update: {
          company_id?: string
          last_seq?: number
        }
        Relationships: []
      }
      perfis_acesso: {
        Row: {
          company_id: string
          created_at: string
          descricao: string | null
          id: string
          nivel_rls: Database["public"]["Enums"]["app_role"]
          nome: string
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          descricao?: string | null
          id?: string
          nivel_rls?: Database["public"]["Enums"]["app_role"]
          nome: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          descricao?: string | null
          id?: string
          nivel_rls?: Database["public"]["Enums"]["app_role"]
          nome?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "perfis_acesso_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      permissoes_menu_perfil: {
        Row: {
          created_at: string
          id: string
          menu_key: string
          perfil_acesso_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          menu_key: string
          perfil_acesso_id: string
        }
        Update: {
          created_at?: string
          id?: string
          menu_key?: string
          perfil_acesso_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "permissoes_menu_perfil_perfil_acesso_id_fkey"
            columns: ["perfil_acesso_id"]
            isOneToOne: false
            referencedRelation: "perfis_acesso"
            referencedColumns: ["id"]
          },
        ]
      }
      permissoes_perfil: {
        Row: {
          created_at: string
          id: string
          perfil_acesso_id: string
          permissao: string
        }
        Insert: {
          created_at?: string
          id?: string
          perfil_acesso_id: string
          permissao: string
        }
        Update: {
          created_at?: string
          id?: string
          perfil_acesso_id?: string
          permissao?: string
        }
        Relationships: [
          {
            foreignKeyName: "permissoes_perfil_perfil_acesso_id_fkey"
            columns: ["perfil_acesso_id"]
            isOneToOne: false
            referencedRelation: "perfis_acesso"
            referencedColumns: ["id"]
          },
        ]
      }
      permissoes_usuario_extra: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          permissao: string
          user_id: string
        }
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          permissao: string
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          permissao?: string
          user_id?: string
        }
        Relationships: []
      }
      plano_atividades: {
        Row: {
          company_id: string | null
          concluido: boolean
          concluido_em: string | null
          concluido_por: string | null
          created_at: string
          descricao: string | null
          frequencia: string
          id: string
          nome: string
          ordem: number
          plano_id: string
          prioridade: string
          responsavel_id: string | null
          tipo_atividade: string | null
          tipo_medicao: string | null
          tipo_servico: string | null
          unidade_medicao: string | null
          updated_at: string
        }
        Insert: {
          company_id?: string | null
          concluido?: boolean
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          descricao?: string | null
          frequencia?: string
          id?: string
          nome: string
          ordem?: number
          plano_id: string
          prioridade?: string
          responsavel_id?: string | null
          tipo_atividade?: string | null
          tipo_medicao?: string | null
          tipo_servico?: string | null
          unidade_medicao?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string | null
          concluido?: boolean
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          descricao?: string | null
          frequencia?: string
          id?: string
          nome?: string
          ordem?: number
          plano_id?: string
          prioridade?: string
          responsavel_id?: string | null
          tipo_atividade?: string | null
          tipo_medicao?: string | null
          tipo_servico?: string | null
          unidade_medicao?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "plano_atividades_concluido_por_fkey"
            columns: ["concluido_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plano_atividades_plano_id_fkey"
            columns: ["plano_id"]
            isOneToOne: false
            referencedRelation: "planos_manutencao"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plano_atividades_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plano_ativos: {
        Row: {
          ativo_id: string
          company_id: string | null
          created_at: string
          id: string
          plano_id: string
        }
        Insert: {
          ativo_id: string
          company_id?: string | null
          created_at?: string
          id?: string
          plano_id: string
        }
        Update: {
          ativo_id?: string
          company_id?: string | null
          created_at?: string
          id?: string
          plano_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plano_ativos_ativo_id_fkey"
            columns: ["ativo_id"]
            isOneToOne: false
            referencedRelation: "ativos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plano_ativos_plano_id_fkey"
            columns: ["plano_id"]
            isOneToOne: false
            referencedRelation: "planos_manutencao"
            referencedColumns: ["id"]
          },
        ]
      }
      planos_manutencao: {
        Row: {
          andar: string | null
          ativo_id: string | null
          automatico: boolean
          bloco_id: string | null
          company_id: string | null
          created_at: string
          data_inicio: string | null
          descricao: string | null
          frequencia: string
          id: string
          nome: string
          pmoc_id: string | null
          prioridade: string
          qr_code_obrigatorio: boolean
          responsavel_id: string | null
          sala: string | null
          status: string
          tipo_atividade: string | null
          tipo_medicao: string | null
          tipo_servico: string | null
          unidade_medicao: string | null
          updated_at: string
        }
        Insert: {
          andar?: string | null
          ativo_id?: string | null
          automatico?: boolean
          bloco_id?: string | null
          company_id?: string | null
          created_at?: string
          data_inicio?: string | null
          descricao?: string | null
          frequencia?: string
          id?: string
          nome: string
          pmoc_id?: string | null
          prioridade?: string
          qr_code_obrigatorio?: boolean
          responsavel_id?: string | null
          sala?: string | null
          status?: string
          tipo_atividade?: string | null
          tipo_medicao?: string | null
          tipo_servico?: string | null
          unidade_medicao?: string | null
          updated_at?: string
        }
        Update: {
          andar?: string | null
          ativo_id?: string | null
          automatico?: boolean
          bloco_id?: string | null
          company_id?: string | null
          created_at?: string
          data_inicio?: string | null
          descricao?: string | null
          frequencia?: string
          id?: string
          nome?: string
          pmoc_id?: string | null
          prioridade?: string
          qr_code_obrigatorio?: boolean
          responsavel_id?: string | null
          sala?: string | null
          status?: string
          tipo_atividade?: string | null
          tipo_medicao?: string | null
          tipo_servico?: string | null
          unidade_medicao?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "planos_manutencao_pmoc_id_fkey"
            columns: ["pmoc_id"]
            isOneToOne: false
            referencedRelation: "pmoc_planos"
            referencedColumns: ["id"]
          },
        ]
      }
      planos_modulos: {
        Row: {
          created_at: string
          descricao: string | null
          id: string
          modulos: string[]
          nome: string
          valor_mensal: number | null
        }
        Insert: {
          created_at?: string
          descricao?: string | null
          id?: string
          modulos?: string[]
          nome: string
          valor_mensal?: number | null
        }
        Update: {
          created_at?: string
          descricao?: string | null
          id?: string
          modulos?: string[]
          nome?: string
          valor_mensal?: number | null
        }
        Relationships: []
      }
      pmoc_planos: {
        Row: {
          bloco_id: string
          company_id: string
          created_at: string
          data_inicio: string | null
          id: string
          observacoes: string | null
          proprietario_documento: string | null
          proprietario_nome: string | null
          rt_art: string | null
          rt_email: string | null
          rt_formacao: string | null
          rt_nome: string | null
          rt_registro: string | null
          rt_telefone: string | null
          updated_at: string
        }
        Insert: {
          bloco_id: string
          company_id: string
          created_at?: string
          data_inicio?: string | null
          id?: string
          observacoes?: string | null
          proprietario_documento?: string | null
          proprietario_nome?: string | null
          rt_art?: string | null
          rt_email?: string | null
          rt_formacao?: string | null
          rt_nome?: string | null
          rt_registro?: string | null
          rt_telefone?: string | null
          updated_at?: string
        }
        Update: {
          bloco_id?: string
          company_id?: string
          created_at?: string
          data_inicio?: string | null
          id?: string
          observacoes?: string | null
          proprietario_documento?: string | null
          proprietario_nome?: string | null
          rt_art?: string | null
          rt_email?: string | null
          rt_formacao?: string | null
          rt_nome?: string | null
          rt_registro?: string | null
          rt_telefone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pmoc_planos_bloco_id_fkey"
            columns: ["bloco_id"]
            isOneToOne: false
            referencedRelation: "blocos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pmoc_planos_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_links: {
        Row: {
          company_id: string
          contrato_id: string
          created_at: string
          criado_por: string | null
          id: string
          revogado: boolean
          token: string
          ultimo_acesso: string | null
        }
        Insert: {
          company_id: string
          contrato_id: string
          created_at?: string
          criado_por?: string | null
          id?: string
          revogado?: boolean
          token: string
          ultimo_acesso?: string | null
        }
        Update: {
          company_id?: string
          contrato_id?: string
          created_at?: string
          criado_por?: string | null
          id?: string
          revogado?: boolean
          token?: string
          ultimo_acesso?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "portal_links_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_links_contrato_id_fkey"
            columns: ["contrato_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id"]
          },
        ]
      }
      prioridade_regras: {
        Row: {
          company_id: string | null
          created_at: string | null
          id: string
          prazo_horas: number
          prioridade: string
          updated_at: string | null
        }
        Insert: {
          company_id?: string | null
          created_at?: string | null
          id?: string
          prazo_horas?: number
          prioridade: string
          updated_at?: string | null
        }
        Update: {
          company_id?: string | null
          created_at?: string | null
          id?: string
          prazo_horas?: number
          prioridade?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          boas_vindas_vista_em: string | null
          company_id: string | null
          cpf: string | null
          created_at: string
          email: string
          id: string
          job_title: string | null
          nome: string
          perfil_acesso_id: string | null
          scale_start_date: string | null
          scale_starts_working: boolean | null
          status: Database["public"]["Enums"]["app_user_status"]
          updated_at: string
          user_id: string | null
          work_days: string[] | null
          work_end: string | null
          work_schedule_type: string
          work_start: string | null
        }
        Insert: {
          boas_vindas_vista_em?: string | null
          company_id?: string | null
          cpf?: string | null
          created_at?: string
          email: string
          id?: string
          job_title?: string | null
          nome: string
          perfil_acesso_id?: string | null
          scale_start_date?: string | null
          scale_starts_working?: boolean | null
          status?: Database["public"]["Enums"]["app_user_status"]
          updated_at?: string
          user_id?: string | null
          work_days?: string[] | null
          work_end?: string | null
          work_schedule_type?: string
          work_start?: string | null
        }
        Update: {
          boas_vindas_vista_em?: string | null
          company_id?: string | null
          cpf?: string | null
          created_at?: string
          email?: string
          id?: string
          job_title?: string | null
          nome?: string
          perfil_acesso_id?: string | null
          scale_start_date?: string | null
          scale_starts_working?: boolean | null
          status?: Database["public"]["Enums"]["app_user_status"]
          updated_at?: string
          user_id?: string | null
          work_days?: string[] | null
          work_end?: string | null
          work_schedule_type?: string
          work_start?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_perfil_acesso_id_fkey"
            columns: ["perfil_acesso_id"]
            isOneToOne: false
            referencedRelation: "perfis_acesso"
            referencedColumns: ["id"]
          },
        ]
      }
      reajustes_materiais: {
        Row: {
          categorias_selecionadas: string[] | null
          codigo_final: string | null
          codigo_inicial: string | null
          codigos_especificos: string[] | null
          company_id: string
          created_at: string
          created_by: string | null
          created_by_nome: string | null
          criterio_selecao: string
          id: string
          justificativa: string
          percentual: number | null
          quantidade_materiais_afetados: number
          tipo_operacao: string
          tipo_reajuste: string
          valor_fixo: number | null
          valor_total_antes: number
          valor_total_depois: number
        }
        Insert: {
          categorias_selecionadas?: string[] | null
          codigo_final?: string | null
          codigo_inicial?: string | null
          codigos_especificos?: string[] | null
          company_id: string
          created_at?: string
          created_by?: string | null
          created_by_nome?: string | null
          criterio_selecao: string
          id?: string
          justificativa: string
          percentual?: number | null
          quantidade_materiais_afetados: number
          tipo_operacao: string
          tipo_reajuste: string
          valor_fixo?: number | null
          valor_total_antes: number
          valor_total_depois: number
        }
        Update: {
          categorias_selecionadas?: string[] | null
          codigo_final?: string | null
          codigo_inicial?: string | null
          codigos_especificos?: string[] | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          created_by_nome?: string | null
          criterio_selecao?: string
          id?: string
          justificativa?: string
          percentual?: number | null
          quantidade_materiais_afetados?: number
          tipo_operacao?: string
          tipo_reajuste?: string
          valor_fixo?: number | null
          valor_total_antes?: number
          valor_total_depois?: number
        }
        Relationships: [
          {
            foreignKeyName: "reajustes_materiais_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reajustes_materiais_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reajustes_materiais_itens: {
        Row: {
          categoria: string | null
          codigo: string | null
          descricao: string | null
          diferenca: number
          id: string
          material_id: string | null
          reajuste_id: string
          valor_anterior: number
          valor_novo: number
        }
        Insert: {
          categoria?: string | null
          codigo?: string | null
          descricao?: string | null
          diferenca: number
          id?: string
          material_id?: string | null
          reajuste_id: string
          valor_anterior: number
          valor_novo: number
        }
        Update: {
          categoria?: string | null
          codigo?: string | null
          descricao?: string | null
          diferenca?: number
          id?: string
          material_id?: string | null
          reajuste_id?: string
          valor_anterior?: number
          valor_novo?: number
        }
        Relationships: [
          {
            foreignKeyName: "reajustes_materiais_itens_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "materiais"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reajustes_materiais_itens_reajuste_id_fkey"
            columns: ["reajuste_id"]
            isOneToOne: false
            referencedRelation: "reajustes_materiais"
            referencedColumns: ["id"]
          },
        ]
      }
      sla_definicoes: {
        Row: {
          company_id: string | null
          created_at: string
          descricao: string | null
          id: string
          prazo_horas: number
          prioridade: string
          tipo_servico: string
          updated_at: string
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          descricao?: string | null
          id?: string
          prazo_horas?: number
          prioridade?: string
          tipo_servico: string
          updated_at?: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          descricao?: string | null
          id?: string
          prazo_horas?: number
          prioridade?: string
          tipo_servico?: string
          updated_at?: string
        }
        Relationships: []
      }
      tipos_atividade: {
        Row: {
          ativo: boolean
          company_id: string | null
          created_at: string
          id: string
          nome: string
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          company_id?: string | null
          created_at?: string
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          company_id?: string | null
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      tipos_gasto: {
        Row: {
          ativo: boolean
          company_id: string | null
          created_at: string
          id: string
          nome: string
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          company_id?: string | null
          created_at?: string
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          company_id?: string | null
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      tipos_sistema: {
        Row: {
          company_id: string | null
          created_at: string | null
          descricao: string | null
          id: string
          nome: string
          status: string | null
        }
        Insert: {
          company_id?: string | null
          created_at?: string | null
          descricao?: string | null
          id?: string
          nome: string
          status?: string | null
        }
        Update: {
          company_id?: string | null
          created_at?: string | null
          descricao?: string | null
          id?: string
          nome?: string
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tipos_sistema_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      user_profiles: {
        Row: {
          company_id: string | null
          created_at: string | null
          full_name: string | null
          id: string
          role: string
        }
        Insert: {
          company_id?: string | null
          created_at?: string | null
          full_name?: string | null
          id: string
          role?: string
        }
        Update: {
          company_id?: string | null
          created_at?: string | null
          full_name?: string | null
          id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_profiles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          company_id: string | null
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      usuarios_para_gestor: { Args: never; Returns: Record<string, unknown>[] }
      portal_inicio: { Args: never; Returns: Json }
      portal_buscar_equipamento: {
        Args: {
            p_codigo: string
        }
        Returns: Json
      }
      portal_abrir_chamado: {
        Args: {
            p_andar: string
            p_ativo_id: string
            p_bloco_id: string
            p_descricao: string
            p_foto_path: string
            p_nome: string
            p_ramal: string
            p_sala: string
            p_telefone: string
        }
        Returns: Json
      }
      portal_meus_chamados: { Args: never; Returns: Json }
      portal_complementar_chamado: {
        Args: {
            p_chamado_id: string
            p_foto_path: string
            p_texto: string
        }
        Returns: undefined
      }
      portal_cancelar_chamado: {
        Args: {
            p_chamado_id: string
            p_motivo: string
        }
        Returns: undefined
      }
      portal_avaliar_chamado: {
        Args: {
            p_chamado_id: string
            p_comentario: string
            p_nota: number
        }
        Returns: undefined
      }
      gerar_link_portal: {
        Args: {
            p_contrato_id: string
        }
        Returns: string
      }
      revogar_link_portal: {
        Args: {
            p_contrato_id: string
        }
        Returns: undefined
      }
      gerar_link_agenda: {
        Args: {
            p_escopo: string
        }
        Returns: string
      }
      criar_link_orcamento: {
        Args: {
            p_os_id: string
        }
        Returns: string
      }
      orcamento_publico: {
        Args: {
            p_token: string
        }
        Returns: Json
      }
      responder_orcamento: {
        Args: {
            p_assinatura: string
            p_decisao: string
            p_documento: string
            p_justificativa: string
            p_nome: string
            p_token: string
        }
        Returns: Json
      }
      abrir_chamado_publico: {
        Args: {
            p_andar: string
            p_ativo_id: string
            p_contato: string
            p_descricao: string
            p_foto_path: string
            p_nome: string
            p_predio: string
            p_sala: string
        }
        Returns: Json
      }
      aplicar_reajuste_materiais: {
        Args: {
            p_categorias: string[]
            p_codigo_final: string
            p_codigo_inicial: string
            p_codigos_especificos: string[]
            p_criterio_selecao: string
            p_justificativa: string
            p_percentual: number
            p_tipo_operacao: string
            p_tipo_reajuste: string
            p_valor_fixo: number
        }
        Returns: Json
      }
      ativo_publico: {
        Args: {
            p_id: string
        }
        Returns: Json
      }
      create_company_for_current_user: {
        Args: {
            company_name: string
            company_slug: string
        }
        Returns: string
      }
      dar_entrada_estoque_pedido: {
        Args: {
            p_pedido_id: string
        }
        Returns: Json
      }
      delete_company_cascade: {
        Args: {
            target_company_id: string
        }
        Returns: undefined
      }
      exportar_dados_empresa: {
        Args: {
            p_company_id: string
        }
        Returns: Json
      }
      gerar_preventivas_automaticas: { Args: never; Returns: number }
      get_my_company_id: { Args: never; Returns: string }
      get_my_role: { Args: never; Returns: Database["public"]["Enums"]["app_role"] }
      has_permission: {
        Args: {
            _permission: string
        }
        Returns: boolean
      }
      has_role: {
        Args: {
            _role: Database["public"]["Enums"]["app_role"]
            _user_id: string
        }
        Returns: boolean
      }
      is_br_holiday: {
        Args: {
            d: string
        }
        Returns: boolean
      }
      is_business_day: {
        Args: {
            d: string
        }
        Returns: boolean
      }
      is_fiscal_da_os: {
        Args: {
            _os_id: string
        }
        Returns: boolean
      }
      marcar_boas_vindas_vista: { Args: never; Returns: undefined }
      modulo_liberado: {
        Args: {
            p_company_id: string
            p_modulo: string
        }
        Returns: boolean
      }
      next_business_day: {
        Args: {
            d: string
        }
        Returns: string
      }
      next_business_day_from: {
        Args: {
            d: string
        }
        Returns: string
      }
      next_chamado_codigo: { Args: never; Returns: string }
      next_material_codigo: {
        Args: {
            p_company_id: string
        }
        Returns: string
      }
      next_os_numero: { Args: never; Returns: string }
      next_pedido_numero: {
        Args: {
            p_company_id: string
        }
        Returns: string
      }
      preview_reajuste_materiais: {
        Args: {
            p_categorias: string[]
            p_codigo_final: string
            p_codigo_inicial: string
            p_codigos_especificos: string[]
            p_criterio_selecao: string
            p_percentual: number
            p_tipo_operacao: string
            p_tipo_reajuste: string
            p_valor_fixo: number
        }
        Returns: Record<string, unknown>[]
      }
      resync_estoque_os: {
        Args: {
            p_os_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "administrador" | "gestor" | "tecnico" | "visualizacao"
      app_user_status: "ativo" | "inativo"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["administrador", "gestor", "tecnico", "visualizacao"],
      app_user_status: ["ativo", "inativo"],
    },
  },
} as const
