"use strict";

const $ = id => document.getElementById(id);
const config = window.TECKPINK_SUPABASE_CONFIG || {};
const LEGACY_STORAGE_KEY = "teckpink_financeiro_v1";
let supabaseClient = null;
let lancamentos = [];
let editandoId = null;
let usuarioId = null;

try {
  if (config.url && config.anonKey && window.supabase?.createClient) {
    supabaseClient = window.supabase.createClient(config.url, config.anonKey);
  }
} catch (erro) {
  console.error("Configuração do Supabase inválida.", erro);
}

const moeda = valor => Number(valor || 0).toLocaleString("pt-BR", {
  style: "currency",
  currency: "BRL"
});

const dataHoje = () => {
  const data = new Date();
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;
};

const dataValida = data =>
  typeof data === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(data) &&
  !Number.isNaN(Date.parse(`${data}T00:00:00Z`)) &&
  new Date(`${data}T00:00:00Z`).toISOString().slice(0, 10) === data;

const mesDaData = data => data ? data.slice(0, 7) : "";

const nomeMes = chave => {
  if (!chave) return "";
  const [ano, mes] = chave.split("-");
  return new Date(Number(ano), Number(mes) - 1, 1).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric"
  });
};

function mostrarStatus(elemento, mensagem = "", tipo = "") {
  elemento.textContent = mensagem;
  elemento.className = tipo ? `note ${tipo}` : "note";
}

function lancamentoValido(item) {
  return item &&
    typeof item.id === "string" &&
    typeof item.descricao === "string" &&
    item.descricao.trim().length > 0 &&
    item.descricao.length <= 80 &&
    Number.isFinite(Number(item.valor)) &&
    Number(item.valor) > 0 &&
    (item.tipo === "receita" || item.tipo === "despesa") &&
    dataValida(item.data);
}

async function importarDadosLocais() {
  const chaveMigracao = `teckpink_financeiro_migrado_${usuarioId}`;
  if (localStorage.getItem(chaveMigracao)) return;

  const antigos = JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY) || "[]");
  if (!Array.isArray(antigos) || !antigos.length) {
    localStorage.setItem(chaveMigracao, "sim");
    return;
  }

  const validos = antigos.filter(lancamentoValido).map(item => ({
    id: item.id,
    descricao: item.descricao.trim(),
    valor: Number(item.valor),
    tipo: item.tipo,
    categoria: typeof item.categoria === "string" && item.categoria.trim()
      ? item.categoria.trim()
      : "Outros",
    periodicidade: item.periodicidade === "fixo" ? "fixo" : "variavel",
    data: item.data
  }));
  if (!validos.length) {
    localStorage.setItem(chaveMigracao, "sim");
    return;
  }

  if (!confirm(`Encontramos ${validos.length} lançamentos antigos salvos neste navegador. Deseja mesclá-los à conta compartilhada?`)) {
    localStorage.setItem(chaveMigracao, "ignorado");
    return;
  }

  const { error } = await supabaseClient
    .from("lancamentos")
    .upsert(validos, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw error;
  localStorage.setItem(chaveMigracao, "sim");
}

async function carregarDados() {
  if (!supabaseClient || !usuarioId) return;
  const idDaSessao = usuarioId;
  mostrarStatus($("appStatus"), "Atualizando dados...");
  const { data: membership, error: membershipError } = await supabaseClient
    .from("finance_members")
    .select("user_id")
    .maybeSingle();
  if (membershipError) throw membershipError;
  if (!membership) throw new Error("Esta conta ainda não foi autorizada para acessar os dados compartilhados.");
  await importarDadosLocais();

  const { data, error } = await supabaseClient
    .from("lancamentos")
    .select("id, descricao, valor, tipo, categoria, periodicidade, data")
    .order("data", { ascending: false });

  if (error) throw error;
  if (idDaSessao !== usuarioId) return;

  lancamentos = (data || []).filter(lancamentoValido).map(item => ({
    ...item,
    valor: Number(item.valor),
    categoria: typeof item.categoria === "string" ? item.categoria : "Outros",
    periodicidade: item.periodicidade === "fixo" ? "fixo" : "variavel"
  }));
  mostrarStatus($("appStatus"));
  renderizar();
}

