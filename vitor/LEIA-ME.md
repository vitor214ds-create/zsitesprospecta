# Vitor | Painel comercial da Z Sites

## Abrir agora

Para experimentar, abra o arquivo **public/vitor.html** no navegador. Ele inclui duas linhas e três empresas fictícias. Clique em Conversas, abra a barbearia e simule “Quanto custa um site?”. Em seguida, escreva “Pelo WhatsApp”, leia o resumo da proposta e responda “Aceito”. A simulação registra o aceite separadamente do pagamento. Essa demonstração é individual, com armazenamento no navegador. Use apenas dados fictícios nela.

## Instalar o painel compartilhado

Instale Node.js 24 LTS e extraia o projeto inteiro. No Windows, abra **vitor/Iniciar-Windows.cmd**. No macOS ou Linux, execute **node vitor/server.mjs** na raiz. Abra http://localhost:8787. O terminal mostra as senhas geradas para admin, atendente1 e atendente2. Para fixá-las, configure VITOR_ADMIN, VITOR_ATENDENTE1 e VITOR_ATENDENTE2 no ambiente do servidor. Guarde o terminal e os logs em local privado. Somente o administrador altera preços, confirma pagamentos e conecta as linhas.

A fila é processada a cada cinco segundos enquanto o processo está ligado. Fechar o navegador mantém o processamento. Desligar o computador interrompe o servidor. Para acesso por celular e equipe, hospede uma única instância atrás de um proxy HTTPS com acesso controlado, volume persistente e reinício automático. VITOR_HOST e PORT configuram endereço e porta. O painel usa autenticação HTTP Basic, que requer HTTPS fora do computador local. Preserve **vitor/data** em backups protegidos. Não inicie dois processos sobre o mesmo diretório. A simulação usa um relógio demonstrativo que começa em um dia útil às 10h de Brasília. O modo real usa a hora atual.

No Radar, abra Pedidos salvos → Exportar pedidos para o Vitor. No Vitor, use Importar CSV, confira a prévia e associe empresa, origem, serviço e motivo. Pedidos de plataformas mantêm a fonte para resposta no canal apropriado. O Radar existente pesquisa menções e anúncios. A segmentação geográfica do Vitor usa os dados informados no cadastro ou no CSV.

## Operar

Oportunidades mostra motivo e próxima ação. O formulário público fica em /interesse no servidor. A equipe verifica o pedido e o telefone antes de confirmar a abordagem comercial. “Conversas” permite simular o cliente, assumir a conversa, devolver ao agente e confirmar pagamento após conferência. Em “Meus números”, pause uma linha ou descubra os números oficiais. O aceite guarda a versão da proposta. No modo real, o catálogo começa sem prazo, entregáveis e condições aprovados. Preencha esses dados antes de operar. Exemplos de prazo, escopo e parcelamento da demonstração são fictícios.

O motor local usa regras comerciais. Opcionalmente o gateway de IA da Lovable classifica perguntas em intenções limitadas. O servidor escreve os compromissos e confere o catálogo. A habilitação exige LOVABLE_API_KEY, VITOR_AI_MODEL, VITOR_AI_ENABLED=1, VITOR_AI_MAX_BRL (limite superior conservador por chamada), VITOR_AI_DAILY_BRL e VITOR_AI_MONTHLY_BRL. O modelo, a tarifa e o gasto precisam ser aprovados pelo administrador. O agente funciona em simulação sem esses itens. O modo com modelo externo ainda não foi validado.

## Evidências

Execute **node --test vitor/test.mjs**. Os onze cenários estão identificados em **vitor/testes.txt**. Consulte também **Conectar-meu-primeiro-numero.md**.

## Alcance desta versão

A demonstração e o servidor local foram testados com dados fictícios. A conexão, os modelos, a entrega, os ecos do aplicativo, o limite e a tarifa da sua conta requerem verificação na Meta. O piloto mostra a última resposta do seu celular. O envio comercial utiliza textos em português e modelos de corpo simples com parâmetros posicionais. Outros formatos exigem adaptação. Para números que compartilham o portfólio com ferramentas externas, o painel conhece apenas seu próprio consumo. Reserve uma margem e confira WhatsApp Manager antes da ativação.

A interface atual apresenta o funil agregado, sem comparação histórica completa por período/origem/linha. A distribuição padrão é equilibrada. As regras por segmento/atendente e a retenção existem no motor e ainda não têm editor completo na interface. O controle de retenção limpa histórico de mensagens e auditoria, mas os demais registros e backups exigem gestão do administrador. A ativação foi projetada para uma única instância. O painel não conclui migração, cadastro oficial de números ou cobrança. A continuidade em produção e o comportamento da IA dependem de validação operacional.
