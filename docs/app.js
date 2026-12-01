let produtos = [];
let carrinho = [];
const imagemPadrao = "https://images.unsplash.com/photo-1600857544200-b2f666a9a2ec?w=500";
const timersCarrinho = {}; // Guarda os cronômetros (debounce) por produto
// debounce: espera parar de clicar por 500ms antes de mandar pro banco pra não spammar requisição


// FORMATAR PREÇOS
function formatarPreco(valor) {
    return valor.toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });
}


// BUSCAR PRODUTOS DO BANCO DE DADOS
async function carregarProdutos() {
    const lista = document.getElementById("lista-produtos");

    try {
        const resp = await fetch("http://localhost:3000/produtos");
        if (!resp.ok) {
            throw new Error(`HTTP ${resp.status}`);
        }

        const dadosBanco = await resp.json();

        produtos = dadosBanco.map(p => ({
            id: p.id_produto,
            nome: p.nome,
            preco: Number(p.preco),
            imagem: p.imagem || imagemPadrao
        }));

        mostrarProdutos();
        await carregarCarrinhoBanco();
    } catch (erro) {
        console.error("Erro ao carregar produtos do banco:", erro);
        if (lista) {
            lista.innerHTML = "<p>Não foi possível carregar os produtos agora.</p>";
        }
        atualizarBotoesScroller();
    }
}


// MOSTRAR PRODUTOS NO SCROLLER HORIZONTAL
function mostrarProdutos() {
    const lista = document.getElementById("lista-produtos");
    lista.innerHTML = "";

    if (produtos.length === 0) {
        lista.innerHTML = "<p>Nenhum produto cadastrado no momento.</p>";
        atualizarBotoesScroller();
        return;
    }

    produtos.forEach(function (produto) {
        lista.innerHTML += `
            <div class="produto">
                <div class="produto-imagem-parallax">
                    <img src="${produto.imagem}" alt="${produto.nome}">
                </div>
                <h3>${produto.nome}</h3>
                <p>${formatarPreco(produto.preco)}</p>
                <button onclick="adicionarCarrinho(${produto.id})">
                    Adicionar ao carrinho
                </button>
            </div>
        `;
    });

    atualizarParallaxProdutos();
    atualizarBotoesScroller();
}


// EFEITO PARALLAX HORIZONTAL DENTRO DO SCROLLER
let tickingParallax = false;

function atualizarParallaxProdutos() {
    const scroller = document.getElementById("vitrine-horizontal");
    if (!scroller) return;

    const scrollerRect = scroller.getBoundingClientRect();
    const centroScroller = scrollerRect.left + scrollerRect.width / 2;
    const cards = scroller.querySelectorAll(".produto");

    cards.forEach(card => {
        const img = card.querySelector(".produto-imagem-parallax img");
        if (!img) return;

        const cardRect = card.getBoundingClientRect();
        const centroCard = cardRect.left + cardRect.width / 2;

        const distanciaRelativa = (centroCard - centroScroller) / (scrollerRect.width / 2);
        const limitado = Math.max(-1.2, Math.min(1.2, distanciaRelativa));

        const offsetPx = limitado * -24;
        img.style.setProperty("--parallax-x", `${offsetPx.toFixed(1)}px`);
    });
}

function atualizarBotoesScroller() {
    const scroller = document.getElementById("vitrine-horizontal");
    const btnEsquerda = document.getElementById("btn-produtos-esquerda");
    const btnDireita = document.getElementById("btn-produtos-direita");

    if (!scroller || !btnEsquerda || !btnDireita) return;

    const semOverflow = scroller.scrollWidth <= scroller.clientWidth + 2;
    btnEsquerda.disabled = semOverflow || scroller.scrollLeft <= 2;
    btnDireita.disabled = semOverflow || scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 2;
}

function rolarProdutosHorizontal(direcao) {
    const scroller = document.getElementById("vitrine-horizontal");
    if (!scroller) return;

    const passo = Math.max(260, Math.round(scroller.clientWidth * 0.7));
    scroller.scrollBy({
        left: direcao * passo,
        behavior: "smooth"
    });
}