function preencherMeses() {
  const meses = [...new Set(lancamentos.map(item => mesDaData(item.data)))].sort().reverse();
  const filtros = [$("filtroMes"), $("mesResumo")];

  filtros.forEach((select, indice) => {
    const anterior = select.value;
    select.innerHTML = indice === 0
      ? '<option value="">Todos os meses</option>'
      : '<option value="todos">Todo o período</option>';

    meses.forEach(mes => {
      const opcao = document.createElement("option");
      opcao.value = mes;
      opcao.textContent = nomeMes(mes);
      select.appendChild(opcao);
    });

    if ([...select.options].some(opcao => opcao.value === anterior)) {
      select.value = anterior;
    }
  });
}

function totais(lista) {
  const receitas = lista
    .filter(item => item.tipo === "receita")
    .reduce((soma, item) => soma + item.valor, 0);
  const despesas = lista
    .filter(item => item.tipo === "despesa")
    .reduce((soma, item) => soma + item.valor, 0);
  return { receitas, despesas, saldo: receitas - despesas };
}

function renderizar() {
  preencherMeses();
  const mesFiltro = $("filtroMes").value;
  const tipoFiltro = $("filtroTipo").value;
  const filtrados = lancamentos
    .filter(item =>
      (!mesFiltro || mesDaData(item.data) === mesFiltro) &&
      (!tipoFiltro || item.tipo === tipoFiltro)
    )
    .sort((a, b) => b.data.localeCompare(a.data) || b.id.localeCompare(a.id));

  const totaisFiltrados = totais(filtrados);
  $("saldo").textContent = moeda(totaisFiltrados.saldo);
  $("saldo").className = totaisFiltrados.saldo < 0 ? "red" : "blue";
  $("receitas").textContent = moeda(totaisFiltrados.receitas);
  $("despesas").textContent = moeda(totaisFiltrados.despesas);
  $("quantidade").textContent = filtrados.length;

  const periodo = $("mesResumo").value;
  const doResumo = periodo === "todos"
    ? lancamentos
    : lancamentos.filter(item => mesDaData(item.data) === periodo);
  const resumo = totais(doResumo);
  const fixas = doResumo
    .filter(item => item.tipo === "despesa" && item.periodicidade === "fixo")
    .reduce((soma, item) => soma + item.valor, 0);
  const variaveis = doResumo
    .filter(item => item.tipo === "despesa" && item.periodicidade !== "fixo")
    .reduce((soma, item) => soma + item.valor, 0);

  $("resReceitas").textContent = moeda(resumo.receitas);
  $("resDespesas").textContent = moeda(resumo.despesas);
  $("fixas").textContent = moeda(fixas);
  $("variaveis").textContent = moeda(variaveis);
  $("resultado").textContent = moeda(resumo.saldo);
  $("resultado").className = resumo.saldo < 0 ? "red" : "green";

  const total = resumo.receitas + resumo.despesas;
  $("barraReceita").style.width = total ? `${resumo.receitas / total * 100}%` : "0%";
  $("barraDespesa").style.width = total ? `${resumo.despesas / total * 100}%` : "0%";

  const lista = $("lista");
  lista.innerHTML = "";
  if (!filtrados.length) {
    lista.innerHTML = '<div class="empty">Nenhuma movimentação neste filtro.</div>';
    return;
  }

  filtrados.forEach(item => {
    const linha = document.createElement("div");
    linha.className = "item";

    const info = document.createElement("div");
    info.className = "item-info";
    const titulo = document.createElement("strong");
    titulo.textContent = item.descricao;
    const detalhe = document.createElement("small");
    const [ano, mes, dia] = item.data.split("-");
    detalhe.textContent = `${dia}/${mes}/${ano} • ${item.categoria} • ${item.periodicidade === "fixo" ? "Fixo" : "Variável"}`;
    info.append(titulo, detalhe);

    const direita = document.createElement("div");
    direita.className = "item-right";
    const valor = document.createElement("b");
    valor.className = item.tipo === "receita" ? "green" : "red";
    valor.textContent = `${item.tipo === "receita" ? "+" : "−"} ${moeda(item.valor)}`;

    const botoes = document.createElement("div");
    const editar = document.createElement("button");
    editar.className = "secondary small";
    editar.textContent = "Editar";
    editar.type = "button";
    editar.addEventListener("click", () => editarLancamento(item.id));

    const excluir = document.createElement("button");
    excluir.className = "danger small";
    excluir.textContent = "Excluir";
    excluir.type = "button";
    excluir.style.marginLeft = "5px";
    excluir.addEventListener("click", () => excluirLancamento(item.id));

    botoes.append(editar, excluir);
    direita.append(valor, botoes);
    linha.append(info, direita);
    lista.appendChild(linha);
  });
}

