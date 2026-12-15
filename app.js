"use strict";

const STORAGE_KEY = "teckpink_financeiro_v1";
const $ = id => document.getElementById(id);
let lancamentos = [];
let editandoId = null;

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

function salvar() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lancamentos));
    return true;
  } catch (erro) {
    console.error("Não foi possível salvar os lançamentos neste navegador.", erro);
    alert("Não foi possível salvar os dados neste navegador. Exporte um backup e verifique o espaço disponível.");
    return false;
  }
}

function carregar() {
  try {
    const dados = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    lancamentos = Array.isArray(dados) ? dados.filter(item =>
      item &&
      typeof item.id === "string" &&
      typeof item.descricao === "string" &&
      Number.isFinite(Number(item.valor)) &&
      Number(item.valor) > 0 &&
      (item.tipo === "receita" || item.tipo === "despesa") &&
      dataValida(item.data)
    ).map(item => ({
      ...item,
      valor: Number(item.valor),
      categoria: typeof item.categoria === "string" ? item.categoria : "Outros",
      periodicidade: item.periodicidade === "fixo" ? "fixo" : "variavel"
    })) : [];
  } catch (erro) {
    console.error("Não foi possível carregar os lançamentos salvos.", erro);
    lancamentos = [];
    alert("Não foi possível carregar os dados salvos. Verifique o armazenamento do navegador.");
  }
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

document.querySelectorAll(".menu-item").forEach(botao => {
  botao.addEventListener("click", () => abrirPagina(botao.dataset.page));
});

window.addEventListener("popstate", () => {
  abrirPagina(location.hash.slice(1) || "inicio");
});

window.addEventListener("hashchange", () => {
  abrirPagina(location.hash.slice(1) || "inicio");
});

function excluirLancamento(id) {
  if (!confirm("Deseja realmente excluir esta movimentação?")) return;
  lancamentos = lancamentos.filter(item => item.id !== id);
  if (editandoId === id) limparFormulario();
  salvar();
  renderizar();
}

$("formulario").addEventListener("submit", evento => {
  evento.preventDefault();
  const descricao = $("descricao").value.trim();
  const valor = Number($("valor").value);
  const data = $("data").value;

  if (!descricao || !Number.isFinite(valor) || valor <= 0 || !dataValida(data)) {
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

  if (editandoId) {
    lancamentos = lancamentos.map(atual => atual.id === editandoId ? item : atual);
  } else {
    lancamentos.push(item);
  }

  salvar();
  limparFormulario();
  renderizar();
});

$("cancelEdit").addEventListener("click", limparFormulario);
$("filtroMes").addEventListener("change", renderizar);
$("filtroTipo").addEventListener("change", renderizar);
$("mesResumo").addEventListener("change", renderizar);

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

    const validos = lista.filter(item =>
      item &&
      typeof item.descricao === "string" &&
      item.descricao.trim().length > 0 &&
      Number.isFinite(Number(item.valor)) &&
      Number(item.valor) > 0 &&
      (item.tipo === "receita" || item.tipo === "despesa") &&
      dataValida(item.data)
    );

    if (!confirm(`Foram encontrados ${validos.length} lançamentos válidos. A importação substituirá os dados atuais. Continuar?`)) return;

    lancamentos = validos.map(item => ({
      ...item,
      id: String(item.id || `${Date.now()}${Math.random()}`),
      descricao: item.descricao.trim(),
      valor: Number(item.valor),
      categoria: typeof item.categoria === "string" && item.categoria.trim()
        ? item.categoria.trim()
        : "Outros",
      periodicidade: item.periodicidade === "fixo" ? "fixo" : "variavel"
    }));

    const salvo = salvar();
    limparFormulario();
    renderizar();
    if (salvo) alert("Backup importado com sucesso!");
  } catch (erro) {
    console.error("Não foi possível importar o backup.", erro);
    alert("Não foi possível importar. Verifique se o arquivo é um backup válido.");
  } finally {
    evento.target.value = "";
  }
});

carregar();
$("data").value = dataHoje();
renderizar();
abrirPagina(location.hash.slice(1) || "inicio");