function configurarScrollerProdutos() {
    const scroller = document.getElementById("vitrine-horizontal");
    const btnEsquerda = document.getElementById("btn-produtos-esquerda");
    const btnDireita = document.getElementById("btn-produtos-direita");

    if (btnEsquerda) {
        btnEsquerda.addEventListener("click", () => rolarProdutosHorizontal(-1));
    }

    if (btnDireita) {
        btnDireita.addEventListener("click", () => rolarProdutosHorizontal(1));
    }

    if (scroller) {
        scroller.addEventListener("scroll", () => {
            atualizarBotoesScroller();

            if (!tickingParallax) {
                window.requestAnimationFrame(() => {
                    atualizarParallaxProdutos();
                    tickingParallax = false;
                });
                tickingParallax = true;
            }
        });
    }

    window.addEventListener("resize", () => {
        atualizarBotoesScroller();
        atualizarParallaxProdutos();
    });
}


// PEGAR CLIENTE LOGADO
function getClienteLogado() {
    const salvo = localStorage.getItem("clienteLogado");
    return salvo ? JSON.parse(salvo) : null;
}


// CARREGAR CARRINHO DO BANCO QUANDO ABRIR O SITE
async function carregarCarrinhoBanco() {
    const cliente = getClienteLogado();
    if (!cliente) return;

    try {
        const resp = await fetch("http://localhost:3000/carrinhos");
        if (!resp.ok) {
            throw new Error(`HTTP ${resp.status}`);
        }

        const todosCarrinhos = await resp.json();
        const itensDoCliente = todosCarrinhos.filter(c => c.id_cliente === cliente.id_cliente);

        carrinho = itensDoCliente.map(itemBanco => {
            const prod = produtos.find(p => p.id === itemBanco.id_produto);
            return {
                id_carrinho: itemBanco.id_carrinho,
                id: itemBanco.id_produto,
                nome: prod ? prod.nome : "Produto",
                preco: prod ? prod.preco : 0,
                imagem: prod ? prod.imagem : imagemPadrao,
                quantidade: itemBanco.quantidade
            };
        });

        mostrarCarrinho();
    } catch (erro) {
        console.error("Erro ao carregar carrinho do banco:", erro);
    }
}


// SINCRONIZAR COM O MYSQL (ESPERA 500ms SEM CLIQUES ANTES DE MANDAR)
function sincronizarItemBanco(idProduto, idCarrinhoAntigo = null) {
    const cliente = getClienteLogado();
    if (!cliente) return;

    clearTimeout(timersCarrinho[idProduto]);

    timersCarrinho[idProduto] = setTimeout(async () => {
        const itemAtual = carrinho.find(item => item.id === idProduto);

        try {
            if (!itemAtual) {
                if (idCarrinhoAntigo) {
                    await fetch(`http://localhost:3000/carrinhos/${idCarrinhoAntigo}`, {
                        method: "DELETE"
                    });
                }
                return;
            }

            if (itemAtual.id_carrinho) {
                await fetch(`http://localhost:3000/carrinhos/${itemAtual.id_carrinho}`, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        id_cliente: cliente.id_cliente,
                        id_produto: itemAtual.id,
                        quantidade: itemAtual.quantidade
                    })
                });
            } else {
                const resp = await fetch("http://localhost:3000/carrinhos", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        id_cliente: cliente.id_cliente,
                        id_produto: itemAtual.id,
                        quantidade: itemAtual.quantidade
                    })
                });
                const criado = await resp.json();

                let novoId = criado.id_carrinho || criado.id || criado.insertId;
                if (!novoId) {
                    const lista = await (await fetch("http://localhost:3000/carrinhos")).json();
                    const achado = lista.find(
                        c => c.id_cliente === cliente.id_cliente && c.id_produto === itemAtual.id
                    );
                    if (achado) novoId = achado.id_carrinho;
                }
                itemAtual.id_carrinho = novoId;
            }
        } catch (erro) {
            console.error("Erro ao sincronizar item no carrinho:", erro);
        }
    }, 500);
}