function limparFormulario() {
  editandoId = null;
  $("formulario").reset();
  $("data").value = dataHoje();
  $("formTitle").textContent = "➕ Nova movimentação";
  $("saveButton").textContent = "Salvar movimentação";
  $("cancelEdit").hidden = true;
}

function editarLancamento(id) {
  const item = lancamentos.find(lancamento => lancamento.id === id);
  if (!item) return;

  editandoId = id;
  $("descricao").value = item.descricao;
  $("valor").value = item.valor;
  $("tipo").value = item.tipo;
  $("categoria").value = item.categoria;
  $("periodicidade").value = item.periodicidade;
  $("data").value = item.data;
  $("formTitle").textContent = "✏️ Editar movimentação";
  $("saveButton").textContent = "Salvar alterações";
  $("cancelEdit").hidden = false;
  abrirPagina("movimentacao");
}

function abrirPagina(nome) {
  const nomesValidos = ["inicio", "movimentacao", "resumo", "historico", "backup"];
  const pagina = nomesValidos.includes(nome) ? nome : "inicio";

  document.querySelectorAll(".page").forEach(secao => {
    secao.classList.toggle("active", secao.dataset.page === pagina);
  });
  document.querySelectorAll(".menu-item").forEach(botao => {
    const ativo = botao.dataset.page === pagina;
    botao.classList.toggle("active", ativo);
    botao.setAttribute("aria-current", ativo ? "page" : "false");
    botao.setAttribute("aria-pressed", ativo ? "true" : "false");
  });

  if (location.hash !== `#${pagina}`) {
    history.pushState(null, "", `#${pagina}`);
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function exibirSessao(session) {
  const user = session?.user;
  if (!user) {
    usuarioId = null;
    lancamentos = [];
    $("appContent").hidden = true;
    $("loginPanel").hidden = !supabaseClient;
    $("accountEmail").textContent = "";
    mostrarStatus($("authStatus"));
    return;
  }

  if (usuarioId === user.id) return;
  usuarioId = user.id;
  $("loginPanel").hidden = true;
  $("appContent").hidden = false;
  $("accountEmail").textContent = user.email || "";
  $("data").value = dataHoje();
  carregarDados().catch(erro => {
    console.error("Não foi possível carregar os lançamentos compartilhados.", erro);
    const mensagem = erro.message?.includes("não foi autorizada")
      ? "Esta conta ainda não foi autorizada pelo responsável pelo banco."
      : "Não foi possível carregar os dados. Confira a configuração do banco e a conexão.";
    mostrarStatus($("appStatus"), mensagem, "error");
  });
  abrirPagina(location.hash.slice(1) || "inicio");
}

if (supabaseClient) {
  $("loginPanel").hidden = false;
  supabaseClient.auth.onAuthStateChange((_evento, session) => {
    setTimeout(() => exibirSessao(session), 0);
  });
} else {
  $("setupMessage").hidden = false;
}

$("loginForm").addEventListener("submit", async evento => {
  evento.preventDefault();
  if (!supabaseClient) return;
  mostrarStatus($("authStatus"), "Entrando...");
  const { error } = await supabaseClient.auth.signInWithPassword({
    email: $("email").value.trim(),
    password: $("password").value
  });
  if (error) {
    console.error("Falha no login.", error);
    mostrarStatus($("authStatus"), "Não foi possível entrar. Verifique o e-mail e a senha e confirme que sua conta está autorizada.", "error");
  }
});

async function excluirLancamento(id) {
  if (!confirm("Deseja realmente excluir esta movimentação para todas as pessoas?")) return;
  const { error } = await supabaseClient.from("lancamentos").delete().eq("id", id);
  if (error) {
    console.error("Não foi possível excluir a movimentação.", error);
    mostrarStatus($("appStatus"), "Não foi possível excluir a movimentação.", "error");
    return;
  }
  if (editandoId === id) limparFormulario();
  try {
    await carregarDados();
    mostrarStatus($("appStatus"), "Movimentação excluída.", "success");
  } catch (erro) {
    console.error("Movimentação excluída, mas a lista não pôde ser atualizada.", erro);
    mostrarStatus($("appStatus"), "A movimentação foi excluída, mas não foi possível atualizar a lista.", "error");
  }
}

document.querySelectorAll(".menu-item").forEach(botao => {
  botao.addEventListener("click", () => abrirPagina(botao.dataset.page));
});

window.addEventListener("popstate", () => {
  abrirPagina(location.hash.slice(1) || "inicio");
});

window.addEventListener("hashchange", () => {
  abrirPagina(location.hash.slice(1) || "inicio");
});

$("formulario").addEventListener("submit", async evento => {
  evento.preventDefault();
  const descricao = $("descricao").value.trim();
  const valor = Number($("valor").value);
  const data = $("data").value;

  if (!descricao || descricao.length > 80 || !Number.isFinite(valor) || valor <= 0 || !dataValida(data)) {
    alert("Preencha a descrição, um valor maior que zero e uma data válida.");
    return;
  }

  const item = {
    id: editandoId || globalThis.crypto?.randomUUID?.() || `${Date.now()}${Math.random()}`,
    descricao,
    valor,
    tipo: $("tipo").value,
    categoria: $("categoria").value,
    periodicidade: $("periodicidade").value,
    data
  };

  const { error } = await supabaseClient.from("lancamentos").upsert(item);
  if (error) {
    console.error("Não foi possível salvar a movimentação compartilhada.", error);
    mostrarStatus($("appStatus"), "Não foi possível salvar. Verifique sua conexão e tente novamente.", "error");
    return;
  }

  limparFormulario();
  try {
    await carregarDados();
    mostrarStatus($("appStatus"), "Movimentação salva para as contas compartilhadas.", "success");
  } catch (erro) {
    console.error("Movimentação salva, mas a lista não pôde ser atualizada.", erro);
    mostrarStatus($("appStatus"), "A movimentação foi salva, mas não foi possível atualizar a lista.", "error");
  }
});

$("cancelEdit").addEventListener("click", limparFormulario);
$("filtroMes").addEventListener("change", renderizar);
$("filtroTipo").addEventListener("change", renderizar);
$("mesResumo").addEventListener("change", renderizar);

$("atualizar").addEventListener("click", () => {
  carregarDados().catch(erro => {
    console.error("Não foi possível atualizar os lançamentos.", erro);
    mostrarStatus($("appStatus"), "Não foi possível atualizar os dados.", "error");
  });
});

$("sair").addEventListener("click", async () => {
  const { error } = await supabaseClient.auth.signOut();
  if (error) {
    console.error("Não foi possível encerrar a sessão.", error);
    mostrarStatus($("appStatus"), "Não foi possível sair da conta.", "error");
  }
});

$("exportar").addEventListener("click", () => {
  const backup = {
    aplicativo: "TeckPink Financeiro",
    versao: 1,
    exportadoEm: new Date().toISOString(),
    lancamentos
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "backup-teckpink-financeiro.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$("importar").addEventListener("click", () => $("fileImport").click());
$("fileImport").addEventListener("change", async evento => {
  const arquivo = evento.target.files[0];
  if (!arquivo) return;

  try {
    const dados = JSON.parse(await arquivo.text());
    const lista = Array.isArray(dados) ? dados : dados.lancamentos;
    if (!Array.isArray(lista)) throw new Error("Formato de backup inválido");

    const validos = lista.filter(lancamentoValido).map(item => ({
      id: item.id,
      descricao: item.descricao.trim(),
      valor: Number(item.valor),
      tipo: item.tipo,
      categoria: typeof item.categoria === "string" && item.categoria.trim()
        ? item.categoria.trim()
        : "Outros",
      periodicidade: item.periodicidade === "fixo" ? "fixo" : "variavel",
      data: item.data
    }));

    if (!confirm(`Foram encontrados ${validos.length} lançamentos válidos. Os dados serão mesclados, sem apagar lançamentos existentes. Continuar?`)) return;
    if (validos.length) {
      const { error } = await supabaseClient
        .from("lancamentos")
        .upsert(validos, { onConflict: "id", ignoreDuplicates: true });
      if (error) throw error;
    }

    await carregarDados();
    mostrarStatus($("appStatus"), "Backup importado e mesclado com sucesso.", "success");
  } catch (erro) {
    console.error("Não foi possível importar o backup.", erro);
    mostrarStatus($("appStatus"), "Não foi possível importar. Verifique o arquivo e sua conexão.", "error");
  } finally {
    evento.target.value = "";
  }
});

if (supabaseClient) {
  supabaseClient.auth.getSession().then(({ data, error }) => {
    if (error) {
      console.error("Não foi possível verificar a sessão.", error);
      mostrarStatus($("authStatus"), "Não foi possível verificar sua sessão. Atualize a página e tente novamente.", "error");
      return;
    }
    exibirSessao(data.session);
  });
}

$("data").value = dataHoje();
renderizar();
