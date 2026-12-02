/* ==================== CAMADA DE DADOS (localStorage) ====================
   Loja e painel admin leem e gravam por aqui, então enxergam sempre os
   mesmos produtos, pedidos e configurações.

   IMPORTANTE: localStorage vive só no navegador de quem está usando.
   Serve para demonstração e portfólio. Numa loja de verdade, estas funções
   seriam trocadas por chamadas a uma API com banco de dados: o resto do
   código quase não muda, porque tudo passa por este objeto `Loja`. */
const Loja = (() => {
    'use strict';

    const CHAVES = {
        catalogo: 'cabana-do-pescador:catalogo',
        pedidos:  'cabana-do-pescador:pedidos',
        config:   'cabana-do-pescador:config'
    };
    const CONFIG_PADRAO = { freteGratisCentavos: 15000 };

    const ler = (chave, padrao) => {
        try {
            const valor = JSON.parse(localStorage.getItem(chave));
            return valor ?? padrao;
        } catch {
            return padrao;
        }
    };
    const gravar = (chave, valor) => {
        try {
            localStorage.setItem(chave, JSON.stringify(valor));
            return true;
        } catch {
            return false;    // modo privado ou armazenamento cheio
        }
    };

    /* ---------- Produtos ---------- */
    // Aceita qualquer objeto e devolve um produto válido (ou null se não der para salvar)
    function normalizar(p) {
        if (!p || typeof p.id !== 'string' || typeof p.nome !== 'string') return null;
        const categoria = CATEGORIAS.some(c => c.slug === p.categoria) ? p.categoria : CATEGORIAS[0].slug;
        const preco = Number(p.preco);
        if (!(preco > 0)) return null;
        const promo = Number(p.precoPromocional);

        const op = p.opcao && typeof p.opcao.rotulo === 'string' && Array.isArray(p.opcao.valores)
            ? { rotulo: p.opcao.rotulo, valores: p.opcao.valores.map(String).filter(Boolean) }
            : null;
        const imagens = Array.isArray(p.imagens) ? p.imagens.map(String).filter(Boolean) : [];

        return {
            id: p.id,
            nome: p.nome,
            categoria,
            preco,
            precoPromocional: promo > 0 && promo < preco ? promo : null,
            variacao: String(p.variacao || ''),
            descricao: String(p.descricao || ''),
            detalhes: Array.isArray(p.detalhes) ? p.detalhes.map(String).filter(Boolean) : [],
            opcao: op && op.valores.length ? op : null,
            imagens: imagens.length ? imagens : [FALLBACK_IMG],
            estoque: Number.isInteger(p.estoque) && p.estoque > 0 ? p.estoque : 0,
            ativo: p.ativo !== false
        };
    }

    function todos() {
        const salvo = ler(CHAVES.catalogo, null);
        const base = Array.isArray(salvo) ? salvo : PRODUTOS_PADRAO;
        return base.map(normalizar).filter(Boolean);
    }

    const ativos = () => todos().filter(p => p.ativo);
    const salvarCatalogo = (lista) => gravar(CHAVES.catalogo, lista.map(normalizar).filter(Boolean));
    const restaurarCatalogo = () => { try { localStorage.removeItem(CHAVES.catalogo); } catch { /* sem ação */ } };

    /* ---------- Configurações ---------- */
    const config = () => ({ ...CONFIG_PADRAO, ...ler(CHAVES.config, {}) });
    const salvarConfig = (nova) => gravar(CHAVES.config, { ...config(), ...nova });

    /* ---------- Pedidos ---------- */
    const pedidos = () => {
        const lista = ler(CHAVES.pedidos, []);
        return Array.isArray(lista) ? lista : [];
    };
    const salvarPedidos = (lista) => gravar(CHAVES.pedidos, lista);
    const limparPedidos = () => { try { localStorage.removeItem(CHAVES.pedidos); } catch { /* sem ação */ } };

    function numeroUnico() {
        const existentes = new Set(pedidos().map(p => p.numero));
        let numero;
        do {
            numero = 'CP-' + Math.random().toString(36).slice(2, 8).toUpperCase();
        } while (existentes.has(numero));
        return numero;
    }

    // Soma as quantidades por produto (a mesma peça em duas cores conta junto no estoque)
    function quantidadesPorProduto(itens) {
        const mapa = new Map();
        itens.forEach(i => mapa.set(i.id, (mapa.get(i.id) || 0) + i.qtd));
        return mapa;
    }

    // Grava o pedido e baixa o estoque. Recusa se o estoque mudou desde que o cliente montou o carrinho.
    function registrarPedido(pedido) {
        const catalogo = todos();
        const porProduto = quantidadesPorProduto(pedido.itens);

        for (const [id, qtd] of porProduto) {
            const p = catalogo.find(x => x.id === id);
            if (!p || !p.ativo) return { ok: false, motivo: 'Um dos itens não está mais disponível.' };
            if (p.estoque < qtd) {
                return { ok: false, motivo: p.estoque === 0
                    ? `${p.nome} acabou de esgotar.`
                    : `Só restam ${p.estoque} unidade(s) de ${p.nome}.` };
            }
        }

        porProduto.forEach((qtd, id) => { catalogo.find(x => x.id === id).estoque -= qtd; });
        salvarCatalogo(catalogo);

        const numero = pedidos().some(p => p.numero === pedido.numero) ? numeroUnico() : pedido.numero;
        salvarPedidos([...pedidos(), { ...pedido, numero }]);
        return { ok: true, numero };
    }

    // Muda o status. Cancelar devolve o estoque; reabrir um pedido cancelado baixa de novo.
    function atualizarStatus(numero, status) {
        const lista = pedidos();
        const pedido = lista.find(p => p.numero === numero);
        if (!pedido || pedido.status === status) return false;

        const virouCancelado = status === 'cancelado' && pedido.status !== 'cancelado';
        const saiuDeCancelado = pedido.status === 'cancelado' && status !== 'cancelado';

        if ((virouCancelado || saiuDeCancelado) && !pedido.exemplo) {
            const catalogo = todos();
            quantidadesPorProduto(pedido.itens).forEach((qtd, id) => {
                const p = catalogo.find(x => x.id === id);
                if (p) p.estoque = Math.max(0, p.estoque + (virouCancelado ? qtd : -qtd));
            });
            salvarCatalogo(catalogo);
        }

        pedido.status = status;
        salvarPedidos(lista);
        return true;
    }

    return {
        todos, ativos, salvarCatalogo, restaurarCatalogo,
        config, salvarConfig,
        pedidos, salvarPedidos, limparPedidos, numeroUnico,
        registrarPedido, atualizarStatus,
        CHAVES
    };
})();

// A loja só enxerga produtos visíveis. O admin usa Loja.todos() para ver todos.
const PRODUTOS = Loja.ativos();

// Mudou algo no admin (em outra aba)? Recarrega a loja, a menos que o cliente esteja no meio de uma ação.
window.addEventListener('storage', (e) => {
    const relevante = e.key === Loja.CHAVES.catalogo || e.key === Loja.CHAVES.config;
    const cl = document.body.classList;
    if (relevante && !cl.contains('admin') && !cl.contains('modal-open') && !cl.contains('cart-open')) {
        location.reload();
    }
});