// ADICIONAR AO CARRINHO
function adicionarCarrinho(id) {
    if (!getClienteLogado()) {
        alert("Faça login para adicionar produtos ao carrinho!");
        window.location.href = "login.html";
        return;
    }

    const produto = produtos.find(item => item.id === id);
    if (!produto) return;

    const item = carrinho.find(item => item.id === id);

    if (item) {
        item.quantidade++;
    } else {
        carrinho.push({
            ...produto,
            quantidade: 1
        });
    }

    mostrarCarrinho();
    sincronizarItemBanco(id);
}


// AUMENTAR QUANTIDADE
function aumentarQuantidade(id) {
    const item = carrinho.find(item => item.id === id);
    if (!item) return;

    item.quantidade++;
    mostrarCarrinho();
    sincronizarItemBanco(id);
}


// DIMINUIR QUANTIDADE
function diminuirQuantidade(id) {
    const item = carrinho.find(item => item.id === id);
    if (!item) return;

    item.quantidade--;

    if (item.quantidade === 0) {
        removerCarrinho(id);
    } else {
        mostrarCarrinho();
        sincronizarItemBanco(id);
    }
}


// REMOVER PRODUTO
function removerCarrinho(id) {
    const itemRemovido = carrinho.find(item => item.id === id);
    const idCarrinhoAntigo = itemRemovido ? itemRemovido.id_carrinho : null;

    carrinho = carrinho.filter(item => item.id !== id);
    mostrarCarrinho();
    sincronizarItemBanco(id, idCarrinhoAntigo);
}


// MOSTRAR CARRINHO
function mostrarCarrinho() {
    const lista = document.getElementById("lista-carrinho");
    let total = 0;

    lista.innerHTML = "";

    if (carrinho.length === 0) {
        lista.innerHTML = "<p>Seu carrinho está vazio.</p>";
    }

    carrinho.forEach(function (item) {
        const subtotal = item.preco * item.quantidade;
        total += subtotal;

        lista.innerHTML += `
            <div class="item-carrinho">
                <p>${item.nome}</p>
                <p>${formatarPreco(item.preco)}</p>
                <div>
                    <button onclick="diminuirQuantidade(${item.id})">-</button>
                    ${item.quantidade}
                    <button onclick="aumentarQuantidade(${item.id})">+</button>
                </div>
                <p>Subtotal: ${formatarPreco(subtotal)}</p>
                <button onclick="removerCarrinho(${item.id})">Remover</button>
            </div>
        `;
    });

    document.getElementById("total").textContent = formatarPreco(total);
}


// ABRIR PAGAMENTO
document.getElementById("finalizar-compra").addEventListener("click", function () {
    if (!localStorage.getItem("clienteLogado")) {
        alert("Faça login para finalizar a compra!");
        window.location.href = "login.html";
        return;
    }
    if (carrinho.length === 0) {
        alert("Seu carrinho está vazio!");
        return;
    }

    document.getElementById("pagamento").style.display = "block";
    document.getElementById("pagamento").scrollIntoView({
        behavior: "smooth"
    });
});


// ESCOLHER FORMA DE PAGAMENTO
document.getElementById("forma-pagamento").addEventListener("change", function () {
    const forma = this.value;
    const dados = document.getElementById("dados-pagamento");

    if (forma === "pix") {
        dados.innerHTML = `
            <h3>Pagamento via PIX</h3>
            <p>Chave demonstrativa: biocosmetics@email.com</p>
            <p>Valor: ${document.getElementById("total").textContent}</p>
            <p>Pagamento simulado para demonstração.</p>
        `;
    } else if (forma === "cartao") {
        dados.innerHTML = `
            <h3>Cartão de crédito</h3>
            <input type="text" id="nome-cartao" placeholder="Nome do titular">
            <input type="text" id="numero-cartao" placeholder="Número do cartão">
            <input type="text" id="validade" placeholder="Validade (MM/AA)">
            <input type="text" id="cvv" placeholder="CVV">
            <p>Use apenas dados fictícios nesta demonstração.</p>
        `;
    } else if (forma === "boleto") {
        dados.innerHTML = `
            <h3>Pagamento via boleto</h3>
            <p>Boleto demonstrativo</p>
            <p>12345.67890 12345.678901</p>
            <p>Este código não é válido para pagamento.</p>
        `;
    } else {
        dados.innerHTML = "";
    }
});


