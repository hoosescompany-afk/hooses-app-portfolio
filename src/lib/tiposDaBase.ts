/* Os tipos da base de dados do Supabase, gerados a partir dela
   (generate_typescript_types, pelo conector do Supabase) depois de cada
   migração em supabase/migrations/. Não se editam à mão: gera-se outra vez. */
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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      acertos_do_congelado: {
        Row: {
          contrato_id: string
          desfeito_em: string | null
          desfeito_por: string | null
          excedente: number
          feito_em: string
          id: number
          liberta: boolean
          liquidacao_id: string
          nota: string | null
          organizacao_id: string
          registado_em: string
          registado_por: string | null
        }
        Insert: {
          contrato_id: string
          desfeito_em?: string | null
          desfeito_por?: string | null
          excedente: number
          feito_em: string
          id?: never
          liberta?: boolean
          liquidacao_id: string
          nota?: string | null
          organizacao_id: string
          registado_em?: string
          registado_por?: string | null
        }
        Update: {
          contrato_id?: string
          desfeito_em?: string | null
          desfeito_por?: string | null
          excedente?: number
          feito_em?: string
          id?: never
          liberta?: boolean
          liquidacao_id?: string
          nota?: string | null
          organizacao_id?: string
          registado_em?: string
          registado_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "acertos_do_congelado_contrato_id_organizacao_id_fkey"
            columns: ["contrato_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "acertos_do_congelado_liquidacao_id_fkey"
            columns: ["liquidacao_id"]
            isOneToOne: false
            referencedRelation: "liquidacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "acertos_do_congelado_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      alertas_enviados: {
        Row: {
          contrato_id: string
          enviado_em: string
          estado: string
          organizacao_id: string
          prazo: string
          tipo: string
        }
        Insert: {
          contrato_id: string
          enviado_em?: string
          estado: string
          organizacao_id: string
          prazo: string
          tipo: string
        }
        Update: {
          contrato_id?: string
          enviado_em?: string
          estado?: string
          organizacao_id?: string
          prazo?: string
          tipo?: string
        }
        Relationships: []
      }
      assinaturas: {
        Row: {
          altura: number
          autorizacao: string
          caminho: string
          consentida_em: string
          guardada_em: string
          guardada_por: string | null
          largura: number
          organizacao_id: string
          proprietario_id: string
        }
        Insert: {
          altura: number
          autorizacao: string
          caminho: string
          consentida_em: string
          guardada_em: string
          guardada_por?: string | null
          largura: number
          organizacao_id: string
          proprietario_id: string
        }
        Update: {
          altura?: number
          autorizacao?: string
          caminho?: string
          consentida_em?: string
          guardada_em?: string
          guardada_por?: string | null
          largura?: number
          organizacao_id?: string
          proprietario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assinaturas_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_proprietario_id_organizacao_id_fkey"
            columns: ["proprietario_id", "organizacao_id"]
            isOneToOne: true
            referencedRelation: "proprietarios"
            referencedColumns: ["id", "organizacao_id"]
          },
        ]
      }
      avisos: {
        Row: {
          alterado_em: string | null
          apagado_em: string | null
          ate: string | null
          autor: string
          casa_id: string
          data: string
          id: string
          mudado_em: string | null
          organizacao_id: string
          publicado_em: string
          texto: string
          titulo: string
        }
        Insert: {
          alterado_em?: string | null
          apagado_em?: string | null
          ate?: string | null
          autor: string
          casa_id: string
          data: string
          id: string
          mudado_em?: string | null
          organizacao_id: string
          publicado_em?: string
          texto: string
          titulo: string
        }
        Update: {
          alterado_em?: string | null
          apagado_em?: string | null
          ate?: string | null
          autor?: string
          casa_id?: string
          data?: string
          id?: string
          mudado_em?: string | null
          organizacao_id?: string
          publicado_em?: string
          texto?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "avisos_casa_id_organizacao_id_fkey"
            columns: ["casa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "casas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "avisos_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      casa_proprietarios: {
        Row: {
          casa_id: string
          ordem: number
          organizacao_id: string
          proprietario_id: string
        }
        Insert: {
          casa_id: string
          ordem: number
          organizacao_id: string
          proprietario_id: string
        }
        Update: {
          casa_id?: string
          ordem?: number
          organizacao_id?: string
          proprietario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "casa_proprietarios_casa_id_organizacao_id_fkey"
            columns: ["casa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "casas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "casa_proprietarios_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "casa_proprietarios_proprietario_id_organizacao_id_fkey"
            columns: ["proprietario_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "proprietarios"
            referencedColumns: ["id", "organizacao_id"]
          },
        ]
      }
      casas: {
        Row: {
          acerto_desde: string | null
          certificado_energetico: Json | null
          chave_do_regulamento: string
          codigo_postal: string
          concelho: string
          consumos: string[]
          conta_iban: string
          conta_titular: string
          criada_em: string
          distrito: string
          id: string
          identificacao_predial: string | null
          licenca_de_utilizacao: Json | null
          localidade: string
          morada: string
          nome: string
          ordem: number
          organizacao_id: string
          regime: string
          regras: Json | null
          tipologia: string
        }
        Insert: {
          acerto_desde?: string | null
          certificado_energetico?: Json | null
          chave_do_regulamento: string
          codigo_postal: string
          concelho: string
          consumos?: string[]
          conta_iban?: string
          conta_titular?: string
          criada_em?: string
          distrito: string
          id?: string
          identificacao_predial?: string | null
          licenca_de_utilizacao?: Json | null
          localidade: string
          morada: string
          nome: string
          ordem?: number
          organizacao_id: string
          regime: string
          regras?: Json | null
          tipologia: string
        }
        Update: {
          acerto_desde?: string | null
          certificado_energetico?: Json | null
          chave_do_regulamento?: string
          codigo_postal?: string
          concelho?: string
          consumos?: string[]
          conta_iban?: string
          conta_titular?: string
          criada_em?: string
          distrito?: string
          id?: string
          identificacao_predial?: string | null
          licenca_de_utilizacao?: Json | null
          localidade?: string
          morada?: string
          nome?: string
          ordem?: number
          organizacao_id?: string
          regime?: string
          regras?: Json | null
          tipologia?: string
        }
        Relationships: [
          {
            foreignKeyName: "casas_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      casos_dos_contratos: {
        Row: {
          contrato_id: string
          encerrado_em: string | null
          motivo: string | null
          mudado_em: string
          nota: string | null
          organizacao_id: string
          sem_consumos: boolean
        }
        Insert: {
          contrato_id: string
          encerrado_em?: string | null
          motivo?: string | null
          mudado_em?: string
          nota?: string | null
          organizacao_id: string
          sem_consumos?: boolean
        }
        Update: {
          contrato_id?: string
          encerrado_em?: string | null
          motivo?: string | null
          mudado_em?: string
          nota?: string | null
          organizacao_id?: string
          sem_consumos?: boolean
        }
        Relationships: []
      }
      cessacoes: {
        Row: {
          caucao_voltou: boolean
          comunicada_em: string | null
          contrato_id: string
          desfeita_em: string | null
          desfeita_por: string | null
          efeito_em: string
          forma: string
          id: string
          meio: string | null
          nota: string | null
          organizacao_id: string
          registada_em: string
          registada_por: string | null
        }
        Insert: {
          caucao_voltou?: boolean
          comunicada_em?: string | null
          contrato_id: string
          desfeita_em?: string | null
          desfeita_por?: string | null
          efeito_em: string
          forma: string
          id?: string
          meio?: string | null
          nota?: string | null
          organizacao_id: string
          registada_em?: string
          registada_por?: string | null
        }
        Update: {
          caucao_voltou?: boolean
          comunicada_em?: string | null
          contrato_id?: string
          desfeita_em?: string | null
          desfeita_por?: string | null
          efeito_em?: string
          forma?: string
          id?: string
          meio?: string | null
          nota?: string | null
          organizacao_id?: string
          registada_em?: string
          registada_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cessacoes_contrato_id_organizacao_id_fkey"
            columns: ["contrato_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "cessacoes_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      codigos: {
        Row: {
          apagado_em: string | null
          atualizado: string
          campos: Json
          casa_id: string
          criado_em: string
          familia: string
          id: string
          nome: string
          nota: string | null
          organizacao_id: string
          unidade_id: string | null
          versao: number
        }
        Insert: {
          apagado_em?: string | null
          atualizado: string
          campos?: Json
          casa_id: string
          criado_em?: string
          familia: string
          id: string
          nome: string
          nota?: string | null
          organizacao_id: string
          unidade_id?: string | null
          versao?: number
        }
        Update: {
          apagado_em?: string | null
          atualizado?: string
          campos?: Json
          casa_id?: string
          criado_em?: string
          familia?: string
          id?: string
          nome?: string
          nota?: string | null
          organizacao_id?: string
          unidade_id?: string | null
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "codigos_casa_id_organizacao_id_fkey"
            columns: ["casa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "casas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "codigos_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "codigos_unidade_id_organizacao_id_fkey"
            columns: ["unidade_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["id", "organizacao_id"]
          },
        ]
      }
      comissoes_proprias: {
        Row: {
          casa_id: string | null
          id: number
          mudada_em: string
          mudada_por: string | null
          organizacao_id: string
          percentagem: number
          proprietario_id: string | null
        }
        Insert: {
          casa_id?: string | null
          id?: never
          mudada_em?: string
          mudada_por?: string | null
          organizacao_id: string
          percentagem: number
          proprietario_id?: string | null
        }
        Update: {
          casa_id?: string | null
          id?: never
          mudada_em?: string
          mudada_por?: string | null
          organizacao_id?: string
          percentagem?: number
          proprietario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "comissoes_proprias_casa_id_organizacao_id_fkey"
            columns: ["casa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "casas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "comissoes_proprias_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comissoes_proprias_proprietario_id_organizacao_id_fkey"
            columns: ["proprietario_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "proprietarios"
            referencedColumns: ["id", "organizacao_id"]
          },
        ]
      }
      contrato_titulares: {
        Row: {
          contrato_id: string
          inquilino_id: string
          ordem: number
          organizacao_id: string
        }
        Insert: {
          contrato_id: string
          inquilino_id: string
          ordem: number
          organizacao_id: string
        }
        Update: {
          contrato_id?: string
          inquilino_id?: string
          ordem?: number
          organizacao_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contrato_titulares_contrato_id_organizacao_id_fkey"
            columns: ["contrato_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "contrato_titulares_inquilino_id_organizacao_id_fkey"
            columns: ["inquilino_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "inquilinos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "contrato_titulares_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      contratos: {
        Row: {
          aditamento_em: string | null
          caucao: number
          caucao_devolvida: Json | null
          caucao_recebida_em: string | null
          celebrado_em: string | null
          comunicado_as_financas: string | null
          criado_em: string
          empresa_id: string | null
          ficheiro: Json | null
          fim: string
          id: string
          importado_em: string | null
          inicio: string
          organizacao_id: string
          origem: string | null
          provisao_de_consumos: number
          renda_habitacional: number
          renova_automaticamente: boolean
          renova_de: string | null
          retem_na_fonte: boolean
          taxa_de_servicos: number
          termina_em: string | null
          unidade_id: string
        }
        Insert: {
          aditamento_em?: string | null
          caucao: number
          caucao_devolvida?: Json | null
          caucao_recebida_em?: string | null
          celebrado_em?: string | null
          comunicado_as_financas?: string | null
          criado_em?: string
          empresa_id?: string | null
          ficheiro?: Json | null
          fim: string
          id?: string
          importado_em?: string | null
          inicio: string
          organizacao_id: string
          origem?: string | null
          provisao_de_consumos: number
          renda_habitacional: number
          renova_automaticamente?: boolean
          renova_de?: string | null
          retem_na_fonte?: boolean
          taxa_de_servicos: number
          termina_em?: string | null
          unidade_id: string
        }
        Update: {
          aditamento_em?: string | null
          caucao?: number
          caucao_devolvida?: Json | null
          caucao_recebida_em?: string | null
          celebrado_em?: string | null
          comunicado_as_financas?: string | null
          criado_em?: string
          empresa_id?: string | null
          ficheiro?: Json | null
          fim?: string
          id?: string
          importado_em?: string | null
          inicio?: string
          organizacao_id?: string
          origem?: string | null
          provisao_de_consumos?: number
          renda_habitacional?: number
          renova_automaticamente?: boolean
          renova_de?: string | null
          retem_na_fonte?: boolean
          taxa_de_servicos?: number
          termina_em?: string | null
          unidade_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contratos_empresa_id_organizacao_id_fkey"
            columns: ["empresa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "contratos_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contratos_renova_de_organizacao_id_fkey"
            columns: ["renova_de", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "contratos_unidade_id_organizacao_id_fkey"
            columns: ["unidade_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["id", "organizacao_id"]
          },
        ]
      }
      conversas_tratadas: {
        Row: {
          ate_mensagem: string
          casa_id: string
          desfeita_em: string | null
          desfeita_por: string | null
          id: number
          inquilino_id: string | null
          marcada_em: string
          marcada_por: string | null
          organizacao_id: string
        }
        Insert: {
          ate_mensagem: string
          casa_id: string
          desfeita_em?: string | null
          desfeita_por?: string | null
          id?: never
          inquilino_id?: string | null
          marcada_em?: string
          marcada_por?: string | null
          organizacao_id: string
        }
        Update: {
          ate_mensagem?: string
          casa_id?: string
          desfeita_em?: string | null
          desfeita_por?: string | null
          id?: never
          inquilino_id?: string | null
          marcada_em?: string
          marcada_por?: string | null
          organizacao_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversas_tratadas_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      convites: {
        Row: {
          aberto_em: string | null
          criado_em: string
          dados: Json
          email: string
          inquilino_id: string | null
          nome: string
          ordem: number
          organizacao_id: string
          preenchido_em: string | null
          rascunho_id: string
          token: string
          user_id: string | null
        }
        Insert: {
          aberto_em?: string | null
          criado_em: string
          dados: Json
          email: string
          inquilino_id?: string | null
          nome: string
          ordem: number
          organizacao_id: string
          preenchido_em?: string | null
          rascunho_id: string
          token: string
          user_id?: string | null
        }
        Update: {
          aberto_em?: string | null
          criado_em?: string
          dados?: Json
          email?: string
          inquilino_id?: string | null
          nome?: string
          ordem?: number
          organizacao_id?: string
          preenchido_em?: string | null
          rascunho_id?: string
          token?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "convites_inquilino_id_organizacao_id_fkey"
            columns: ["inquilino_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "inquilinos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "convites_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "convites_rascunho_id_organizacao_id_fkey"
            columns: ["rascunho_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "rascunhos"
            referencedColumns: ["id", "organizacao_id"]
          },
        ]
      }
      convites_de_acesso: {
        Row: {
          aceite_em: string | null
          aceite_por: string | null
          criado_em: string
          criado_por: string | null
          email: string
          expira_em: string
          id: string
          inquilino_id: string
          organizacao_id: string
          token: string
        }
        Insert: {
          aceite_em?: string | null
          aceite_por?: string | null
          criado_em?: string
          criado_por?: string | null
          email: string
          expira_em?: string
          id?: string
          inquilino_id: string
          organizacao_id: string
          token: string
        }
        Update: {
          aceite_em?: string | null
          aceite_por?: string | null
          criado_em?: string
          criado_por?: string | null
          email?: string
          expira_em?: string
          id?: string
          inquilino_id?: string
          organizacao_id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "convites_de_acesso_inquilino_id_organizacao_id_fkey"
            columns: ["inquilino_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "inquilinos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "convites_de_acesso_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      creditos: {
        Row: {
          casa_id: string
          criado_em: string
          de_regular: string | null
          id: string
          montante: number | null
          nome: string
          organizacao_id: string
          prazo_em_meses: number | null
          prestacao: number | null
          primeira_prestacao: string
          taxa_anual: number | null
          terminado_em: string | null
        }
        Insert: {
          casa_id: string
          criado_em?: string
          de_regular?: string | null
          id: string
          montante?: number | null
          nome: string
          organizacao_id: string
          prazo_em_meses?: number | null
          prestacao?: number | null
          primeira_prestacao: string
          taxa_anual?: number | null
          terminado_em?: string | null
        }
        Update: {
          casa_id?: string
          criado_em?: string
          de_regular?: string | null
          id?: string
          montante?: number | null
          nome?: string
          organizacao_id?: string
          prazo_em_meses?: number | null
          prestacao?: number | null
          primeira_prestacao?: string
          taxa_anual?: number | null
          terminado_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "creditos_casa_id_organizacao_id_fkey"
            columns: ["casa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "casas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "creditos_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      despesas: {
        Row: {
          autor: string
          casa_id: string
          categoria: string
          contrato_id: string | null
          criada_em: string
          criada_por: string | null
          data: string
          descricao: string
          fornecedor: string | null
          id: string
          ocorrencia_id: string | null
          organizacao_id: string
          quem_paga: string
          unidade_id: string | null
          valor: number
          zona_id: string | null
        }
        Insert: {
          autor: string
          casa_id: string
          categoria: string
          contrato_id?: string | null
          criada_em: string
          criada_por?: string | null
          data: string
          descricao: string
          fornecedor?: string | null
          id: string
          ocorrencia_id?: string | null
          organizacao_id: string
          quem_paga?: string
          unidade_id?: string | null
          valor: number
          zona_id?: string | null
        }
        Update: {
          autor?: string
          casa_id?: string
          categoria?: string
          contrato_id?: string | null
          criada_em?: string
          criada_por?: string | null
          data?: string
          descricao?: string
          fornecedor?: string | null
          id?: string
          ocorrencia_id?: string | null
          organizacao_id?: string
          quem_paga?: string
          unidade_id?: string | null
          valor?: number
          zona_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "despesas_casa_id_organizacao_id_fkey"
            columns: ["casa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "casas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "despesas_contrato_id_organizacao_id_fkey"
            columns: ["contrato_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "despesas_ocorrencia_id_organizacao_id_fkey"
            columns: ["ocorrencia_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "ocorrencias"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "despesas_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "despesas_unidade_id_organizacao_id_fkey"
            columns: ["unidade_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "despesas_zona_id_organizacao_id_fkey"
            columns: ["zona_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "zonas"
            referencedColumns: ["id", "organizacao_id"]
          },
        ]
      }
      despesas_regulares: {
        Row: {
          ate: string | null
          autor: string
          casa_id: string
          categoria: string
          contrato_id: string | null
          criada_em: string
          criada_por: string | null
          descricao: string
          desde: string
          fornecedor: string | null
          frequencia: string
          id: string
          nao_feitas: string[]
          organizacao_id: string
          quem_paga: string
          unidade_id: string | null
          valor: number
          zona_id: string | null
        }
        Insert: {
          ate?: string | null
          autor: string
          casa_id: string
          categoria: string
          contrato_id?: string | null
          criada_em: string
          criada_por?: string | null
          descricao: string
          desde: string
          fornecedor?: string | null
          frequencia: string
          id: string
          nao_feitas?: string[]
          organizacao_id: string
          quem_paga?: string
          unidade_id?: string | null
          valor: number
          zona_id?: string | null
        }
        Update: {
          ate?: string | null
          autor?: string
          casa_id?: string
          categoria?: string
          contrato_id?: string | null
          criada_em?: string
          criada_por?: string | null
          descricao?: string
          desde?: string
          fornecedor?: string | null
          frequencia?: string
          id?: string
          nao_feitas?: string[]
          organizacao_id?: string
          quem_paga?: string
          unidade_id?: string | null
          valor?: number
          zona_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "despesas_regulares_casa_id_organizacao_id_fkey"
            columns: ["casa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "casas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "despesas_regulares_contrato_id_organizacao_id_fkey"
            columns: ["contrato_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "despesas_regulares_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "despesas_regulares_unidade_id_organizacao_id_fkey"
            columns: ["unidade_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "despesas_regulares_zona_id_organizacao_id_fkey"
            columns: ["zona_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "zonas"
            referencedColumns: ["id", "organizacao_id"]
          },
        ]
      }
      destinos_das_caucoes: {
        Row: {
          contrato_id: string
          data: string
          motivo: string | null
          organizacao_id: string
          registado_em: string
          registado_por: string | null
          valor: number
        }
        Insert: {
          contrato_id: string
          data: string
          motivo?: string | null
          organizacao_id: string
          registado_em?: string
          registado_por?: string | null
          valor: number
        }
        Update: {
          contrato_id?: string
          data?: string
          motivo?: string | null
          organizacao_id?: string
          registado_em?: string
          registado_por?: string | null
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "destinos_das_caucoes_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      devolucoes_de_caucao: {
        Row: {
          contrato_id: string
          data: string
          desfeita_em: string | null
          desfeita_por: string | null
          id: string
          nota: string | null
          organizacao_id: string
          registada_em: string
          registada_por: string | null
          valor: number
        }
        Insert: {
          contrato_id: string
          data: string
          desfeita_em?: string | null
          desfeita_por?: string | null
          id?: string
          nota?: string | null
          organizacao_id: string
          registada_em?: string
          registada_por?: string | null
          valor: number
        }
        Update: {
          contrato_id?: string
          data?: string
          desfeita_em?: string | null
          desfeita_por?: string | null
          id?: string
          nota?: string | null
          organizacao_id?: string
          registada_em?: string
          registada_por?: string | null
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "devolucoes_de_caucao_contrato_id_organizacao_id_fkey"
            columns: ["contrato_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "devolucoes_de_caucao_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      documentos: {
        Row: {
          campos: Json | null
          casa_id: string | null
          clausula: string | null
          contrato_id: string | null
          descricao: string
          emitido_em: string | null
          familia: string
          ficheiro: Json | null
          id: string
          ligacao: string | null
          nome: string
          organizacao_id: string
        }
        Insert: {
          campos?: Json | null
          casa_id?: string | null
          clausula?: string | null
          contrato_id?: string | null
          descricao: string
          emitido_em?: string | null
          familia: string
          ficheiro?: Json | null
          id?: string
          ligacao?: string | null
          nome: string
          organizacao_id: string
        }
        Update: {
          campos?: Json | null
          casa_id?: string | null
          clausula?: string | null
          contrato_id?: string | null
          descricao?: string
          emitido_em?: string | null
          familia?: string
          ficheiro?: Json | null
          id?: string
          ligacao?: string | null
          nome?: string
          organizacao_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "documentos_casa_id_organizacao_id_fkey"
            columns: ["casa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "casas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "documentos_contrato_id_organizacao_id_fkey"
            columns: ["contrato_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "documentos_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      empresas: {
        Row: {
          aberta_em: string | null
          certidao_permanente: string | null
          codigo_postal: string | null
          consentimento_em: string | null
          contacto_nome: string | null
          criada_em: string
          email: string | null
          firma: string
          id: string
          ligacao_feita_em: string | null
          localidade: string | null
          nipc: string | null
          organizacao_id: string
          preenchida_em: string | null
          representantes: Json
          retem_na_fonte: boolean
          sede: string | null
          telefone: string | null
          token: string | null
        }
        Insert: {
          aberta_em?: string | null
          certidao_permanente?: string | null
          codigo_postal?: string | null
          consentimento_em?: string | null
          contacto_nome?: string | null
          criada_em: string
          email?: string | null
          firma: string
          id: string
          ligacao_feita_em?: string | null
          localidade?: string | null
          nipc?: string | null
          organizacao_id: string
          preenchida_em?: string | null
          representantes?: Json
          retem_na_fonte?: boolean
          sede?: string | null
          telefone?: string | null
          token?: string | null
        }
        Update: {
          aberta_em?: string | null
          certidao_permanente?: string | null
          codigo_postal?: string | null
          consentimento_em?: string | null
          contacto_nome?: string | null
          criada_em?: string
          email?: string | null
          firma?: string
          id?: string
          ligacao_feita_em?: string | null
          localidade?: string | null
          nipc?: string | null
          organizacao_id?: string
          preenchida_em?: string | null
          representantes?: Json
          retem_na_fonte?: boolean
          sede?: string | null
          telefone?: string | null
          token?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "empresas_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      entidades_gestoras: {
        Row: {
          contacto: string | null
          denominacao: string | null
          email: string | null
          marca: string | null
          mudado_em: string
          mudado_por: string | null
          natureza: string | null
          nipc: string | null
          organizacao_id: string
          sede: string | null
          telefone: string | null
        }
        Insert: {
          contacto?: string | null
          denominacao?: string | null
          email?: string | null
          marca?: string | null
          mudado_em?: string
          mudado_por?: string | null
          natureza?: string | null
          nipc?: string | null
          organizacao_id: string
          sede?: string | null
          telefone?: string | null
        }
        Update: {
          contacto?: string | null
          denominacao?: string | null
          email?: string | null
          marca?: string | null
          mudado_em?: string
          mudado_por?: string | null
          natureza?: string | null
          nipc?: string | null
          organizacao_id?: string
          sede?: string | null
          telefone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "entidades_gestoras_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: true
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      entradas_do_formulario: {
        Row: {
          id: number
          ligacao_id: string
          organizacao_id: string
          quando: string
          recusa: string | null
          resumo_da_caixa: string | null
          resumo_do_email: string | null
        }
        Insert: {
          id?: never
          ligacao_id: string
          organizacao_id: string
          quando?: string
          recusa?: string | null
          resumo_da_caixa?: string | null
          resumo_do_email?: string | null
        }
        Update: {
          id?: never
          ligacao_id?: string
          organizacao_id?: string
          quando?: string
          recusa?: string | null
          resumo_da_caixa?: string | null
          resumo_do_email?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "entradas_do_formulario_ligacao_id_fkey"
            columns: ["ligacao_id"]
            isOneToOne: false
            referencedRelation: "ligacoes_de_interesse"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entradas_do_formulario_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      faturas: {
        Row: {
          abrange: string[]
          alterada_em: string | null
          apagado_em: string | null
          carregada_em: string
          casa_id: string
          criada_em: string
          ficheiro: Json
          fim: string
          fornecedor: string
          id: string
          inicio: string
          mes: string
          organizacao_id: string
          valor: number
          versao: number
        }
        Insert: {
          abrange: string[]
          alterada_em?: string | null
          apagado_em?: string | null
          carregada_em?: string
          casa_id: string
          criada_em?: string
          ficheiro: Json
          fim: string
          fornecedor: string
          id: string
          inicio: string
          mes: string
          organizacao_id: string
          valor: number
          versao?: number
        }
        Update: {
          abrange?: string[]
          alterada_em?: string | null
          apagado_em?: string | null
          carregada_em?: string
          casa_id?: string
          criada_em?: string
          ficheiro?: Json
          fim?: string
          fornecedor?: string
          id?: string
          inicio?: string
          mes?: string
          organizacao_id?: string
          valor?: number
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "faturas_casa_id_organizacao_id_fkey"
            columns: ["casa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "casas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "faturas_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      fechos: {
        Row: {
          autor: string
          casa_id: string
          criado_em: string
          criado_por: string | null
          fim: string
          id: string
          inicio: string
          motivo: string
          organizacao_id: string
          zona_ids: string[]
        }
        Insert: {
          autor: string
          casa_id: string
          criado_em: string
          criado_por?: string | null
          fim: string
          id: string
          inicio: string
          motivo: string
          organizacao_id: string
          zona_ids: string[]
        }
        Update: {
          autor?: string
          casa_id?: string
          criado_em?: string
          criado_por?: string | null
          fim?: string
          id?: string
          inicio?: string
          motivo?: string
          organizacao_id?: string
          zona_ids?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "fechos_casa_id_organizacao_id_fkey"
            columns: ["casa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "casas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "fechos_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      fotografias: {
        Row: {
          caminho: string
          caminho_da_miniatura: string
          casa_id: string
          criada_em: string
          guardada_por: string | null
          id: string
          nome: string
          ordem: number
          organizacao_id: string
          unidade_id: string | null
        }
        Insert: {
          caminho: string
          caminho_da_miniatura: string
          casa_id: string
          criada_em?: string
          guardada_por?: string | null
          id: string
          nome: string
          ordem: number
          organizacao_id: string
          unidade_id?: string | null
        }
        Update: {
          caminho?: string
          caminho_da_miniatura?: string
          casa_id?: string
          criada_em?: string
          guardada_por?: string | null
          id?: string
          nome?: string
          ordem?: number
          organizacao_id?: string
          unidade_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fotografias_casa_id_organizacao_id_fkey"
            columns: ["casa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "casas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "fotografias_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fotografias_unidade_id_organizacao_id_fkey"
            columns: ["unidade_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["id", "organizacao_id"]
          },
        ]
      }
      inquilinos: {
        Row: {
          criado_em: string
          data_nascimento: string | null
          documento: Json | null
          email: string
          emergencia: Json | null
          estado_civil: string | null
          fotografia: string | null
          id: string
          naturalidade: string | null
          nif: string | null
          nome: string
          organizacao_id: string
          telemovel: string
          user_id: string | null
        }
        Insert: {
          criado_em?: string
          data_nascimento?: string | null
          documento?: Json | null
          email: string
          emergencia?: Json | null
          estado_civil?: string | null
          fotografia?: string | null
          id?: string
          naturalidade?: string | null
          nif?: string | null
          nome: string
          organizacao_id: string
          telemovel: string
          user_id?: string | null
        }
        Update: {
          criado_em?: string
          data_nascimento?: string | null
          documento?: Json | null
          email?: string
          emergencia?: Json | null
          estado_civil?: string | null
          fotografia?: string | null
          id?: string
          naturalidade?: string | null
          nif?: string | null
          nome?: string
          organizacao_id?: string
          telemovel?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inquilinos_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      instrucoes: {
        Row: {
          alterada_em: string | null
          apagado_em: string | null
          autor: string
          casa_id: string
          criada_em: string
          descricao: string
          ficheiro: Json | null
          fonte: string | null
          id: string
          ligacao: string | null
          onde: string
          organizacao_id: string
          proporcao: number | null
          publicada: string
          segundos: number | null
          tipo: string
          titulo: string
          versao: number
        }
        Insert: {
          alterada_em?: string | null
          apagado_em?: string | null
          autor: string
          casa_id: string
          criada_em?: string
          descricao: string
          ficheiro?: Json | null
          fonte?: string | null
          id: string
          ligacao?: string | null
          onde: string
          organizacao_id: string
          proporcao?: number | null
          publicada: string
          segundos?: number | null
          tipo: string
          titulo: string
          versao?: number
        }
        Update: {
          alterada_em?: string | null
          apagado_em?: string | null
          autor?: string
          casa_id?: string
          criada_em?: string
          descricao?: string
          ficheiro?: Json | null
          fonte?: string | null
          id?: string
          ligacao?: string | null
          onde?: string
          organizacao_id?: string
          proporcao?: number | null
          publicada?: string
          segundos?: number | null
          tipo?: string
          titulo?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "instrucoes_casa_id_organizacao_id_fkey"
            columns: ["casa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "casas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "instrucoes_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      interessados: {
        Row: {
          acompanhante: Json | null
          canal: string
          casas: string[]
          consentimento_canais: string[]
          consentimento_em: string | null
          consentimento_texto: string | null
          conservar_ate: string
          criado_em: string
          duracao: string | null
          email: string | null
          entrada: string | null
          estado: string
          id: string
          ligacao_id: string | null
          mais_cedo: boolean
          mensagem: string | null
          motivo: string | null
          nome: string
          nota_do_estado: string | null
          ocupacao: string | null
          orcamento: number | null
          organizacao_id: string
          origem: string
          procura: string | null
          resposta_ate: string | null
          telemovel: string | null
          telemovel_canonico: string | null
          token_de_saida: string
          versao: number
          visita_casa_id: string | null
          visita_em: string | null
          visita_unidade_id: string | null
        }
        Insert: {
          acompanhante?: Json | null
          canal: string
          casas?: string[]
          consentimento_canais?: string[]
          consentimento_em?: string | null
          consentimento_texto?: string | null
          conservar_ate: string
          criado_em?: string
          duracao?: string | null
          email?: string | null
          entrada?: string | null
          estado?: string
          id: string
          ligacao_id?: string | null
          mais_cedo?: boolean
          mensagem?: string | null
          motivo?: string | null
          nome: string
          nota_do_estado?: string | null
          ocupacao?: string | null
          orcamento?: number | null
          organizacao_id: string
          origem: string
          procura?: string | null
          resposta_ate?: string | null
          telemovel?: string | null
          telemovel_canonico?: string | null
          token_de_saida: string
          versao?: number
          visita_casa_id?: string | null
          visita_em?: string | null
          visita_unidade_id?: string | null
        }
        Update: {
          acompanhante?: Json | null
          canal?: string
          casas?: string[]
          consentimento_canais?: string[]
          consentimento_em?: string | null
          consentimento_texto?: string | null
          conservar_ate?: string
          criado_em?: string
          duracao?: string | null
          email?: string | null
          entrada?: string | null
          estado?: string
          id?: string
          ligacao_id?: string | null
          mais_cedo?: boolean
          mensagem?: string | null
          motivo?: string | null
          nome?: string
          nota_do_estado?: string | null
          ocupacao?: string | null
          orcamento?: number | null
          organizacao_id?: string
          origem?: string
          procura?: string | null
          resposta_ate?: string | null
          telemovel?: string | null
          telemovel_canonico?: string | null
          token_de_saida?: string
          versao?: number
          visita_casa_id?: string | null
          visita_em?: string | null
          visita_unidade_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "interessados_ligacao_id_organizacao_id_fkey"
            columns: ["ligacao_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "ligacoes_de_interesse"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "interessados_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      investimentos: {
        Row: {
          aquisicao: Json | null
          area: number | null
          atualizado_em: string
          avaliacao: Json | null
          casa_id: string
          compra: Json | null
          credito: Json | null
          organizacao_id: string
        }
        Insert: {
          aquisicao?: Json | null
          area?: number | null
          atualizado_em?: string
          avaliacao?: Json | null
          casa_id: string
          compra?: Json | null
          credito?: Json | null
          organizacao_id: string
        }
        Update: {
          aquisicao?: Json | null
          area?: number | null
          atualizado_em?: string
          avaliacao?: Json | null
          casa_id?: string
          compra?: Json | null
          credito?: Json | null
          organizacao_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "investimentos_casa_id_organizacao_id_fkey"
            columns: ["casa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "casas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "investimentos_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      lancamentos_de_consumos: {
        Row: {
          caucao_contrato_id: string | null
          contrato_id: string
          destino: string | null
          dias: number
          excedente: number
          id: number
          lancado: number
          limite: number
          mes_id: number
          na_liquidacao: string | null
          no_acerto: number | null
          organizacao_id: string
          parte: number
          reencaminhado_em: string | null
          renda_contrato_id: string | null
          renda_mes: string | null
        }
        Insert: {
          caucao_contrato_id?: string | null
          contrato_id: string
          destino?: string | null
          dias: number
          excedente: number
          id?: never
          lancado: number
          limite: number
          mes_id: number
          na_liquidacao?: string | null
          no_acerto?: number | null
          organizacao_id: string
          parte: number
          reencaminhado_em?: string | null
          renda_contrato_id?: string | null
          renda_mes?: string | null
        }
        Update: {
          caucao_contrato_id?: string | null
          contrato_id?: string
          destino?: string | null
          dias?: number
          excedente?: number
          id?: never
          lancado?: number
          limite?: number
          mes_id?: number
          na_liquidacao?: string | null
          no_acerto?: number | null
          organizacao_id?: string
          parte?: number
          reencaminhado_em?: string | null
          renda_contrato_id?: string | null
          renda_mes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lancamentos_de_consumos_caucao_contrato_id_organizacao_id_fkey"
            columns: ["caucao_contrato_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "lancamentos_de_consumos_contrato_id_organizacao_id_fkey"
            columns: ["contrato_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "lancamentos_de_consumos_mes_id_organizacao_id_fkey"
            columns: ["mes_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "meses_de_consumos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "lancamentos_de_consumos_na_liquidacao_fkey"
            columns: ["na_liquidacao"]
            isOneToOne: false
            referencedRelation: "liquidacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_de_consumos_no_acerto_fkey"
            columns: ["no_acerto"]
            isOneToOne: false
            referencedRelation: "acertos_do_congelado"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_de_consumos_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_de_consumos_renda_contrato_id_organizacao_id_fkey"
            columns: ["renda_contrato_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id", "organizacao_id"]
          },
        ]
      }
      leads_do_site: {
        Row: {
          avisado_em: string | null
          consentimento_em: string
          criado_em: string
          email: string
          id: string
          na_folha_em: string | null
          nome: string
          novidades: boolean
          novidades_em: string | null
          origem: string
          pedido: Json
          perfil: string
          relatorio_enviado_em: string | null
          telefone: string | null
          versao_do_consentimento: string
        }
        Insert: {
          avisado_em?: string | null
          consentimento_em: string
          criado_em?: string
          email: string
          id?: string
          na_folha_em?: string | null
          nome: string
          novidades?: boolean
          novidades_em?: string | null
          origem?: string
          pedido?: Json
          perfil: string
          relatorio_enviado_em?: string | null
          telefone?: string | null
          versao_do_consentimento?: string
        }
        Update: {
          avisado_em?: string | null
          consentimento_em?: string
          criado_em?: string
          email?: string
          id?: string
          na_folha_em?: string | null
          nome?: string
          novidades?: boolean
          novidades_em?: string | null
          origem?: string
          pedido?: Json
          perfil?: string
          relatorio_enviado_em?: string | null
          telefone?: string | null
          versao_do_consentimento?: string
        }
        Relationships: []
      }
      ligacoes_de_interesse: {
        Row: {
          canal: string | null
          casa_id: string | null
          chave: string
          criada_em: string
          desligada_em: string | null
          id: string
          nome: string
          organizacao_id: string
          versao: number
        }
        Insert: {
          canal?: string | null
          casa_id?: string | null
          chave: string
          criada_em?: string
          desligada_em?: string | null
          id: string
          nome: string
          organizacao_id: string
          versao?: number
        }
        Update: {
          canal?: string | null
          casa_id?: string | null
          chave?: string
          criada_em?: string
          desligada_em?: string | null
          id?: string
          nome?: string
          organizacao_id?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "ligacoes_de_interesse_casa_id_organizacao_id_fkey"
            columns: ["casa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "casas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "ligacoes_de_interesse_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      liquidacoes: {
        Row: {
          acerto_em: string | null
          acerto_excedente: number | null
          acerto_nota: string | null
          congelado: number
          congelado_ate: string | null
          congelado_motivo: string | null
          contrato_id: string
          desfeita_em: string | null
          desfeita_por: string | null
          devolver_ate: string | null
          divida_paga_em: string | null
          id: string
          liquidada_em: string
          nota: string | null
          organizacao_id: string
          parcelas: Json
          registada_em: string
          registada_por: string | null
        }
        Insert: {
          acerto_em?: string | null
          acerto_excedente?: number | null
          acerto_nota?: string | null
          congelado?: number
          congelado_ate?: string | null
          congelado_motivo?: string | null
          contrato_id: string
          desfeita_em?: string | null
          desfeita_por?: string | null
          devolver_ate?: string | null
          divida_paga_em?: string | null
          id?: string
          liquidada_em: string
          nota?: string | null
          organizacao_id: string
          parcelas?: Json
          registada_em?: string
          registada_por?: string | null
        }
        Update: {
          acerto_em?: string | null
          acerto_excedente?: number | null
          acerto_nota?: string | null
          congelado?: number
          congelado_ate?: string | null
          congelado_motivo?: string | null
          contrato_id?: string
          desfeita_em?: string | null
          desfeita_por?: string | null
          devolver_ate?: string | null
          divida_paga_em?: string | null
          id?: string
          liquidada_em?: string
          nota?: string | null
          organizacao_id?: string
          parcelas?: Json
          registada_em?: string
          registada_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "liquidacoes_contrato_id_organizacao_id_fkey"
            columns: ["contrato_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "liquidacoes_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      marcas_de_pagamento: {
        Row: {
          contrato_id: string
          data: string | null
          marcada_em: string
          marcada_por: string | null
          mes: string
          organizacao_id: string
          tipo: string
        }
        Insert: {
          contrato_id: string
          data?: string | null
          marcada_em?: string
          marcada_por?: string | null
          mes: string
          organizacao_id: string
          tipo: string
        }
        Update: {
          contrato_id?: string
          data?: string | null
          marcada_em?: string
          marcada_por?: string | null
          mes?: string
          organizacao_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "marcas_de_pagamento_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      membros: {
        Row: {
          criado_em: string
          nome: string
          organizacao_id: string
          papel: string
          user_id: string
        }
        Insert: {
          criado_em?: string
          nome: string
          organizacao_id: string
          papel: string
          user_id: string
        }
        Update: {
          criado_em?: string
          nome?: string
          organizacao_id?: string
          papel?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "membros_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      mensagens: {
        Row: {
          anexos: Json
          autor_id: string
          casa_id: string
          enviada: string
          escrita_por: string | null
          id: string
          organizacao_id: string
          para: string | null
          texto: string | null
          voz_da_gestao: string | null
        }
        Insert: {
          anexos?: Json
          autor_id: string
          casa_id: string
          enviada?: string
          escrita_por?: string | null
          id: string
          organizacao_id: string
          para?: string | null
          texto?: string | null
          voz_da_gestao?: string | null
        }
        Update: {
          anexos?: Json
          autor_id?: string
          casa_id?: string
          enviada?: string
          escrita_por?: string | null
          id?: string
          organizacao_id?: string
          para?: string | null
          texto?: string | null
          voz_da_gestao?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mensagens_casa_id_organizacao_id_fkey"
            columns: ["casa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "casas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "mensagens_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      meses_de_consumos: {
        Row: {
          casa_id: string
          consumos: string[]
          contratos: Json
          desfeito_em: string | null
          dias_em_falta: Json
          faturas: Json
          fechado_em: string
          id: number
          limite: number
          mes: string
          motivo: string | null
          nao_atribuido: number
          organizacao_id: string
          origem: string
          total: number
          vez: number
        }
        Insert: {
          casa_id: string
          consumos: string[]
          contratos: Json
          desfeito_em?: string | null
          dias_em_falta?: Json
          faturas: Json
          fechado_em?: string
          id?: never
          limite: number
          mes: string
          motivo?: string | null
          nao_atribuido: number
          organizacao_id: string
          origem: string
          total: number
          vez: number
        }
        Update: {
          casa_id?: string
          consumos?: string[]
          contratos?: Json
          desfeito_em?: string | null
          dias_em_falta?: Json
          faturas?: Json
          fechado_em?: string
          id?: never
          limite?: number
          mes?: string
          motivo?: string | null
          nao_atribuido?: number
          organizacao_id?: string
          origem?: string
          total?: number
          vez?: number
        }
        Relationships: [
          {
            foreignKeyName: "meses_de_consumos_casa_id_organizacao_id_fkey"
            columns: ["casa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "casas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "meses_de_consumos_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      modelos_em_uso: {
        Row: {
          lugar: string
          organizacao_id: string
          versao: number
        }
        Insert: {
          lugar: string
          organizacao_id: string
          versao: number
        }
        Update: {
          lugar?: string
          organizacao_id?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "modelos_em_uso_organizacao_id_lugar_versao_fkey"
            columns: ["organizacao_id", "lugar", "versao"]
            isOneToOne: false
            referencedRelation: "modelos_proprios"
            referencedColumns: ["organizacao_id", "lugar", "versao"]
          },
        ]
      }
      modelos_proprios: {
        Row: {
          caracteres: number
          carregado_em: string
          carregado_por: string | null
          ficheiro: string
          formato: string
          lugar: string
          organizacao_id: string
          texto: string
          versao: number
        }
        Insert: {
          caracteres: number
          carregado_em: string
          carregado_por?: string | null
          ficheiro: string
          formato: string
          lugar: string
          organizacao_id: string
          texto: string
          versao: number
        }
        Update: {
          caracteres?: number
          carregado_em?: string
          carregado_por?: string | null
          ficheiro?: string
          formato?: string
          lugar?: string
          organizacao_id?: string
          texto?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "modelos_proprios_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      movimentos_de_interessados: {
        Row: {
          dados: Json
          de_quem: string
          id: string
          interessado_id: string
          organizacao_id: string
          quando: string
          tipo: string
        }
        Insert: {
          dados?: Json
          de_quem: string
          id?: string
          interessado_id: string
          organizacao_id: string
          quando?: string
          tipo: string
        }
        Update: {
          dados?: Json
          de_quem?: string
          id?: string
          interessado_id?: string
          organizacao_id?: string
          quando?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "movimentos_de_interessados_interessado_id_organizacao_id_fkey"
            columns: ["interessado_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "interessados"
            referencedColumns: ["id", "organizacao_id"]
          },
        ]
      }
      nao_contactar: {
        Row: {
          desde: string
          grupo: string | null
          organizacao_id: string
          resumo: string
        }
        Insert: {
          desde?: string
          grupo?: string | null
          organizacao_id: string
          resumo: string
        }
        Update: {
          desde?: string
          grupo?: string | null
          organizacao_id?: string
          resumo?: string
        }
        Relationships: [
          {
            foreignKeyName: "nao_contactar_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      ocorrencias: {
        Row: {
          anonima: boolean
          assunto: string
          autor_id: string | null
          casa_id: string
          criada: string
          descricao: string
          editada: string | null
          estado: string
          fotos: Json
          id: string
          onde: string
          organizacao_id: string
          resposta: Json | null
          tipo: string
          urgencia: string | null
        }
        Insert: {
          anonima?: boolean
          assunto: string
          autor_id?: string | null
          casa_id: string
          criada: string
          descricao: string
          editada?: string | null
          estado?: string
          fotos?: Json
          id: string
          onde: string
          organizacao_id: string
          resposta?: Json | null
          tipo: string
          urgencia?: string | null
        }
        Update: {
          anonima?: boolean
          assunto?: string
          autor_id?: string | null
          casa_id?: string
          criada?: string
          descricao?: string
          editada?: string | null
          estado?: string
          fotos?: Json
          id?: string
          onde?: string
          organizacao_id?: string
          resposta?: Json | null
          tipo?: string
          urgencia?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ocorrencias_autor_id_organizacao_id_fkey"
            columns: ["autor_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "inquilinos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "ocorrencias_casa_id_organizacao_id_fkey"
            columns: ["casa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "casas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "ocorrencias_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      ocorrencias_anonimas: {
        Row: {
          autor_id: string
          ocorrencia_id: string
          organizacao_id: string
        }
        Insert: {
          autor_id: string
          ocorrencia_id: string
          organizacao_id: string
        }
        Update: {
          autor_id?: string
          ocorrencia_id?: string
          organizacao_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ocorrencias_anonimas_autor_id_organizacao_id_fkey"
            columns: ["autor_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "inquilinos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "ocorrencias_anonimas_ocorrencia_id_organizacao_id_fkey"
            columns: ["ocorrencia_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "ocorrencias"
            referencedColumns: ["id", "organizacao_id"]
          },
        ]
      }
      organizacoes: {
        Row: {
          comissao_iva: number
          comissao_percentagem: number
          criada_em: string
          criada_por: string | null
          demonstracao: boolean
          dia_de_vencimento: number
          id: string
          imposto_sobre_rendas: number
          nome: string
        }
        Insert: {
          comissao_iva?: number
          comissao_percentagem?: number
          criada_em?: string
          criada_por?: string | null
          demonstracao?: boolean
          dia_de_vencimento?: number
          id?: string
          imposto_sobre_rendas?: number
          nome: string
        }
        Update: {
          comissao_iva?: number
          comissao_percentagem?: number
          criada_em?: string
          criada_por?: string | null
          demonstracao?: boolean
          dia_de_vencimento?: number
          id?: string
          imposto_sobre_rendas?: number
          nome?: string
        }
        Relationships: []
      }
      pagamentos: {
        Row: {
          acerto_de_consumos: number | null
          contrato_id: string
          data: string | null
          id: string
          mes: string
          organizacao_id: string
          provisao_de_consumos: number
          referencia: string | null
          renda_habitacional: number
          taxa_de_servicos: number
        }
        Insert: {
          acerto_de_consumos?: number | null
          contrato_id: string
          data?: string | null
          id?: string
          mes: string
          organizacao_id: string
          provisao_de_consumos: number
          referencia?: string | null
          renda_habitacional: number
          taxa_de_servicos: number
        }
        Update: {
          acerto_de_consumos?: number | null
          contrato_id?: string
          data?: string | null
          id?: string
          mes?: string
          organizacao_id?: string
          provisao_de_consumos?: number
          referencia?: string | null
          renda_habitacional?: number
          taxa_de_servicos?: number
        }
        Relationships: [
          {
            foreignKeyName: "pagamentos_contrato_id_organizacao_id_fkey"
            columns: ["contrato_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "pagamentos_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      pagamentos_de_dividas: {
        Row: {
          compensa: string | null
          contrato_id: string
          data: string
          desfeito_em: string | null
          desfeito_por: string | null
          id: string
          nota: string | null
          organizacao_id: string
          origem: string
          registado_em: string
          registado_por: string | null
          valor: number
        }
        Insert: {
          compensa?: string | null
          contrato_id: string
          data: string
          desfeito_em?: string | null
          desfeito_por?: string | null
          id?: string
          nota?: string | null
          organizacao_id: string
          origem: string
          registado_em?: string
          registado_por?: string | null
          valor: number
        }
        Update: {
          compensa?: string | null
          contrato_id?: string
          data?: string
          desfeito_em?: string | null
          desfeito_por?: string | null
          id?: string
          nota?: string | null
          organizacao_id?: string
          origem?: string
          registado_em?: string
          registado_por?: string | null
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "pagamentos_de_dividas_compensa_fkey"
            columns: ["compensa"]
            isOneToOne: false
            referencedRelation: "pagamentos_de_dividas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagamentos_de_dividas_contrato_id_organizacao_id_fkey"
            columns: ["contrato_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "pagamentos_de_dividas_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      pedidos_por_confirmar: {
        Row: {
          confirmado_em: string | null
          criado_em: string
          dados: Json
          email: string
          email_mandado_em: string | null
          id: string
          ligacao_id: string
          organizacao_id: string
          origem: string
          token: string
        }
        Insert: {
          confirmado_em?: string | null
          criado_em?: string
          dados: Json
          email: string
          email_mandado_em?: string | null
          id: string
          ligacao_id: string
          organizacao_id: string
          origem: string
          token: string
        }
        Update: {
          confirmado_em?: string | null
          criado_em?: string
          dados?: Json
          email?: string
          email_mandado_em?: string | null
          id?: string
          ligacao_id?: string
          organizacao_id?: string
          origem?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "pedidos_por_confirmar_ligacao_id_fkey"
            columns: ["ligacao_id"]
            isOneToOne: false
            referencedRelation: "ligacoes_de_interesse"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedidos_por_confirmar_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      precos_pedidos: {
        Row: {
          casa_id: string
          desde: string
          id: number
          inicial: boolean
          organizacao_id: string
          provisao_de_consumos: number
          renda_habitacional: number
          taxa_de_servicos: number
          unidade_id: string
        }
        Insert: {
          casa_id: string
          desde?: string
          id?: never
          inicial?: boolean
          organizacao_id: string
          provisao_de_consumos: number
          renda_habitacional: number
          taxa_de_servicos: number
          unidade_id: string
        }
        Update: {
          casa_id?: string
          desde?: string
          id?: never
          inicial?: boolean
          organizacao_id?: string
          provisao_de_consumos?: number
          renda_habitacional?: number
          taxa_de_servicos?: number
          unidade_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "precos_pedidos_casa_id_organizacao_id_fkey"
            columns: ["casa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "casas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "precos_pedidos_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "precos_pedidos_unidade_id_organizacao_id_fkey"
            columns: ["unidade_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["id", "organizacao_id"]
          },
        ]
      }
      proprietarios: {
        Row: {
          conjuge: Json | null
          criado_em: string
          data_nascimento: string | null
          documento: Json | null
          email: string
          estado_civil: string | null
          id: string
          morada: string | null
          naturalidade: string | null
          nif: string | null
          nome: string
          ordem: number
          organizacao_id: string
          telemovel: string
          user_id: string | null
        }
        Insert: {
          conjuge?: Json | null
          criado_em?: string
          data_nascimento?: string | null
          documento?: Json | null
          email: string
          estado_civil?: string | null
          id?: string
          morada?: string | null
          naturalidade?: string | null
          nif?: string | null
          nome: string
          ordem?: number
          organizacao_id: string
          telemovel: string
          user_id?: string | null
        }
        Update: {
          conjuge?: Json | null
          criado_em?: string
          data_nascimento?: string | null
          documento?: Json | null
          email?: string
          estado_civil?: string | null
          id?: string
          morada?: string | null
          naturalidade?: string | null
          nif?: string | null
          nome?: string
          ordem?: number
          organizacao_id?: string
          telemovel?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "proprietarios_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      rascunhos: {
        Row: {
          anexar_certificado_energetico: boolean | null
          assinado_em: string | null
          assinaturas_no_envio: Json | null
          caucao: number
          contrato_id: string | null
          criado_em: string
          duracao_meses: number
          empresa_id: string | null
          enviado_para_assinatura_em: string | null
          ficheiro_assinado: Json | null
          fim: string
          gerado_em: string | null
          id: string
          inicio: string
          interessado_id: string | null
          modelos: Json | null
          motivo_do_prazo: string | null
          organizacao_id: string
          provisao_de_consumos: number
          renda_habitacional: number
          renova_de: string | null
          taxa_de_servicos: number
          unidade_id: string
        }
        Insert: {
          anexar_certificado_energetico?: boolean | null
          assinado_em?: string | null
          assinaturas_no_envio?: Json | null
          caucao: number
          contrato_id?: string | null
          criado_em: string
          duracao_meses: number
          empresa_id?: string | null
          enviado_para_assinatura_em?: string | null
          ficheiro_assinado?: Json | null
          fim: string
          gerado_em?: string | null
          id: string
          inicio: string
          interessado_id?: string | null
          modelos?: Json | null
          motivo_do_prazo?: string | null
          organizacao_id: string
          provisao_de_consumos: number
          renda_habitacional: number
          renova_de?: string | null
          taxa_de_servicos: number
          unidade_id: string
        }
        Update: {
          anexar_certificado_energetico?: boolean | null
          assinado_em?: string | null
          assinaturas_no_envio?: Json | null
          caucao?: number
          contrato_id?: string | null
          criado_em?: string
          duracao_meses?: number
          empresa_id?: string | null
          enviado_para_assinatura_em?: string | null
          ficheiro_assinado?: Json | null
          fim?: string
          gerado_em?: string | null
          id?: string
          inicio?: string
          interessado_id?: string | null
          modelos?: Json | null
          motivo_do_prazo?: string | null
          organizacao_id?: string
          provisao_de_consumos?: number
          renda_habitacional?: number
          renova_de?: string | null
          taxa_de_servicos?: number
          unidade_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rascunhos_contrato_id_organizacao_id_fkey"
            columns: ["contrato_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "rascunhos_empresa_id_organizacao_id_fkey"
            columns: ["empresa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "rascunhos_interessado_id_organizacao_id_fkey"
            columns: ["interessado_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "interessados"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "rascunhos_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rascunhos_unidade_id_organizacao_id_fkey"
            columns: ["unidade_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "unidades"
            referencedColumns: ["id", "organizacao_id"]
          },
        ]
      }
      receitas: {
        Row: {
          autor: string
          casa_id: string
          categoria: string
          contrato_id: string | null
          criada_em: string
          criada_por: string | null
          data: string
          descricao: string
          id: string
          organizacao_id: string
          valor: number
        }
        Insert: {
          autor: string
          casa_id: string
          categoria: string
          contrato_id?: string | null
          criada_em: string
          criada_por?: string | null
          data: string
          descricao: string
          id: string
          organizacao_id: string
          valor: number
        }
        Update: {
          autor?: string
          casa_id?: string
          categoria?: string
          contrato_id?: string | null
          criada_em?: string
          criada_por?: string | null
          data?: string
          descricao?: string
          id?: string
          organizacao_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "receitas_casa_id_organizacao_id_fkey"
            columns: ["casa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "casas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "receitas_contrato_id_organizacao_id_fkey"
            columns: ["contrato_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "receitas_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      recheios: {
        Row: {
          mudado_em: string
          mudado_por: string | null
          organizacao_id: string
          recheio: Json | null
          tarifario: Json | null
        }
        Insert: {
          mudado_em?: string
          mudado_por?: string | null
          organizacao_id: string
          recheio?: Json | null
          tarifario?: Json | null
        }
        Update: {
          mudado_em?: string
          mudado_por?: string | null
          organizacao_id?: string
          recheio?: Json | null
          tarifario?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "recheios_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: true
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      recibos: {
        Row: {
          alterado_em: string | null
          apagado_em: string | null
          carregado_em: string | null
          contrato_id: string
          emitido_em: string
          ficheiro: Json
          fim: string
          id: string
          inicio: string
          numero: string
          organizacao_id: string
          valor: number
          versao: number
        }
        Insert: {
          alterado_em?: string | null
          apagado_em?: string | null
          carregado_em?: string | null
          contrato_id: string
          emitido_em: string
          ficheiro: Json
          fim: string
          id?: string
          inicio: string
          numero: string
          organizacao_id: string
          valor: number
          versao?: number
        }
        Update: {
          alterado_em?: string | null
          apagado_em?: string | null
          carregado_em?: string | null
          contrato_id?: string
          emitido_em?: string
          ficheiro?: Json
          fim?: string
          id?: string
          inicio?: string
          numero?: string
          organizacao_id?: string
          valor?: number
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "recibos_contrato_id_organizacao_id_fkey"
            columns: ["contrato_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "recibos_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      reservas: {
        Row: {
          cancelamento: Json | null
          criada_em: string
          fim: string
          id: string
          inicio: string
          inquilino_id: string
          minutos: number
          organizacao_id: string
          zona_id: string
        }
        Insert: {
          cancelamento?: Json | null
          criada_em?: string
          fim: string
          id: string
          inicio: string
          inquilino_id: string
          minutos: number
          organizacao_id: string
          zona_id: string
        }
        Update: {
          cancelamento?: Json | null
          criada_em?: string
          fim?: string
          id?: string
          inicio?: string
          inquilino_id?: string
          minutos?: number
          organizacao_id?: string
          zona_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reservas_inquilino_id_organizacao_id_fkey"
            columns: ["inquilino_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "inquilinos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "reservas_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservas_zona_id_organizacao_id_fkey"
            columns: ["zona_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "zonas"
            referencedColumns: ["id", "organizacao_id"]
          },
        ]
      }
      saidas: {
        Row: {
          chaves_em: string
          chaves_todas: boolean
          contrato_id: string
          danos: Json
          desfeita_em: string | null
          desfeita_por: string | null
          id: string
          mudada_em: string
          nota: string | null
          organizacao_id: string
          presentes: string | null
          registada_em: string
          registada_por: string | null
          vistoria_em: string | null
        }
        Insert: {
          chaves_em: string
          chaves_todas?: boolean
          contrato_id: string
          danos?: Json
          desfeita_em?: string | null
          desfeita_por?: string | null
          id?: string
          mudada_em?: string
          nota?: string | null
          organizacao_id: string
          presentes?: string | null
          registada_em?: string
          registada_por?: string | null
          vistoria_em?: string | null
        }
        Update: {
          chaves_em?: string
          chaves_todas?: boolean
          contrato_id?: string
          danos?: Json
          desfeita_em?: string | null
          desfeita_por?: string | null
          id?: string
          mudada_em?: string
          nota?: string | null
          organizacao_id?: string
          presentes?: string | null
          registada_em?: string
          registada_por?: string | null
          vistoria_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "saidas_contrato_id_organizacao_id_fkey"
            columns: ["contrato_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "contratos"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "saidas_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      superadmins: {
        Row: {
          criado_em: string
          user_id: string
        }
        Insert: {
          criado_em?: string
          user_id: string
        }
        Update: {
          criado_em?: string
          user_id?: string
        }
        Relationships: []
      }
      unidades: {
        Row: {
          area: number | null
          cama: string | null
          casa_de_banho: string | null
          casa_id: string
          exterior: string | null
          id: string
          mobilado: boolean | null
          nome: string
          ordem: number
          organizacao_id: string
          plafond_de_consumo: number
          provisao_de_consumos: number
          renda_habitacional: number
          taxa_de_servicos: number
          tipo: string
        }
        Insert: {
          area?: number | null
          cama?: string | null
          casa_de_banho?: string | null
          casa_id: string
          exterior?: string | null
          id?: string
          mobilado?: boolean | null
          nome: string
          ordem?: number
          organizacao_id: string
          plafond_de_consumo: number
          provisao_de_consumos: number
          renda_habitacional: number
          taxa_de_servicos: number
          tipo: string
        }
        Update: {
          area?: number | null
          cama?: string | null
          casa_de_banho?: string | null
          casa_id?: string
          exterior?: string | null
          id?: string
          mobilado?: boolean | null
          nome?: string
          ordem?: number
          organizacao_id?: string
          plafond_de_consumo?: number
          provisao_de_consumos?: number
          renda_habitacional?: number
          taxa_de_servicos?: number
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "unidades_casa_id_organizacao_id_fkey"
            columns: ["casa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "casas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "unidades_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      zonas: {
        Row: {
          abre: string | null
          antecedencia_maxima: number | null
          blocos: number[]
          capacidade: number | null
          casa_id: string
          descricao: string | null
          fecha: string | null
          icone: string
          id: string
          limite: Json | null
          localizacao: string | null
          nome: string
          nota: string | null
          ordem: number
          organizacao_id: string
          passo: number | null
          reservavel: boolean
          tem: string[]
          tipo: string
          tipo_de_espaco: string
        }
        Insert: {
          abre?: string | null
          antecedencia_maxima?: number | null
          blocos?: number[]
          capacidade?: number | null
          casa_id: string
          descricao?: string | null
          fecha?: string | null
          icone: string
          id?: string
          limite?: Json | null
          localizacao?: string | null
          nome: string
          nota?: string | null
          ordem?: number
          organizacao_id: string
          passo?: number | null
          reservavel: boolean
          tem?: string[]
          tipo: string
          tipo_de_espaco: string
        }
        Update: {
          abre?: string | null
          antecedencia_maxima?: number | null
          blocos?: number[]
          capacidade?: number | null
          casa_id?: string
          descricao?: string | null
          fecha?: string | null
          icone?: string
          id?: string
          limite?: Json | null
          localizacao?: string | null
          nome?: string
          nota?: string | null
          ordem?: number
          organizacao_id?: string
          passo?: number | null
          reservavel?: boolean
          tem?: string[]
          tipo?: string
          tipo_de_espaco?: string
        }
        Relationships: [
          {
            foreignKeyName: "zonas_casa_id_organizacao_id_fkey"
            columns: ["casa_id", "organizacao_id"]
            isOneToOne: false
            referencedRelation: "casas"
            referencedColumns: ["id", "organizacao_id"]
          },
          {
            foreignKeyName: "zonas_organizacao_id_fkey"
            columns: ["organizacao_id"]
            isOneToOne: false
            referencedRelation: "organizacoes"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      a_minha_conta: { Args: never; Returns: Json }
      abrir_convite: {
        Args: { chave_do_convite: string; quando: string }
        Returns: undefined
      }
      abrir_empresa: {
        Args: { chave_da_empresa: string; quando: string }
        Returns: undefined
      }
      aceitar_convite_de_acesso: {
        Args: { chave: string; so_verificar?: boolean }
        Returns: Json
      }
      acertar_as_dividas: {
        Args: { acerto: Json; contrato: string }
        Returns: string
      }
      alertas_legais_por_enviar: { Args: never; Returns: Json }
      apagar_aviso: { Args: { qual: string }; Returns: undefined }
      apagar_codigo: {
        Args: { qual: string; versao_aberta: number }
        Returns: undefined
      }
      apagar_fatura: {
        Args: { qual: string; versao_aberta: number }
        Returns: string
      }
      apagar_instrucao: {
        Args: { qual: string; versao_aberta: number }
        Returns: string
      }
      apagar_interessado: {
        Args: { nao_contactar: boolean; qual: string; versao_aberta: number }
        Returns: undefined
      }
      apagar_rascunho: {
        Args: { organizacao: string; rascunho_id: string }
        Returns: undefined
      }
      apagar_recibo: {
        Args: { qual: string; versao_aberta: number }
        Returns: string
      }
      assinar_rascunho: {
        Args: {
          assinado_em: string
          contrato: Json
          convites: Json
          documento: Json
          ficheiro: Json
          organizacao: string
          pessoas: Json
          rascunho_id: string
          renova_de: string
          titulares: Json
        }
        Returns: undefined
      }
      chave_dos_alertas_legais_confere: {
        Args: { chave: string }
        Returns: boolean
      }
      codigos_da_minha_casa: {
        Args: { organizacao: string }
        Returns: {
          apagado_em: string | null
          atualizado: string
          campos: Json
          casa_id: string
          criado_em: string
          familia: string
          id: string
          nome: string
          nota: string | null
          organizacao_id: string
          unidade_id: string | null
          versao: number
        }[]
        SetofOptions: {
          from: "*"
          to: "codigos"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      confirmar_interesse: { Args: { token_do_pedido: string }; Returns: Json }
      contas_dos_inquilinos: {
        Args: { organizacao: string }
        Returns: {
          confirmada: boolean
          inquilino_id: string
        }[]
      }
      convite_de_acesso: { Args: { chave: string }; Returns: Json }
      convite_por_token: { Args: { chave_do_convite: string }; Returns: Json }
      corrigir_ocorrencia: { Args: { ocorrencia: Json }; Returns: undefined }
      criar_organizacao: {
        Args: { nome: string; organizacao: string; papel: string }
        Returns: string
      }
      dar_conversa_por_tratada:
        | { Args: { casa: string; inquilino: string }; Returns: undefined }
        | {
            Args: { ate: string; casa: string; inquilino: string }
            Returns: undefined
          }
      desfazer_acerto_do_congelado: {
        Args: { contrato: string }
        Returns: undefined
      }
      desfazer_cessacao: { Args: { qual: string }; Returns: undefined }
      desfazer_conversa_tratada: {
        Args: { casa: string; inquilino: string }
        Returns: undefined
      }
      desfazer_devolucao: { Args: { qual: string }; Returns: undefined }
      desfazer_importacao: {
        Args: { contrato_id: string; organizacao: string }
        Returns: undefined
      }
      desfazer_liquidacao: { Args: { qual: string }; Returns: undefined }
      desfazer_pagamento_de_divida: {
        Args: { qual: string }
        Returns: undefined
      }
      desfazer_saida: { Args: { qual: string }; Returns: undefined }
      desmarcar_reserva: { Args: { qual: string }; Returns: undefined }
      eliminar_ocorrencia: { Args: { qual: string }; Returns: undefined }
      email_do_pedido: { Args: { qual: string }; Returns: Json }
      empresa_por_token: { Args: { chave_da_empresa: string }; Returns: Json }
      enviar_mensagem: { Args: { mensagem: Json }; Returns: undefined }
      enviar_mensagem_da_gestao: {
        Args: { mensagem: Json }
        Returns: undefined
      }
      fazer_acerto_do_congelado: {
        Args: { acerto: Json; contrato: string }
        Returns: number
      }
      fechar_com_dias_em_falta: {
        Args: { casa: string; mes: string; motivo: string }
        Returns: undefined
      }
      fechar_espacos: { Args: { fecho: Json }; Returns: number }
      gravar_aviso: { Args: { aviso: Json }; Returns: undefined }
      gravar_casas: {
        Args: { mudancas: Json; organizacao: string }
        Returns: undefined
      }
      gravar_casas_com_consumos: {
        Args: { mudancas: Json; organizacao: string }
        Returns: undefined
      }
      gravar_codigo: { Args: { codigo: Json }; Returns: undefined }
      gravar_fatura: { Args: { fatura: Json }; Returns: string }
      gravar_instrucao: { Args: { instrucao: Json }; Returns: string }
      gravar_interessado: { Args: { i: Json }; Returns: Json }
      gravar_ligacao_de_interesse: { Args: { l: Json }; Returns: Json }
      gravar_rascunho: {
        Args: { convites: Json; organizacao: string; rascunho: Json }
        Returns: undefined
      }
      gravar_rascunho_com_empresa: {
        Args: { convites: Json; organizacao: string; rascunho: Json }
        Returns: undefined
      }
      gravar_recibo: { Args: { recibo: Json }; Returns: string }
      guardar_convite: {
        Args: { chave_do_convite: string; novos_dados: Json; quando: string }
        Returns: undefined
      }
      guardar_modelo_proprio: {
        Args: {
          formato_do_ficheiro: string
          lugar_do_modelo: string
          nome_do_ficheiro: string
          organizacao: string
          quando: string
          texto_do_modelo: string
        }
        Returns: number
      }
      historico_dos_codigos: {
        Args: { casa: string }
        Returns: {
          accao: string
          codigo: string
          outros: string[]
          quando: string
          quem: string
          valores: string[]
        }[]
      }
      importar_contrato: {
        Args: {
          contrato: Json
          documento: Json
          organizacao: string
          pessoas: Json
          titulares: Json
        }
        Returns: undefined
      }
      interessado_para_sair: { Args: { token: string }; Returns: Json }
      interesse_por_chave: { Args: { chave_da_ligacao: string }; Returns: Json }
      levantar_ocorrencia: { Args: { ocorrencia: Json }; Returns: undefined }
      ligar_conta_ao_convite: { Args: { chave: string }; Returns: Json }
      ligar_rascunho_ao_interessado: {
        Args: {
          email_do_titular: string
          qual: string
          rascunho: string
          resposta_ate_dita: string
        }
        Returns: Json
      }
      liquidar_caucao: { Args: { liquidacao: Json }; Returns: string }
      marcar_reserva: { Args: { reserva: Json }; Returns: undefined }
      marcar_visita: {
        Args: {
          casa: string
          qual: string
          quando: string
          unidade: string
          versao_aberta: number
        }
        Returns: Json
      }
      meses_das_minhas_casas: {
        Args: { organizacao: string }
        Returns: {
          casa_id: string
          estado: string
          falta: Json
          fechado_em: string
          id: number
          limite: number
          mes: string
          total: number
          vez: number
        }[]
      }
      mudar_congelado: {
        Args: { mudanca: Json; qual: string }
        Returns: undefined
      }
      mudar_estado_do_interessado: {
        Args: {
          estado_novo: string
          motivo_dito: string
          nota: string
          qual: string
          versao_aberta: number
        }
        Returns: Json
      }
      mudar_renovacao_automatica: {
        Args: { qual: string; sim: boolean }
        Returns: undefined
      }
      mudar_retencao_do_contrato: {
        Args: { qual: string; retem: boolean }
        Returns: undefined
      }
      pedido_por_token: { Args: { token_do_pedido: string }; Returns: Json }
      preencher_convite: {
        Args: { chave_do_convite: string; novos_dados: Json; quando: string }
        Returns: undefined
      }
      preencher_empresa: {
        Args: { chave_da_empresa: string; dados: Json; quando: string }
        Returns: undefined
      }
      preparar_convite_de_acesso: {
        Args: { inquilino: string; outro?: boolean }
        Returns: Json
      }
      reabrir_fecho: { Args: { qual: string }; Returns: boolean }
      recusas_do_formulario: {
        Args: { organizacao: string }
        Returns: {
          ligacao_id: string
          recusas: number
        }[]
      }
      registar_alertas_enviados: { Args: { alertas: Json }; Returns: undefined }
      acertar_caucao: { Args: { acerto: Json }; Returns: undefined }
      encerrar_caso: { Args: { escrita: string; qual: string }; Returns: undefined }
      reabrir_caso: { Args: { qual: string }; Returns: undefined }
      recomecar_caucao: { Args: { qual: string }; Returns: undefined }
      reabrir_caucao: { Args: { qual: string }; Returns: undefined }
      registar_caucao_recebida: {
        Args: { dia: string; qual: string }
        Returns: undefined
      }
      registar_comunicacao_as_financas: {
        Args: { dia: string; qual: string }
        Returns: undefined
      }
      registar_devolucao: { Args: { devolucao: Json }; Returns: string }
      registar_divida_paga: {
        Args: { dia: string; qual: string }
        Returns: undefined
      }
      registar_interesse: {
        Args: {
          armadilha: string
          chave_da_ligacao: string
          dados: Json
          origem: string
          segundos: number
        }
        Returns: Json
      }
      registar_movimento: { Args: { m: Json }; Returns: Json }
      registar_pagamento_de_divida: {
        Args: { pagamento: Json }
        Returns: string
      }
      registar_renovacao: {
        Args: {
          aditamento: string
          anterior: string
          novo: string
          novo_fim: string
        }
        Returns: undefined
      }
      registar_saida: { Args: { saida: Json }; Returns: string }
      regulamento_da_casa: { Args: { chave: string }; Returns: Json }
      recebido_da_casa_a_venda: { Args: never; Returns: Json }
      rendas_da_casa_a_venda: { Args: never; Returns: Json }
      resultado_da_visita: {
        Args: {
          nota: string
          qual: string
          resultado: string
          versao_aberta: number
        }
        Returns: Json
      }
      sair_do_interesse: { Args: { token: string }; Returns: Json }
      terminar_contrato: { Args: { cessacao: Json }; Returns: number }
      usar_dados_do_pedido: {
        Args: { movimento: string; qual: string; versao_aberta: number }
        Returns: Json
      }
      valores_dos_codigos: {
        Args: { casa: string }
        Returns: {
          campos: Json
          id: string
          nota: string
          versao: number
        }[]
      }
      verificar_ligacao_ao_convite: { Args: { chave: string }; Returns: Json }
      vizinhos: { Args: never; Returns: Json }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
