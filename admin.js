/* ==================== PAINEL ADMINISTRATIVO ====================
   Lê e grava tudo pelo objeto Loja (store.js), o mesmo que a loja usa.
   Por isso, editar um produto aqui muda a vitrine, e um pedido feito na
   loja aparece aqui.

   Seções: Visão geral, Produtos (CRUD), Pedidos, Configurações. */
(() => {
    'use strict';

    /* ATENÇÃO: isto NÃO é segurança. Qualquer pessoa consegue ler este arquivo
       e ver a senha, ou simplesmente digitar sessionStorage no console. Serve
       só para a demonstração. Num sistema real o login é validado por um
       servidor (que devolve um token) e as rotas do admin são protegidas lá. */
    const ADMIN_USUARIO = 'admin';
    const ADMIN_SENHA = 'admin123';
    const SESSAO = 'cabana-admin:sessao';

    const STATUS = { pago: 'Pago', enviado: 'Enviado', entregue: 'Entregue', cancelado: 'Cancelado' };
    const ESTOQUE_BAIXO = 5;
    const PREFIXOS = { barracas: 'brc', pesca: 'pes', iluminacao: 'ilu', mochilas: 'moc', cozinha: 'coz', ferramentas: 'fer' };
    const VIEWS = ['dashboard', 'produtos', 'pedidos', 'config'];
    const TITULOS = { dashboard: 'Visão geral', produtos: 'Produtos', pedidos: 'Pedidos', config: 'Configurações' };

    const $ = (seletor, raiz = document) => raiz.querySelector(seletor);
    const $$ = (seletor, raiz = document) => [...raiz.querySelectorAll(seletor)];
    const fmt = (centavos) => brl.format(centavos / 100);
    const fmtData = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    const nomeCategoria = (slug) => CATEGORIAS.find(c => c.slug === slug)?.rotulo ?? 'Outros';
    const emCentavos = (reais) => Math.round(reais * 100);

    let viewAtual = 'dashboard';
    let primeiraRota = true;

    /* ---------- Avisos (toast) ---------- */
    let timerToast;
    function toast(mensagem) {
        const el = $('#toast');
        el.textContent = mensagem;
        el.classList.add('show');
        clearTimeout(timerToast);
        timerToast = setTimeout(() => el.classList.remove('show'), 3200);
    }

    /* ---------- Diálogos ---------- */
    const dlgProduto = criarDialogo($('#produto-modal'));
    const dlgPedido = criarDialogo($('#pedido-modal'));
    let resolverConfirmacao = null;
    const dlgConfirmar = criarDialogo($('#confirm-modal'), {
        aoFechar: () => { if (resolverConfirmacao) { resolverConfirmacao(false); resolverConfirmacao = null; } }
    });

    // Devolve uma Promise: true se a pessoa confirmou, false se cancelou ou fechou
    function confirmar({ titulo, texto, rotuloOk = 'Confirmar' }) {
        return new Promise((resolve) => {
            $('#confirm-titulo').textContent = titulo;
            $('#confirm-texto').textContent = texto;
            $('#confirm-ok').textContent = rotuloOk;
            resolverConfirmacao = resolve;
            dlgConfirmar.abrir();
        });
    }

    $('#confirm-ok').addEventListener('click', () => {
        const resolve = resolverConfirmacao;
        resolverConfirmacao = null;      // evita que aoFechar responda "false"
        dlgConfirmar.fechar();
        if (resolve) resolve(true);
    });

    const algumModalAberto = () => dlgProduto.aberto || dlgPedido.aberto || dlgConfirmar.aberto;

    /* ---------- Login (demonstração) ---------- */
    function mostrarApp(logado) {
        $('#login-view').hidden = logado;
        $('#app').hidden = !logado;
        if (logado) rota();
        else $('#login-user').focus();
    }

    $('#login-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const ok = $('#login-user').value.trim() === ADMIN_USUARIO && $('#login-pass').value === ADMIN_SENHA;
        if (!ok) {
            $('#login-erro').textContent = 'Usuário ou senha incorretos.';
            $('#login-pass').value = '';
            $('#login-pass').focus();
            return;
        }
        $('#login-erro').textContent = '';
        sessionStorage.setItem(SESSAO, '1');
        mostrarApp(true);
    });

    $('#logout').addEventListener('click', () => {
        sessionStorage.removeItem(SESSAO);
        $('#login-pass').value = '';
        history.replaceState(null, '', location.pathname);
        mostrarApp(false);
    });

    /* ---------- Menu de três pontinhos (celular) ---------- */
    const lateral = $('#shell-side');
    const botaoMenu = $('#menu-toggle');

    const painel = $('#shell-menu');

    function menuMobile(abrir, devolverFoco = false) {
        // O painel é "fixed" (mais estável no Safari do iPhone que "absolute" dentro de "sticky"):
        // posicionamos logo abaixo da barra de topo na hora de abrir.
        painel.style.top = abrir ? `${Math.round(lateral.getBoundingClientRect().bottom) + 6}px` : '';
        lateral.classList.toggle('is-open', abrir);
        botaoMenu.setAttribute('aria-expanded', String(abrir));
        botaoMenu.setAttribute('aria-label', abrir ? 'Fechar menu' : 'Abrir menu');
        if (!abrir && devolverFoco) botaoMenu.focus();
    }

    botaoMenu.addEventListener('click', () => menuMobile(!lateral.classList.contains('is-open')));

    // Escolheu uma seção (ou Sair / Ver loja)? O menu fecha sozinho
    painel.addEventListener('click', (e) => { if (e.target.closest('a, button')) menuMobile(false); });

    // Tocou fora do menu: fecha. Usamos pointerdown porque no iOS o "click" não
    // dispara em elementos que não são links/botões.
    document.addEventListener('pointerdown', (e) => {
        if (lateral.classList.contains('is-open') && !lateral.contains(e.target)) menuMobile(false);
    });

    // Girou o celular ou voltou ao desktop: fecha para não ficar mal posicionado
    window.addEventListener('resize', () => { if (lateral.classList.contains('is-open')) menuMobile(false); });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && lateral.classList.contains('is-open')) menuMobile(false, true);
    });

    /* ---------- Rotas (a seção ativa vem do #hash da URL) ---------- */
    function rota() {
        const pedida = location.hash.slice(1);
        viewAtual = VIEWS.includes(pedida) ? pedida : 'dashboard';

        VIEWS.forEach(v => { $(`#view-${v}`).hidden = v !== viewAtual; });
        $$('[data-nav]').forEach(a => {
            const ativo = a.dataset.nav === viewAtual;
            a.classList.toggle('is-active', ativo);
            if (ativo) a.setAttribute('aria-current', 'page');
            else a.removeAttribute('aria-current');
        });
        document.title = `${TITULOS[viewAtual]} | Admin Cabana do Pescador`;

        renderAtual();

        if (!primeiraRota) $(`#view-${viewAtual} .view__title`).focus({ preventScroll: true });
        primeiraRota = false;
        window.scrollTo(0, 0);
    }

    function renderAtual() {
        if (viewAtual === 'dashboard') renderDashboard();
        if (viewAtual === 'produtos') renderProdutos();
        if (viewAtual === 'pedidos') renderPedidos();
        if (viewAtual === 'config') renderConfig();
    }

    window.addEventListener('hashchange', () => { if (!$('#app').hidden) rota(); });

    // Uma compra feita na loja (outra aba) aparece aqui sem recarregar
    window.addEventListener('storage', (e) => {
        if (e.key && e.key.startsWith('cabana-do-pescador:') && !$('#app').hidden && !algumModalAberto()) renderAtual();
    });

    /* ---------- Visão geral ---------- */
    function renderDashboard() {
        const produtos = Loja.todos();
        const pedidos = Loja.pedidos();
        const validos = pedidos.filter(p => p.status !== 'cancelado');
        const faturamento = validos.reduce((soma, p) => soma + p.totalCentavos, 0);
        const ticket = validos.length ? Math.round(faturamento / validos.length) : 0;
        const ativos = produtos.filter(p => p.ativo);
        const atencao = ativos.filter(p => p.estoque <= ESTOQUE_BAIXO);

        $('#dash-stats').innerHTML = `
            <div class="stat"><span class="stat__valor">${fmt(faturamento)}</span><span class="stat__rotulo">Faturamento</span></div>
            <div class="stat"><span class="stat__valor">${validos.length}</span><span class="stat__rotulo">Pedidos válidos</span></div>
            <div class="stat"><span class="stat__valor">${fmt(ticket)}</span><span class="stat__rotulo">Ticket médio</span></div>
            <div class="stat"><span class="stat__valor">${ativos.length}<small> de ${produtos.length}</small></span><span class="stat__rotulo">Produtos visíveis</span></div>`;

        // Vendas por categoria (pedidos cancelados ficam de fora)
        const porCategoria = new Map();
        validos.forEach(pedido => pedido.itens.forEach(item => {
            const slug = produtos.find(p => p.id === item.id)?.categoria ?? 'outros';
            porCategoria.set(slug, (porCategoria.get(slug) || 0) + item.unitCentavos * item.qtd);
        }));
        const linhas = [...porCategoria.entries()].sort((a, b) => b[1] - a[1]);
        const maior = linhas.length ? linhas[0][1] : 1;

        $('#dash-categorias').innerHTML = linhas.length
            ? `<ul class="bars">${linhas.map(([slug, valor]) => `
                <li>
                    <span class="bars__nome">${esc(nomeCategoria(slug))}</span>
                    <span class="bars__trilho"><span class="bars__barra" style="transform: scaleX(${valor / maior})"></span></span>
                    <span class="bars__valor">${fmt(valor)}</span>
                </li>`).join('')}</ul>`
            : vazio('Sem vendas ainda.', 'Gere pedidos de exemplo em Configurações ou faça uma compra na loja.');

        $('#dash-estoque').innerHTML = atencao.length
            ? `<ul class="lista-simples">${atencao.sort((a, b) => a.estoque - b.estoque).map(p => `
                <li>
                    <span>${esc(p.nome)}</span>
                    <span class="estoque ${p.estoque === 0 ? 'estoque--zero' : 'estoque--baixo'}">${p.estoque === 0 ? 'Esgotado' : `${p.estoque} un.`}</span>
                    <button type="button" class="link" data-editar="${esc(p.id)}">Repor</button>
                </li>`).join('')}</ul>`
            : vazio('Estoque saudável.', 'Nenhum produto visível com 5 unidades ou menos.');

        const recentes = [...pedidos].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)).slice(0, 5);
        $('#dash-pedidos').innerHTML = recentes.length
            ? tabelaPedidosSimples(recentes)
            : vazio('Nenhum pedido ainda.', 'Os pedidos feitos na loja aparecem aqui.');
    }

    const vazio = (titulo, texto) => `<div class="vazio"><strong>${titulo}</strong><p>${texto}</p></div>`;

    function tabelaPedidosSimples(lista) {
        return `<div class="table-wrap"><table class="table table--compact"><tbody>${lista.map(p => `
            <tr>
                <td data-label="Pedido"><button type="button" class="link" data-ver-pedido="${esc(p.numero)}">${esc(p.numero)}</button></td>
                <td data-label="Data">${fmtData.format(new Date(p.criadoEm))}</td>
                <td data-label="Total">${fmt(p.totalCentavos)}</td>
                <td data-label="Status">${badge(p.status)}</td>
            </tr>`).join('')}</tbody></table></div>`;
    }

    const badge = (status) => `<span class="badge badge--${status}">${STATUS[status] ?? esc(status)}</span>`;

    /* ---------- Produtos ---------- */
    function preencherFiltroCategoria() {
        $('#filtro-categoria').innerHTML = '<option value="">Todas</option>' +
            CATEGORIAS.map(c => `<option value="${c.slug}">${esc(c.nome)}</option>`).join('');
        $('#pf-categoria').innerHTML = CATEGORIAS.map(c => `<option value="${c.slug}">${esc(c.nome)}</option>`).join('');
    }

    function renderProdutos() {
        const termo = $('#busca-produto').value.trim().toLowerCase();
        const categoria = $('#filtro-categoria').value;
        const lista = Loja.todos().filter(p =>
            (!categoria || p.categoria === categoria) &&
            (!termo || p.nome.toLowerCase().includes(termo) || p.id.toLowerCase().includes(termo)));

        $('#contador-produtos').textContent = `${lista.length} ${lista.length === 1 ? 'produto' : 'produtos'}`;

        $('#tabela-produtos').innerHTML = lista.length ? lista.map(p => {
            const classeEstoque = p.estoque === 0 ? 'estoque--zero' : p.estoque <= ESTOQUE_BAIXO ? 'estoque--baixo' : '';
            return `
            <tr>
                <td data-label="Produto">
                    <div class="prod-cell">
                        <img src="${esc(p.imagens[0])}" alt="" width="56" height="42" loading="lazy">
                        <div><strong>${esc(p.nome)}</strong><small>${esc(p.id)} · ${esc(p.variacao)}</small></div>
                    </div>
                </td>
                <td data-label="Categoria">${esc(nomeCategoria(p.categoria))}</td>
                <td data-label="Preço">${p.precoPromocional
                    ? `<del>${fmt(emCentavos(p.preco))}</del> <strong>${fmt(emCentavos(p.precoPromocional))}</strong>`
                    : `<strong>${fmt(emCentavos(p.preco))}</strong>`}</td>
                <td data-label="Estoque"><span class="estoque ${classeEstoque}">${p.estoque === 0 ? 'Esgotado' : p.estoque}</span></td>
                <td data-label="Visível">
                    <label class="switch">
                        <input type="checkbox" role="switch" data-alternar="${esc(p.id)}" ${p.ativo ? 'checked' : ''} aria-label="Visível na loja: ${esc(p.nome)}">
                        <span></span>
                    </label>
                </td>
                <td data-label="Ações" class="table__acoes">
                    <button type="button" class="icone-btn" data-editar="${esc(p.id)}" aria-label="Editar ${esc(p.nome)}"><i class="fa-solid fa-pen" aria-hidden="true"></i></button>
                    <button type="button" class="icone-btn icone-btn--perigo" data-excluir="${esc(p.id)}" aria-label="Excluir ${esc(p.nome)}"><i class="fa-solid fa-trash-can" aria-hidden="true"></i></button>
                </td>
            </tr>`;
        }).join('') : `<tr><td colspan="6">${vazio('Nenhum produto encontrado.', 'Ajuste a busca ou o filtro de categoria.')}</td></tr>`;
    }

    $('#busca-produto').addEventListener('input', renderProdutos);
    $('#filtro-categoria').addEventListener('change', renderProdutos);

    $('#tabela-produtos').addEventListener('change', (e) => {
        const id = e.target.dataset.alternar;
        if (!id) return;
        const lista = Loja.todos();
        const p = lista.find(x => x.id === id);
        p.ativo = e.target.checked;
        Loja.salvarCatalogo(lista);
        toast(p.ativo ? `${p.nome} agora está visível na loja.` : `${p.nome} foi escondido da loja.`);
    });

    // Fotos quebradas na tabela caem no placeholder ('error' não borbulha: captura)
    $('#tabela-produtos').addEventListener('error', (e) => {
        if (e.target.tagName === 'IMG' && !e.target.dataset.fallback) {
            e.target.dataset.fallback = 'true';
            e.target.src = FALLBACK_IMG;
        }
    }, true);

    // Cliques de editar/excluir/ver valem para qualquer seção (tabela e painel inicial)
    document.addEventListener('click', async (e) => {
        const editar = e.target.closest('[data-editar]');
        if (editar) return abrirFormulario(editar.dataset.editar);

        const excluir = e.target.closest('[data-excluir]');
        if (excluir) return excluirProduto(excluir.dataset.excluir);

        const ver = e.target.closest('[data-ver-pedido]');
        if (ver) return abrirPedido(ver.dataset.verPedido);
    });

    async function excluirProduto(id) {
        const lista = Loja.todos();
        const p = lista.find(x => x.id === id);
        if (!p) return;
        const ok = await confirmar({
            titulo: 'Excluir produto?',
            texto: `"${p.nome}" some da loja e do catálogo. Pedidos antigos continuam no histórico. Para só esconder, desmarque "Visível na loja".`,
            rotuloOk: 'Excluir'
        });
        if (!ok) return;
        Loja.salvarCatalogo(lista.filter(x => x.id !== id));
        renderProdutos();
        toast('Produto excluído.');
    }

    /* ---------- Formulário de produto ---------- */
    let emEdicao = null;
    const CAMPOS_ERRO = ['nome', 'preco', 'promo', 'estoque', 'variacao', 'descricao', 'opcao', 'imagens'];

    function limparErros() {
        CAMPOS_ERRO.forEach(c => { $(`#pf-${c}-erro`).textContent = ''; });
        $$('#produto-form [aria-invalid]').forEach(i => i.removeAttribute('aria-invalid'));
    }

    function abrirFormulario(id = null) {
        emEdicao = id;
        const p = id ? Loja.todos().find(x => x.id === id) : null;
        limparErros();

        $('#pf-titulo').textContent = p ? 'Editar produto' : 'Novo produto';
        $('#pf-nome').value = p?.nome ?? '';
        $('#pf-categoria').value = p?.categoria ?? CATEGORIAS[0].slug;
        $('#pf-preco').value = p?.preco ?? '';
        $('#pf-promo').value = p?.precoPromocional ?? '';
        $('#pf-estoque').value = p?.estoque ?? 0;
        $('#pf-variacao').value = p?.variacao ?? '';
        $('#pf-descricao').value = p?.descricao ?? '';
        $('#pf-detalhes').value = (p?.detalhes ?? []).join('\n');
        $('#pf-opcao-rotulo').value = p?.opcao?.rotulo ?? '';
        $('#pf-opcao-valores').value = p?.opcao?.valores.join(', ') ?? '';
        $('#pf-imagens').value = (p?.imagens ?? []).join('\n');
        $('#pf-ativo').checked = p ? p.ativo : true;
        dlgProduto.abrir();
    }

    $('#novo-produto').addEventListener('click', () => abrirFormulario());

    function proximoId(categoria, lista) {
        const prefixo = PREFIXOS[categoria] ?? 'prd';
        const maior = lista
            .filter(p => p.id.startsWith(prefixo + '-'))
            .reduce((m, p) => Math.max(m, parseInt(p.id.split('-')[1], 10) || 0), 0);
        return `${prefixo}-${String(maior + 1).padStart(3, '0')}`;
    }

    function lerFormulario() {
        const erros = {};
        const nome = $('#pf-nome').value.trim();
        const preco = parseFloat($('#pf-preco').value);
        const promoBruto = $('#pf-promo').value.trim();
        const promo = promoBruto === '' ? null : parseFloat(promoBruto);
        const estoqueBruto = $('#pf-estoque').value.trim();
        const estoque = Number(estoqueBruto);
        const variacao = $('#pf-variacao').value.trim();
        const descricao = $('#pf-descricao').value.trim();
        const linhas = (texto) => texto.split('\n').map(l => l.trim()).filter(Boolean);
        const imagens = linhas($('#pf-imagens').value);
        const rotulo = $('#pf-opcao-rotulo').value.trim();
        const valores = $('#pf-opcao-valores').value.split(',').map(v => v.trim()).filter(Boolean);

        if (!nome) erros.nome = 'Informe o nome do produto.';
        if (!(preco > 0)) erros.preco = 'Informe um preço maior que zero.';
        if (promo !== null && !(promo > 0 && promo < preco)) erros.promo = 'O preço promocional precisa ser menor que o preço.';
        if (estoqueBruto === '' || !Number.isInteger(estoque) || estoque < 0) erros.estoque = 'Informe um número inteiro, 0 ou mais.';
        if (!variacao) erros.variacao = 'Informe peso, capacidade ou tamanho.';
        if (!descricao) erros.descricao = 'Escreva uma descrição curta.';
        if ((rotulo && !valores.length) || (!rotulo && valores.length)) erros.opcao = 'Preencha o nome e as opções juntos, ou deixe os dois vazios.';
        if (imagens.some(url => /\s/.test(url))) erros.imagens = 'Cada URL deve estar em uma linha, sem espaços.';

        return {
            erros,
            dados: {
                nome, categoria: $('#pf-categoria').value, preco,
                precoPromocional: promo, estoque, variacao, descricao,
                detalhes: linhas($('#pf-detalhes').value),
                opcao: rotulo && valores.length ? { rotulo, valores } : null,
                imagens, ativo: $('#pf-ativo').checked
            }
        };
    }

    $('#produto-form').addEventListener('submit', (e) => {
        e.preventDefault();
        limparErros();
        const { erros, dados } = lerFormulario();
        const campos = Object.keys(erros);

        if (campos.length) {
            campos.forEach(c => {
                $(`#pf-${c}-erro`).textContent = erros[c];
                const entrada = $(`#pf-${c === 'opcao' ? 'opcao-rotulo' : c}`);
                entrada.setAttribute('aria-invalid', 'true');
            });
            const primeiro = campos[0] === 'opcao' ? 'opcao-rotulo' : campos[0];
            $(`#pf-${primeiro}`).focus();
            return;
        }

        const lista = Loja.todos();
        if (emEdicao) {
            const i = lista.findIndex(p => p.id === emEdicao);
            lista[i] = { ...dados, id: emEdicao };
        } else {
            lista.push({ ...dados, id: proximoId(dados.categoria, lista) });
        }
        Loja.salvarCatalogo(lista);
        dlgProduto.fechar();
        renderProdutos();
        toast(emEdicao ? 'Produto atualizado.' : 'Produto criado.');
    });

    /* ---------- Pedidos ---------- */
    function preencherFiltroStatus() {
        $('#filtro-status').innerHTML = '<option value="">Todos</option>' +
            Object.entries(STATUS).map(([valor, rotulo]) => `<option value="${valor}">${rotulo}</option>`).join('');
    }

    function renderPedidos() {
        const termo = $('#busca-pedido').value.trim().toLowerCase();
        const status = $('#filtro-status').value;
        const lista = Loja.pedidos()
            .filter(p => (!status || p.status === status) && (!termo || p.numero.toLowerCase().includes(termo)))
            .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));

        $('#contador-pedidos').textContent = `${lista.length} ${lista.length === 1 ? 'pedido' : 'pedidos'}`;

        $('#tabela-pedidos').innerHTML = lista.length ? lista.map(p => `
            <tr>
                <td data-label="Pedido"><strong>${esc(p.numero)}</strong>${p.exemplo ? '<small>exemplo</small>' : ''}</td>
                <td data-label="Data">${fmtData.format(new Date(p.criadoEm))}</td>
                <td data-label="Itens">${p.itens.reduce((s, i) => s + i.qtd, 0)}</td>
                <td data-label="Total"><strong>${fmt(p.totalCentavos)}</strong></td>
                <td data-label="Status">
                    <select class="select-status select-status--${p.status}" data-status="${esc(p.numero)}" aria-label="Status do pedido ${esc(p.numero)}">
                        ${Object.entries(STATUS).map(([v, r]) => `<option value="${v}" ${v === p.status ? 'selected' : ''}>${r}</option>`).join('')}
                    </select>
                </td>
                <td data-label="Ações" class="table__acoes">
                    <button type="button" class="btn btn--outline btn--sm" data-ver-pedido="${esc(p.numero)}">Detalhes</button>
                </td>
            </tr>`).join('')
            : `<tr><td colspan="6">${vazio('Nenhum pedido encontrado.', 'Os pedidos feitos na loja aparecem aqui.')}</td></tr>`;
    }

    $('#busca-pedido').addEventListener('input', renderPedidos);
    $('#filtro-status').addEventListener('change', renderPedidos);

    $('#tabela-pedidos').addEventListener('change', (e) => {
        const numero = e.target.dataset.status;
        if (!numero) return;
        if (Loja.atualizarStatus(numero, e.target.value)) {
            toast(`Pedido ${numero}: ${STATUS[e.target.value].toLowerCase()}.`);
            renderPedidos();
        }
    });

    function abrirPedido(numero) {
        const p = Loja.pedidos().find(x => x.numero === numero);
        if (!p) return;

        $('#pedido-corpo').innerHTML = `
            <header class="checkout__header">
                <p class="checkout__step">${fmtData.format(new Date(p.criadoEm))}</p>
                <h2 class="checkout__title" id="pedido-titulo" tabindex="-1" data-autofocus>Pedido ${esc(p.numero)}</h2>
                <p>${badge(p.status)}${p.exemplo ? ' <small class="muted">pedido de exemplo</small>' : ''}</p>
            </header>
            <ul class="checkout__items">
                ${p.itens.map(i => `
                    <li class="checkout__item">
                        <span>${i.qtd}× ${esc(i.nome)}${i.opcao ? `<small>${esc(i.rotuloOpcao)}: ${esc(i.opcao)}</small>` : ''}</span>
                        <span>${fmt(i.unitCentavos * i.qtd)}</span>
                    </li>`).join('')}
            </ul>
            <dl class="cart__summary">
                <div class="cart__row"><dt>Subtotal</dt><dd>${fmt(p.subtotalCentavos)}</dd></div>
                <div class="cart__row"><dt>Frete (${esc(p.frete.nome)})</dt><dd>${p.frete.centavos === 0 ? 'Grátis' : fmt(p.frete.centavos)}</dd></div>
                <div class="cart__row"><dt>Pagamento</dt><dd>${esc(p.pagamento)}</dd></div>
                <div class="cart__row"><dt>Entrega</dt><dd>CEP ${esc(String(p.cep).replace(/^(\d{5})(\d{3})$/, '$1-$2'))} · ${esc(p.regiao)} · até ${p.frete.dias} dias úteis</dd></div>
                <div class="cart__row cart__row--total"><dt>Total</dt><dd>${fmt(p.totalCentavos)}</dd></div>
            </dl>`;
        dlgPedido.abrir();
    }

    /* ---------- Configurações ---------- */
    function renderConfig() {
        $('#cfg-frete').value = (Loja.config().freteGratisCentavos / 100).toFixed(2);
        $('#cfg-frete-erro').textContent = '';
    }

    $('#form-config').addEventListener('submit', (e) => {
        e.preventDefault();
        const valor = parseFloat($('#cfg-frete').value);
        if (!(valor >= 0)) {
            $('#cfg-frete-erro').textContent = 'Informe um valor igual ou maior que zero.';
            $('#cfg-frete').setAttribute('aria-invalid', 'true');
            $('#cfg-frete').focus();
            return;
        }
        $('#cfg-frete').removeAttribute('aria-invalid');
        $('#cfg-frete-erro').textContent = '';
        Loja.salvarConfig({ freteGratisCentavos: emCentavos(valor) });
        toast('Configuração salva. A loja usa o novo valor ao recarregar.');
    });

    $('#gerar-exemplos').addEventListener('click', () => {
        const produtos = Loja.ativos();
        if (!produtos.length) return toast('Não há produtos visíveis para gerar pedidos.');

        const aleatorio = (n) => Math.floor(Math.random() * n);
        const sorteio = (lista) => lista[aleatorio(lista.length)];
        const limite = Loja.config().freteGratisCentavos;
        const statusPossiveis = ['entregue', 'entregue', 'entregue', 'enviado', 'enviado', 'pago', 'cancelado'];
        const regioes = [
            { cep: '85900000', nome: 'Sul', valor: 2990, dias: 6 },
            { cep: '01310100', nome: 'Sudeste', valor: 2490, dias: 5 },
            { cep: '40020000', nome: 'Nordeste', valor: 3990, dias: 8 },
            { cep: '70040900', nome: 'Centro-Oeste', valor: 3490, dias: 7 }
        ];

        const novos = Array.from({ length: 14 }, () => {
            const itens = Array.from({ length: 1 + aleatorio(3) }, () => {
                const p = sorteio(produtos);
                return {
                    id: p.id, nome: p.nome, opcao: p.opcao ? sorteio(p.opcao.valores) : '',
                    rotuloOpcao: p.opcao ? p.opcao.rotulo : '', qtd: 1 + aleatorio(2),
                    unitCentavos: emCentavos(p.precoPromocional ?? p.preco)
                };
            });
            const subtotal = itens.reduce((s, i) => s + i.unitCentavos * i.qtd, 0);
            const regiao = sorteio(regioes);
            const freteCentavos = subtotal >= limite ? 0 : regiao.valor;
            const data = new Date(Date.now() - aleatorio(30) * 86400000 - aleatorio(86400000));

            return {
                numero: Loja.numeroUnico(), criadoEm: data.toISOString(), itens,
                subtotalCentavos: subtotal,
                frete: { nome: 'Econômico', centavos: freteCentavos, dias: regiao.dias },
                totalCentavos: subtotal + freteCentavos,
                cep: regiao.cep, regiao: regiao.nome, pagamento: 'PIX',
                status: sorteio(statusPossiveis), exemplo: true
            };
        });

        Loja.salvarPedidos([...Loja.pedidos(), ...novos]);
        toast('14 pedidos de exemplo criados. Veja em Visão geral e Pedidos.');
    });

    $('#limpar-pedidos').addEventListener('click', async () => {
        const ok = await confirmar({
            titulo: 'Limpar todos os pedidos?',
            texto: 'O histórico de pedidos deste navegador será apagado. O estoque não é alterado.',
            rotuloOk: 'Limpar'
        });
        if (!ok) return;
        Loja.limparPedidos();
        toast('Pedidos apagados.');
    });

    $('#restaurar-catalogo').addEventListener('click', async () => {
        const ok = await confirmar({
            titulo: 'Restaurar catálogo padrão?',
            texto: 'Todas as suas edições de produtos, preços e estoque serão descartadas e os 18 produtos originais voltam.',
            rotuloOk: 'Restaurar'
        });
        if (!ok) return;
        Loja.restaurarCatalogo();
        toast('Catálogo restaurado.');
    });

    /* ---------- Início ---------- */
    preencherFiltroCategoria();
    preencherFiltroStatus();
    mostrarApp(sessionStorage.getItem(SESSAO) === '1');
})();