// BUSCAR CLIENTE E ENDEREÇO PELO CPF
let idClienteAtual = null;
let temEnderecoCadastrado = false;

document.getElementById("cpf").addEventListener("input", async function () {
    const cpf = this.value.replace(/\D/g, "").trim();

    if (cpf.length !== 11) {
        idClienteAtual = null;
        temEnderecoCadastrado = false;
        return;
    }

    try {
        const resp = await fetch("http://localhost:3000/clientes");
        const clientes = await resp.json();
        const clienteEncontrado = clientes.find(
            c => String(c.cpf).replace(/\D/g, "") === cpf
        );

        if (!clienteEncontrado) {
            idClienteAtual = null;
            temEnderecoCadastrado = false;
            alert("CPF não encontrado no cadastro!");
            return;
        }

        idClienteAtual = clienteEncontrado.id_cliente;

        const respEnd = await fetch("http://localhost:3000/enderecos");
        const enderecos = await respEnd.json();
        const enderecoEncontrado = enderecos.find(e => e.id_cliente === idClienteAtual);

        if (enderecoEncontrado) {
            temEnderecoCadastrado = true;
            document.getElementById("cep").value = enderecoEncontrado.cep;
            document.getElementById("rua").value = enderecoEncontrado.rua;
            document.getElementById("numero").value = enderecoEncontrado.numero;
            document.getElementById("cidade").value = enderecoEncontrado.cidade;
        } else {
            temEnderecoCadastrado = false;
            document.getElementById("cep").value = "";
            document.getElementById("rua").value = "";
            document.getElementById("numero").value = "";
            document.getElementById("cidade").value = "";
        }
    } catch (erro) {
        console.error("Erro ao buscar cliente/endereço:", erro);
    }
});


// CONFIRMAR PAGAMENTO (SALVA ENDEREÇO + PEDIDO + ITENS + NOTA FISCAL)
document.getElementById("confirmar-pagamento").addEventListener("click", async function () {
    const forma = document.getElementById("forma-pagamento").value;
    const cep = document.getElementById("cep").value.trim();
    const rua = document.getElementById("rua").value.trim();
    const numero = document.getElementById("numero").value.trim();
    const cidade = document.getElementById("cidade").value.trim();

    if (forma === "") {
        alert("Escolha uma forma de pagamento!");
        return;
    }

    if (forma === "cartao") {
        const nome = document.getElementById("nome-cartao").value.trim();
        const numCartao = document.getElementById("numero-cartao").value.trim();
        const validade = document.getElementById("validade").value.trim();
        const cvv = document.getElementById("cvv").value.trim();

        if (!nome || !numCartao || !validade || !cvv) {
            alert("Preencha todos os campos do cartão!");
            return;
        }
    }

    if (!idClienteAtual) {
        alert("Digite um CPF válido e cadastrado!");
        return;
    }

    if (!cep || !rua || !numero || !cidade) {
        alert("Preencha todos os campos do endereço de entrega!");
        return;
    }

    const totalPedido = carrinho.reduce((soma, item) => soma + (item.preco * item.quantidade), 0);

    try {
        if (!temEnderecoCadastrado) {
            await fetch("http://localhost:3000/enderecos", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    id_cliente: idClienteAtual,
                    rua: rua,
                    numero: numero,
                    cidade: cidade,
                    cep: cep
                })
            });
        }

        const respPedido = await fetch("http://localhost:3000/pedidos", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                id_cliente: idClienteAtual,
                valor_total: totalPedido,
                status: "Pago"
            })
        });
        const pedidoCriado = await respPedido.json();

        let idPedido = pedidoCriado.id_pedido || pedidoCriado.id || pedidoCriado.insertId;
        if (!idPedido) {
            const listaPedidos = await (await fetch("http://localhost:3000/pedidos")).json();
            const pedidosDoCliente = listaPedidos.filter(p => p.id_cliente === idClienteAtual);
            idPedido = pedidosDoCliente[pedidosDoCliente.length - 1].id_pedido;
        }

        for (const item of carrinho) {
            await fetch("http://localhost:3000/itens-pedido", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    id_pedido: idPedido,
                    id_produto: item.id,
                    quantidade: item.quantidade,
                    preco_unitario: item.preco
                })
            });
        }

        const numeroNota = "NF-" + Date.now();
        await fetch("http://localhost:3000/notas-fiscais", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                id_pedido: idPedido,
                numero_nota: numeroNota,
                valor_total: totalPedido
            })
        });

        alert(`Pedido #${idPedido} confirmado com sucesso!\nNota Fiscal emitida: ${numeroNota}`);

        for (const item of carrinho) {
            if (item.id_carrinho) {
                await fetch(`http://localhost:3000/carrinhos/${item.id_carrinho}`, {
                    method: "DELETE"
                });
            }
        }

        carrinho = [];
        mostrarCarrinho();

        document.getElementById("pagamento").style.display = "none";
        document.getElementById("forma-pagamento").value = "";
        document.getElementById("dados-pagamento").innerHTML = "";
        window.location.hash = "inicio";
    } catch (erro) {
        console.error("Erro ao finalizar pedido:", erro);
        alert("Erro ao registrar pedido no servidor. Olhe o console (F12).");
    }
});


