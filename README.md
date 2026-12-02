# Cabana do Pescador (loja fictícia de portfólio)

## Como rodar

1. Deixe **todos os arquivos juntos na mesma pasta**, com a pasta **`img/`** (suas fotos) ao lado do `index.html`:

   ```
   index.html   style.css      (loja)
   admin.html   admin.css      (painel administrativo)
   utils.js  products.js  store.js  cart.js  quickview.js  checkout.js  app.js  script.js  admin.js
   ```

2. Dê dois cliques no `index.html` (loja) ou no `admin.html` (painel). Ele abre no navegador, não precisa instalar nada.
   (Opcional: no VS Code, clique com o botão direito no `index.html` e escolha *Open with Live Server*.)

3. É preciso estar **conectado à internet**: as fontes (Google Fonts), os ícones (Font Awesome) e as fotos (Unsplash) vêm de fora.

## Painel administrativo

- Abra o `admin.html`. Usuário **admin**, senha **admin123** (demonstração).
- Visão geral, Produtos (criar, editar, excluir, esconder), Pedidos (mudar status) e Configurações (frete grátis, dados de exemplo).
- Loja e painel compartilham os mesmos dados pelo `store.js`. Abra os dois **do mesmo jeito** (os dois por duplo clique ou os dois pelo Live Server), senão cada um enxerga um armazenamento diferente.
- **Atenção:** os dados ficam no `localStorage` do navegador e o login não é seguro. Serve para demonstração; um sistema real precisa de servidor e banco de dados.

## Se algo não funcionar

- Abra o console: tecla **F12**, aba **Console**. Erros em vermelho dizem o arquivo que faltou.
- Se a vitrine mostrar um aviso sobre o `products.js`, o arquivo não está na mesma pasta do `index.html`.
- Os nomes precisam ser idênticos aos de cima (minúsculas, sem espaços e sem "(1)" no final).
- A ordem dos `<script>` no final do `index.html` importa: utils → products → store → cart → quickview → checkout → app → script.

## O que cada arquivo faz

| Arquivo | Função |
| --- | --- |
| `index.html` | Estrutura da página e dos modais |
| `style.css` | Visual (variáveis de cor e espaçamento no topo) |
| `utils.js` | Funções compartilhadas (moeda, segurança, modal acessível) |
| `products.js` | Catálogo padrão (dados iniciais) |
| `store.js` | Camada de dados: produtos, pedidos e configurações (localStorage) |
| `admin.html` / `admin.css` / `admin.js` | Painel administrativo |
| `cart.js` | Carrinho e `localStorage` |
| `quickview.js` | Modal de detalhes do produto |
| `checkout.js` | Checkout simulado (CEP, PIX, confirmação) |
| `app.js` | Vitrine: filtros, ordenação e cards |
| `script.js` | Menu, FAQ e rolagem |
