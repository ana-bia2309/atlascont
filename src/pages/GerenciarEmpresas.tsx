import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { StatusDot } from "@/components/ui/status-dot";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { COMPANY_MODULES, ALL_MODULE_KEYS } from "@/lib/company-modules";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from "@/components/ui/table";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Plus, Pencil, RefreshCw, Building2, Users, Eye, Upload, X, Trash2, Download, Loader2 } from "@/lib/icons";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { exportarDadosEmpresa, type FormatoExportacao } from "@/lib/exportarEmpresa";
import { progressoTexto } from "@/components/PrimeirosPassos";
import type { ProgressoImplantacao } from "@/lib/primeirosPassos";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

const SUPER_ADMIN_EMAIL = "anafranca00@icloud.com";

interface Company {
  id: string;
  name: string;
  cnpj: string | null;
  endereco: string | null;
  telefone: string | null;
  is_active: boolean;
  created_at: string;
  owner_id: string | null;
  logo_url: string | null;
  user_count?: number;
  modulos_habilitados: string[] | null;
  plano_id: string | null;
}

interface Plano {
  id: string;
  nome: string;
  descricao: string | null;
  modulos: string[];
  valor_mensal: number | null;
}

const formatCnpj = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
};

const formatTelefone = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
};

export default function GerenciarEmpresas() {
  const { session } = useAuth();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [implantacao, setImplantacao] = useState<Record<string, ProgressoImplantacao>>({});
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [viewingOpen, setViewingOpen] = useState(false);
  const [viewing, setViewing] = useState<Company | null>(null);
  const [editing, setEditing] = useState<Company | null>(null);
  const [saving, setSaving] = useState(false);

  const [formName, setFormName] = useState("");
  const [formCnpj, setFormCnpj] = useState("");
  const [formEndereco, setFormEndereco] = useState("");
  const [formTelefone, setFormTelefone] = useState("");
  const [formAdminEmail, setFormAdminEmail] = useState("");
  const [formAdminNome, setFormAdminNome] = useState("");
  const [formLogoFile, setFormLogoFile] = useState<File | null>(null);
  const [formLogoPreview, setFormLogoPreview] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [planos, setPlanos] = useState<Plano[]>([]);
  const [formPlanoId, setFormPlanoId] = useState("");
  const [formModulos, setFormModulos] = useState<string[]>(ALL_MODULE_KEYS);

  // Gerenciar pacotes
  const [planosOpen, setPlanosOpen] = useState(false);
  const [planoEditing, setPlanoEditing] = useState<Plano | null>(null);
  const [planoFormOpen, setPlanoFormOpen] = useState(false);
  const [planoNome, setPlanoNome] = useState("");
  const [planoDescricao, setPlanoDescricao] = useState("");
  const [planoValor, setPlanoValor] = useState("");
  const [planoModulos, setPlanoModulos] = useState<string[]>([]);
  const [planoDeleting, setPlanoDeleting] = useState<Plano | null>(null);

  const isSuperAdmin = session?.user?.email === SUPER_ADMIN_EMAIL;

  const fetchPlanos = useCallback(async () => {
    const { data } = await (supabase as any)
      .from("planos_modulos").select("id, nome, descricao, modulos, valor_mensal").order("nome");
    setPlanos((data || []) as Plano[]);
  }, []);

  const fetchCompanies = useCallback(async () => {
    setLoading(true);
    try {
      const { data: companiesData, error } = await (supabase as any)
        .from("companies")
        .select("id, name, cnpj, endereco, telefone, is_active, created_at, owner_id, logo_url, modulos_habilitados, plano_id")
        .order("created_at", { ascending: false });

      if (error) throw error;

      const { data: profilesData } = await (supabase as any)
        .from("profiles")
        .select("company_id");

      const countMap: Record<string, number> = {};
      (profilesData || []).forEach((p: any) => {
        if (p.company_id) countMap[p.company_id] = (countMap[p.company_id] || 0) + 1;
      });

      // Primeiros passos de cada empresa (quanto da implantação já foi feito)
      const { data: progresso } = await (supabase as any).rpc("progresso_implantacao_todas");
      setImplantacao(Object.fromEntries((progresso || []).map((p: any) => [p.company_id, p.dados])));

      setCompanies((companiesData || []).map((c: any) => ({
        ...c,
        user_count: countMap[c.id] || 0,
      })));
    } catch (err: any) {
      toast({ title: "Erro ao carregar empresas", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isSuperAdmin) { fetchCompanies(); fetchPlanos(); }
    else setLoading(false);
  }, [isSuperAdmin, fetchCompanies, fetchPlanos]);

  const resetForm = () => {
    setFormName(""); setFormCnpj(""); setFormEndereco("");
    setFormTelefone(""); setFormAdminEmail(""); setFormAdminNome("");
    setFormLogoFile(null); setFormLogoPreview(null);
    setFormPlanoId(""); setFormModulos(ALL_MODULE_KEYS);
    setEditing(null);
  };

  const openCreate = () => { resetForm(); setDialogOpen(true); };

  const openView = (company: Company) => {
    setViewing(company);
    setViewingOpen(true);
  };

  const openEdit = (company: Company) => {
    setEditing(company);
    setFormName(company.name);
    setFormCnpj(company.cnpj ? formatCnpj(company.cnpj) : "");
    setFormEndereco(company.endereco || "");
    setFormTelefone(company.telefone ? formatTelefone(company.telefone) : "");
    setFormAdminEmail("");
    setFormAdminNome("");
    setFormLogoFile(null);
    setFormLogoPreview(company.logo_url || null);
    setFormPlanoId(company.plano_id || "");
    setFormModulos(company.modulos_habilitados ?? ALL_MODULE_KEYS);
    setDialogOpen(true);
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast({ title: "Logo muito grande", description: "Máximo 2MB.", variant: "destructive" });
      return;
    }
    setFormLogoFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => setFormLogoPreview(ev.target?.result as string);
    reader.readAsDataURL(file);
  };

  const uploadLogo = async (companyId: string): Promise<string | null> => {
    if (!formLogoFile) return null;
    setUploadingLogo(true);
    try {
      const ext = formLogoFile.name.split(".").pop();
      const path = `${companyId}/logo.${ext}`;
      const { error } = await supabase.storage
        .from("logos")
        .upload(path, formLogoFile, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from("logos").getPublicUrl(path);
      return data.publicUrl + `?t=${Date.now()}`;
    } catch (err: any) {
      toast({ title: "Erro ao fazer upload da logo", description: err.message, variant: "destructive" });
      return null;
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleRemoveLogo = async () => {
    if (!editing) return;
    await (supabase as any).from("companies").update({ logo_url: null }).eq("id", editing.id);
    setFormLogoPreview(null);
    setFormLogoFile(null);
    toast({ title: "Logo removida" });
    fetchCompanies();
  };

  const toggleModulo = (key: string, checked: boolean) => {
    setFormModulos((prev) => checked ? Array.from(new Set([...prev, key])) : prev.filter((k) => k !== key));
    setFormPlanoId(""); // mexeu à mão = personalizado
  };

  const handleSelectPlano = (id: string) => {
    if (id === "__custom__") { setFormPlanoId(""); return; }
    const plano = planos.find((p) => p.id === id);
    if (!plano) return;
    setFormPlanoId(id);
    setFormModulos(plano.modulos);
  };

  const openPlanoForm = (plano: Plano | null) => {
    setPlanoEditing(plano);
    setPlanoNome(plano?.nome || "");
    setPlanoDescricao(plano?.descricao || "");
    setPlanoValor(plano?.valor_mensal != null ? String(plano.valor_mensal) : "");
    setPlanoModulos(plano?.modulos || []);
    setPlanoFormOpen(true);
  };

  const handleSavePlano = async () => {
    if (!planoNome.trim()) { toast({ title: "Nome do pacote é obrigatório", variant: "destructive" }); return; }
    if (planoModulos.length === 0) { toast({ title: "Selecione ao menos um módulo", variant: "destructive" }); return; }
    const valor = planoValor.trim() ? Number(planoValor.replace(",", ".")) : null;
    if (valor !== null && Number.isNaN(valor)) { toast({ title: "Valor inválido", variant: "destructive" }); return; }
    const payload = { nome: planoNome.trim(), descricao: planoDescricao.trim() || null, modulos: planoModulos, valor_mensal: valor };
    const { error } = planoEditing
      ? await (supabase as any).from("planos_modulos").update(payload).eq("id", planoEditing.id)
      : await (supabase as any).from("planos_modulos").insert(payload);
    if (error) { toast({ title: "Erro ao salvar pacote", description: error.message, variant: "destructive" }); return; }
    toast({ title: planoEditing ? "Pacote atualizado" : "Pacote criado", description: planoEditing ? "Empresas que já usam este pacote não mudam automaticamente — edite a empresa para aplicar." : undefined });
    setPlanoFormOpen(false);
    fetchPlanos();
  };

  const handleDeletePlano = async () => {
    if (!planoDeleting) return;
    const { error } = await (supabase as any).from("planos_modulos").delete().eq("id", planoDeleting.id);
    if (error) toast({ title: "Erro ao excluir pacote", description: error.message, variant: "destructive" });
    else { toast({ title: "Pacote excluído" }); fetchPlanos(); fetchCompanies(); }
    setPlanoDeleting(null);
  };

  const fmtValor = (v: number | null) => v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const handleSave = async () => {
    if (!formName.trim()) {
      toast({ title: "Nome da empresa é obrigatório", variant: "destructive" });
      return;
    }
    if (formModulos.length === 0) {
      toast({ title: "Selecione ao menos um módulo para a empresa", variant: "destructive" });
      return;
    }
    if (!editing && !formAdminEmail.trim()) {
      toast({ title: "Email do administrador é obrigatório", variant: "destructive" });
      return;
    }
    if (!editing && !formAdminNome.trim()) {
      toast({ title: "Nome do administrador é obrigatório", variant: "destructive" });
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        let logoUrl = editing.logo_url;
        if (formLogoFile) {
          logoUrl = await uploadLogo(editing.id);
        }

        const { error } = await (supabase as any)
          .from("companies")
          .update({
            name: formName.trim(),
            cnpj: formCnpj.replace(/\D/g, "") || null,
            endereco: formEndereco.trim() || null,
            telefone: formTelefone.replace(/\D/g, "") || null,
            logo_url: logoUrl,
            modulos_habilitados: formModulos,
            plano_id: formPlanoId || null,
          })
          .eq("id", editing.id);

        if (error) throw error;
        toast({ title: "Empresa atualizada com sucesso" });
      } else {
        const { data: newCompany, error: companyError } = await (supabase as any)
          .from("companies")
          .insert({
            name: formName.trim(),
            cnpj: formCnpj.replace(/\D/g, "") || null,
            endereco: formEndereco.trim() || null,
            telefone: formTelefone.replace(/\D/g, "") || null,
            is_active: true,
            modulos_habilitados: formModulos,
            plano_id: formPlanoId || null,
          })
          .select("id")
          .single();

        if (companyError) throw companyError;

        let logoUrl = null;
        if (formLogoFile) {
          logoUrl = await uploadLogo(newCompany.id);
          if (logoUrl) {
            await (supabase as any).from("companies").update({ logo_url: logoUrl }).eq("id", newCompany.id);
          }
        }

        const { data, error: fnError } = await supabase.functions.invoke("invite-user", {
          body: {
            nome: formAdminNome.trim(),
            email: formAdminEmail.trim(),
            role: "administrador",
            company_id: newCompany.id,
            redirectTo: `${window.location.origin}/auth/callback`,
          },
        });

        if (fnError || data?.error) {
          await (supabase as any).from("companies").delete().eq("id", newCompany.id);
          throw new Error(data?.error || fnError?.message || "Falha ao enviar o convite");
        }

        await (supabase as any).from("companies").update({ owner_id: data?.userId || null }).eq("id", newCompany.id);

        toast({
          title: "Empresa criada com sucesso!",
          description: `Convite enviado para ${formAdminEmail.trim()}.`,
        });
      }

      setDialogOpen(false);
      resetForm();
      fetchCompanies();
    } catch (err: any) {
      toast({ title: "Erro ao salvar empresa", description: err.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const [deleting, setDeleting] = useState<Company | null>(null);

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      const { data, error } = await supabase.functions.invoke("delete-company", {
        body: { company_id: deleting.id },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast({ title: "Empresa excluída", description: `"${deleting.name}" e todos os dados vinculados foram removidos.` });
      fetchCompanies();
    } catch (err: any) {
      toast({ title: "Erro ao excluir empresa", description: err.message, variant: "destructive" });
    }
    setDeleting(null);
  };

  const [exportandoId, setExportandoId] = useState<string | null>(null);

  const handleExportar = async (company: Company, formato: FormatoExportacao) => {
    setExportandoId(company.id);
    toast({ title: "Preparando a exportação…", description: `Juntando todos os dados de ${company.name}. Pode levar alguns segundos.` });
    try {
      const { tabelas } = await exportarDadosEmpresa(company, formato);
      toast({
        title: "Exportação concluída",
        description: formato === "xlsx"
          ? `Planilha com ${tabelas} tabelas baixada.`
          : "Arquivo completo (JSON) baixado.",
      });
    } catch (e: any) {
      toast({ title: "Não foi possível exportar", description: e?.message || String(e), variant: "destructive" });
    } finally {
      setExportandoId(null);
    }
  };

  const handleToggleActive = async (company: Company) => {
    const { error } = await (supabase as any)
      .from("companies")
      .update({ is_active: !company.is_active })
      .eq("id", company.id);

    if (error) {
      toast({ title: "Erro ao atualizar status", description: error.message, variant: "destructive" });
    } else {
      toast({ title: company.is_active ? "Empresa desativada" : "Empresa reativada" });
      fetchCompanies();
    }
  };

  const fmtDate = (d: string) => {
    try { return format(new Date(d), "dd/MM/yyyy"); } catch { return "—"; }
  };

  if (!isSuperAdmin) {
    return (
      <div className="flex items-center justify-center py-20 text-muted-foreground">
        Acesso restrito.
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        className="mb-6"
        title="Gerenciar Empresas"
        description="Painel exclusivo do Super Admin."
        actions={
          <>
            <Button variant="outline" size="icon" onClick={fetchCompanies} title="Atualizar">
              <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            </Button>
            <Button variant="outline" onClick={() => setPlanosOpen(true)}>
              Pacotes
            </Button>
            <Button onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" /> Nova Empresa
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="rounded-lg border bg-card p-4">
          <p className="text-sm text-muted-foreground">Total de Empresas</p>
          <p className="text-3xl font-bold">{companies.length}</p>
        </div>
        <div className="rounded-lg border bg-card p-4">
          <StatusDot tone="sucesso" className="text-sm font-normal text-muted-foreground">Empresas Ativas</StatusDot>
          <p className="text-3xl font-bold">{companies.filter(c => c.is_active).length}</p>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-28 w-full rounded-lg" />)}
        </div>
      ) : companies.length === 0 ? (
        <EmptyState icon={Building2} title="Nenhuma empresa cadastrada" />
      ) : (
        <div className="rounded-lg border bg-card overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Logo</TableHead>
                <TableHead>Empresa</TableHead>
                <TableHead>CNPJ</TableHead>
                <TableHead>Telefone</TableHead>
                <TableHead>Usuários</TableHead>
                <TableHead title="Primeiros passos concluídos: unidades, equipamentos, equipe, QR Codes, preventiva e links">Implantação</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Criada em</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {companies.map((company) => (
                <TableRow key={company.id}>
                  <TableCell>
                    {company.logo_url ? (
                      <img src={company.logo_url} alt={company.name} className="h-8 w-8 rounded object-contain border" />
                    ) : (
                      <div className="h-8 w-8 rounded border bg-muted flex items-center justify-center">
                        <Building2 className="h-4 w-4 text-muted-foreground" />
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <div>
                      <p className="font-medium">{company.name}</p>
                      {company.endereco && (
                        <p className="text-xs text-muted-foreground truncate max-w-[200px]">{company.endereco}</p>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {company.cnpj ? formatCnpj(company.cnpj) : "—"}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {company.telefone ? formatTelefone(company.telefone) : "—"}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="text-sm">{company.user_count}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    {(() => {
                      const p = progressoTexto(implantacao[company.id], company.modulos_habilitados);
                      if (!p) return <span className="text-sm text-muted-foreground">—</span>;
                      return <StatusDot tone={p.completo ? "sucesso" : "atencao"}>{p.completo ? "Concluída" : p.texto}</StatusDot>;
                    })()}
                  </TableCell>
                  <TableCell>
                    <button
                      type="button"
                      className="cursor-pointer rounded hover:opacity-80"
                      onClick={() => handleToggleActive(company)}
                      title="Clique para ativar/inativar"
                    >
                      <StatusDot tone={company.is_active ? "sucesso" : "apagado"}>
                        {company.is_active ? "Ativa" : "Inativa"}
                      </StatusDot>
                    </button>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{fmtDate(company.created_at)}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-0.5">
                      <Button variant="ghost" size="icon" onClick={() => openView(company)} title="Ver detalhes">
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => openEdit(company)} title="Editar">
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" title="Exportar todos os dados" disabled={exportandoId === company.id}>
                            {exportandoId === company.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-60">
                          <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">Exportar todos os dados</DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onClick={() => handleExportar(company, "xlsx")}>
                            Planilha (Excel)
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleExportar(company, "json")}>
                            Arquivo completo (JSON)
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                      {company.id !== "6a0001d2-7c27-4659-ad1f-e8d5aa7cad7f" ? (
                        <Button variant="ghost" size="icon" onClick={() => setDeleting(company)} title="Excluir empresa">
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      ) : (
                        <Button variant="ghost" size="icon" disabled title="Empresa principal — protegida">
                          <Trash2 className="h-4 w-4 text-muted-foreground/40" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Dialog Visualizar */}
      <Dialog open={viewingOpen} onOpenChange={(open) => { if (!open) { setViewingOpen(false); setViewing(null); } }}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Detalhes da Empresa</DialogTitle>
            <DialogDescription className="sr-only">Informações da empresa.</DialogDescription>
          </DialogHeader>
          {viewing && (
            <div className="space-y-3 py-2 text-sm">
              {viewing.logo_url && (
                <div className="flex justify-center py-2">
                  <img src={viewing.logo_url} alt={viewing.name} className="h-16 object-contain" />
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <span className="text-muted-foreground">Nome:</span>{" "}
                  <span className="font-medium">{viewing.name}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">CNPJ:</span>{" "}
                  <span className="font-medium">{viewing.cnpj ? formatCnpj(viewing.cnpj) : "—"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Telefone:</span>{" "}
                  <span className="font-medium">{viewing.telefone ? formatTelefone(viewing.telefone) : "—"}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-muted-foreground">Endereço:</span>{" "}
                  <span className="font-medium">{viewing.endereco || "—"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Usuários:</span>{" "}
                  <span className="font-medium">{viewing.user_count}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Status:</span>{" "}
                  <StatusDot tone={viewing.is_active ? "sucesso" : "apagado"}>
                    {viewing.is_active ? "Ativa" : "Inativa"}
                  </StatusDot>
                </div>
                <div className="col-span-2">
                  <span className="text-muted-foreground">Módulos liberados:</span>{" "}
                  <span className="font-medium">
                    {viewing.modulos_habilitados == null
                      ? "Todos"
                      : COMPANY_MODULES.filter((m) => viewing.modulos_habilitados!.includes(m.key)).map((m) => m.label).join(", ") || "Nenhum"}
                  </span>
                  {viewing.plano_id && planos.find((p) => p.id === viewing.plano_id) && (
                    <span className="text-muted-foreground"> (pacote {planos.find((p) => p.id === viewing.plano_id)!.nome})</span>
                  )}
                </div>
                <div>
                  <span className="text-muted-foreground">Criada em:</span>{" "}
                  <span className="font-medium">{fmtDate(viewing.created_at)}</span>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setViewingOpen(false)}>Fechar</Button>
            {viewing && (
              <Button onClick={() => { setViewingOpen(false); openEdit(viewing); }}>Editar</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmação de exclusão */}
      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir empresa "{deleting?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. A empresa será removida permanentemente do sistema.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog Criar/Editar */}
      <Dialog open={dialogOpen} onOpenChange={(open) => { if (!open) { setDialogOpen(false); resetForm(); } }}>
        <DialogContent className="sm:max-w-[480px] max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar Empresa" : "Nova Empresa"}</DialogTitle>
            <DialogDescription className="sr-only">
              Formulário para {editing ? "editar" : "cadastrar"} empresa.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-medium mb-1 block">Nome da Empresa *</label>
              <Input value={formName} onChange={(e) => setFormName(e.target.value)} placeholder="Ex: Empresa ABC Ltda" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">CNPJ</label>
              <Input value={formCnpj} onChange={(e) => setFormCnpj(formatCnpj(e.target.value))} placeholder="00.000.000/0000-00" maxLength={18} />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Endereço</label>
              <Input value={formEndereco} onChange={(e) => setFormEndereco(e.target.value)} placeholder="Rua, número, cidade - UF" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Telefone</label>
              <Input value={formTelefone} onChange={(e) => setFormTelefone(formatTelefone(e.target.value))} placeholder="(00) 00000-0000" maxLength={15} />
            </div>

            {/* Logo upload */}
            <div>
              <label className="text-sm font-medium mb-1 block">Logo da Empresa</label>
              {formLogoPreview ? (
                <div className="flex items-center gap-3 p-3 border rounded-lg">
                  <img src={formLogoPreview} alt="Preview" className="h-12 object-contain" />
                  <div className="flex-1">
                    <p className="text-xs text-muted-foreground">Logo carregada</p>
                  </div>
                  <div className="flex gap-1">
                    <label className="cursor-pointer">
                      <input type="file" accept="image/*" onChange={handleLogoChange} className="hidden" />
                      <Button variant="outline" size="sm" type="button" asChild>
                        <span><Upload className="h-3.5 w-3.5 mr-1" /> Trocar</span>
                      </Button>
                    </label>
                    {editing && (
                      <Button variant="ghost" size="sm" onClick={handleRemoveLogo} className="text-destructive">
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <label className="cursor-pointer">
                  <input type="file" accept="image/*" onChange={handleLogoChange} className="hidden" />
                  <div className="flex items-center gap-2 p-3 border border-dashed rounded-lg hover:bg-muted/30 transition-colors">
                    <Upload className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">Clique para fazer upload da logo (máx. 2MB)</span>
                  </div>
                </label>
              )}
            </div>

            <div className="border-t pt-4">
              <p className="text-sm font-medium mb-1">Pacote e módulos liberados</p>
              <p className="text-xs text-muted-foreground mb-3">
                O que não for marcado fica oculto e bloqueado para esta empresa (o Dashboard é sempre liberado).
              </p>
              <Select value={formPlanoId || "__custom__"} onValueChange={handleSelectPlano}>
                <SelectTrigger><SelectValue placeholder="Escolha um pacote" /></SelectTrigger>
                <SelectContent>
                  {planos.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.nome}{p.valor_mensal != null ? ` — ${fmtValor(p.valor_mensal)}/mês` : ""}</SelectItem>
                  ))}
                  <SelectItem value="__custom__">Personalizado</SelectItem>
                </SelectContent>
              </Select>
              <div className="mt-3 space-y-2">
                {COMPANY_MODULES.map((m) => (
                  <label key={m.key} className="flex items-start gap-2 rounded-md border p-2.5 cursor-pointer hover:bg-muted/30">
                    <Checkbox checked={formModulos.includes(m.key)} onCheckedChange={(c) => toggleModulo(m.key, c === true)} className="mt-0.5" />
                    <span>
                      <span className="text-sm font-medium block">{m.label}</span>
                      <span className="text-xs text-muted-foreground">{m.description}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {!editing && (
              <div className="border-t pt-4">
                <p className="text-sm font-medium mb-3">Administrador Inicial</p>
                <p className="text-xs text-muted-foreground bg-muted/50 rounded-md p-3 mb-3">
                  Um e-mail de convite será enviado para o administrador definir sua senha.
                </p>
                <div className="space-y-3">
                  <div>
                    <label className="text-sm font-medium mb-1 block">Nome do Administrador *</label>
                    <Input value={formAdminNome} onChange={(e) => setFormAdminNome(e.target.value)} placeholder="Nome completo" />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1 block">Email do Administrador *</label>
                    <Input type="email" value={formAdminEmail} onChange={(e) => setFormAdminEmail(e.target.value)} placeholder="admin@empresa.com" />
                  </div>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setDialogOpen(false); resetForm(); }}>Cancelar</Button>
            <Button onClick={handleSave} disabled={saving || uploadingLogo}>
              {saving || uploadingLogo ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Pacotes */}
      <Dialog open={planosOpen} onOpenChange={setPlanosOpen}>
        <DialogContent className="sm:max-w-[560px] max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Pacotes</DialogTitle>
            <DialogDescription>Combinações de módulos e o valor de cada uma, para escolher ao criar uma empresa.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            {planos.length === 0 && <p className="text-sm text-muted-foreground">Nenhum pacote cadastrado.</p>}
            {planos.map((p) => (
              <div key={p.id} className="flex items-center gap-3 rounded-lg border p-3">
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm">{p.nome} <span className="text-muted-foreground font-normal">· {fmtValor(p.valor_mensal)}/mês</span></p>
                  <p className="text-xs text-muted-foreground truncate">
                    {COMPANY_MODULES.filter((m) => p.modulos.includes(m.key)).map((m) => m.label).join(", ")}
                  </p>
                </div>
                <Button variant="ghost" size="icon" onClick={() => openPlanoForm(p)}><Pencil className="h-4 w-4" /></Button>
                <Button variant="ghost" size="icon" className="text-destructive" onClick={() => setPlanoDeleting(p)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPlanosOpen(false)}>Fechar</Button>
            <Button onClick={() => openPlanoForm(null)}><Plus className="mr-2 h-4 w-4" /> Novo pacote</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={planoFormOpen} onOpenChange={setPlanoFormOpen}>
        <DialogContent className="sm:max-w-[480px] max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{planoEditing ? "Editar pacote" : "Novo pacote"}</DialogTitle>
            <DialogDescription className="sr-only">Formulário de pacote.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-medium mb-1 block">Nome *</label>
              <Input value={planoNome} onChange={(e) => setPlanoNome(e.target.value)} placeholder="Ex: Essencial" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Descrição</label>
              <Input value={planoDescricao} onChange={(e) => setPlanoDescricao(e.target.value)} placeholder="Opcional" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">Valor mensal (R$)</label>
              <Input value={planoValor} onChange={(e) => setPlanoValor(e.target.value)} placeholder="0,00" inputMode="decimal" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium block">Módulos incluídos *</label>
              {COMPANY_MODULES.map((m) => (
                <label key={m.key} className="flex items-start gap-2 rounded-md border p-2.5 cursor-pointer hover:bg-muted/30">
                  <Checkbox
                    checked={planoModulos.includes(m.key)}
                    onCheckedChange={(c) => setPlanoModulos((prev) => c === true ? Array.from(new Set([...prev, m.key])) : prev.filter((k) => k !== m.key))}
                    className="mt-0.5"
                  />
                  <span>
                    <span className="text-sm font-medium block">{m.label}</span>
                    <span className="text-xs text-muted-foreground">{m.description}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPlanoFormOpen(false)}>Cancelar</Button>
            <Button onClick={handleSavePlano}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!planoDeleting} onOpenChange={(open) => !open && setPlanoDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir pacote "{planoDeleting?.nome}"?</AlertDialogTitle>
            <AlertDialogDescription>
              As empresas que usam este pacote continuam com os módulos que já têm; só deixam de estar associadas a ele.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeletePlano} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}