// CARROSSEL
let slideAtual = 0;
let intervaloSlide;

function mostrarSlide(numero) {
    const slides = document.querySelectorAll(".slide");
    const pontos = document.querySelectorAll(".ponto");

    slides.forEach(slide => slide.classList.remove("anterior-slide"));

    slides[slideAtual].classList.remove("ativo");
    slides[slideAtual].classList.add("anterior-slide");
    pontos[slideAtual].classList.remove("ativo");

    slideAtual = (numero + slides.length) % slides.length;

    slides[slideAtual].classList.remove("anterior-slide");
    slides[slideAtual].classList.add("ativo");
    pontos[slideAtual].classList.add("ativo");

    clearInterval(intervaloSlide);
    intervaloSlide = setInterval(function () {
        mudarSlide(1);
    }, 5000);
}

function mudarSlide(direcao) {
    mostrarSlide(slideAtual + direcao);
}

intervaloSlide = setInterval(function () {
    mudarSlide(1);
}, 5000);


// VERIFICAR LOGIN
function verificarLogin() {
    const clienteSalvo = localStorage.getItem("clienteLogado");
    const botaoCadastrar = document.querySelector('nav a[href="signup.html"]');
    const botaoEntrar = document.querySelector('nav a[href="login.html"]');
    const botaoCarrinho = document.querySelector('nav a[href="#carrinho"]');

    if (clienteSalvo) {
        const cliente = JSON.parse(clienteSalvo);

        if (botaoCadastrar) {
            botaoCadastrar.style.display = "none";
        }

        if (botaoEntrar) {
            const primeiroNome = cliente.nome ? cliente.nome.split(" ")[0] : "Cliente";
            botaoEntrar.style.gap = "8px";

            botaoEntrar.innerHTML = `
                <img src="assets/imgs/defaultpfp.jpg" alt="Perfil" style="width: 26px; height: 26px; border-radius: 50%; object-fit: cover;">
                <span>Olá, ${primeiroNome} (Sair)</span>
            `;

            botaoEntrar.addEventListener("click", function (event) {
                event.preventDefault();
                localStorage.removeItem("clienteLogado");
                window.location.reload();
            });
        }
    } else {
        if (botaoCarrinho) {
            botaoCarrinho.addEventListener("click", function (event) {
                event.preventDefault();
                alert("Faça login para acessar o carrinho!");
                window.location.href = "login.html";
            });
        }
    }
}


// INICIAR SITE
configurarScrollerProdutos();
verificarLogin();
mostrarCarrinho();
carregarProdutos();