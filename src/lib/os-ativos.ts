import { supabase } from "@/integrations/supabase/client";

/**
 * Uma O.S. pode ter vários ativos vinculados (tabela os_ativos_vinculados).
 * O campo antigo ordens_servico.ativo_id continua guardando só o primeiro, e as
 * O.S. antigas só têm esse campo. Estas funções juntam as duas fontes.
 */

const CHUNK = 200;

/** os_id → lista de ativo_id vindos de os_ativos_vinculados */
export async function fetchVinculosAtivos(osIds: string[]): Promise<Record<string, string[]>> {
  const map: Record<string, string[]> = {};
  const unicos = Array.from(new Set(osIds.filter(Boolean)));
  for (let i = 0; i < unicos.length; i += CHUNK) {
    const { data } = await (supabase as any)
      .from("os_ativos_vinculados")
      .select("os_id, ativo_id")
      .in("os_id", unicos.slice(i, i + CHUNK));
    (data || []).forEach((v: any) => {
      if (!v.ativo_id) return;
      (map[v.os_id] ||= []);
      if (!map[v.os_id].includes(v.ativo_id)) map[v.os_id].push(v.ativo_id);
    });
  }
  return map;
}

/** Todos os ativos de uma O.S.: os vinculados + o campo antigo, sem repetir */
export function ativosDaOS(
  os: { id: string; ativo_id?: string | null },
  vinculos: Record<string, string[]>
): string[] {
  const lista = [...(vinculos[os.id] || [])];
  if (os.ativo_id && !lista.includes(os.ativo_id)) lista.unshift(os.ativo_id);
  return lista;
}

/** Carrega os vínculos e devolve as O.S. com o campo extra `ativo_ids` */
export async function comAtivosVinculados<T extends { id: string; ativo_id?: string | null }>(
  osList: T[]
): Promise<(T & { ativo_ids: string[] })[]> {
  const vinculos = await fetchVinculosAtivos(osList.map((o) => o.id));
  return osList.map((o) => ({ ...o, ativo_ids: ativosDaOS(o, vinculos) }));
}

/**
 * Filtro para usar em `.or(...)` numa consulta de ordens_servico e trazer todas
 * as O.S. ligadas a um ativo (pelo campo antigo ou pela lista de vinculados).
 */
export async function filtroOsDoAtivo(ativoId: string): Promise<string> {
  const { data } = await (supabase as any)
    .from("os_ativos_vinculados")
    .select("os_id")
    .eq("ativo_id", ativoId);
  const ids = Array.from(new Set((data || []).map((v: any) => v.os_id).filter(Boolean)));
  return ids.length > 0 ? `ativo_id.eq.${ativoId},id.in.(${ids.join(",")})` : `ativo_id.eq.${ativoId}`;
}
