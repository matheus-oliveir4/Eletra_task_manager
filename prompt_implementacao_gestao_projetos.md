# Prompt de implementação — Plataforma colaborativa de projetos, tarefas e sprints

## 1. Instrução principal

Implemente uma plataforma de gerenciamento de projetos e atividades compartilhada entre equipes, conforme os requisitos funcionais deste documento.

Antes de implementar, leia o `agent.md` e os demais arquivos de instrução aplicáveis ao repositório. A stack, a arquitetura, as bibliotecas, os padrões de código, a infraestrutura e os procedimentos técnicos devem seguir essas instruções. Este prompt define o produto e seu comportamento; não substitui as orientações técnicas existentes.

Inspecione o que já existe e evolua a aplicação preservando funcionalidades válidas. Não se limite a criar um painel demonstrativo: os fluxos precisam funcionar de ponta a ponta, com dados persistidos, acesso por usuários diferentes e regras de negócio efetivas. Dados de exemplo podem auxiliar a demonstração, mas não substituir o funcionamento real.

Use o ClickUp como referência conceitual de organização, flexibilidade e colaboração, sem exigir reprodução de sua identidade visual ou de todos os seus recursos. O escopo obrigatório é o que está descrito aqui.

## 2. Objetivo e resultado esperado

O produto deve permitir que uma equipe saiba, a qualquer momento:

- Quais projetos existem e quais resultados cada um deve entregar.
- O que precisa ser feito, por quem, com qual prioridade e até quando.
- Como cada tarefa se divide em subtarefas e quais dependências existem.
- O que foi planejado para cada sprint e o que foi efetivamente entregue.
- Quais atividades estão atrasadas, bloqueadas ou aguardando aprovação.
- Qual é a capacidade disponível da equipe e como o trabalho está distribuído.
- Como prazos, esforço, custos e riscos estão evoluindo.

O ciclo central deve ser: criar projeto, compartilhar com a equipe, organizar backlog, decompor tarefas, planejar sprint, executar em colaboração, revisar entregas e encerrar a sprint com histórico preservado.

## 3. Organização e hierarquia

### 3.1 Ambiente da organização

Disponibilize um ambiente que reúna usuários, equipes, espaços, projetos, configurações e permissões. Usuários podem participar de diferentes equipes e projetos. Quando houver mais de uma organização, os dados e acessos devem permanecer isolados.

### 3.2 Espaços, projetos e listas

- Espaços organizam áreas, departamentos, clientes ou frentes de trabalho.
- Projetos pertencem a um espaço e concentram objetivo, escopo, integrantes, entregas e planejamento.
- Pastas ou agrupamentos opcionais podem organizar projetos relacionados, sem tornar a criação de um projeto simples excessivamente trabalhosa.
- Listas organizam conjuntos de tarefas, como backlog, etapas ou categorias de trabalho.
- Sprints representam ciclos de entrega de um projeto, com período e escopo próprios.
- Tarefas pertencem a um projeto e têm uma localização principal. Sua associação a uma sprint não deve gerar cópias independentes.
- Subtarefas pertencem a uma tarefa e continuam vinculadas ao mesmo projeto.

A sprint é uma dimensão de planejamento. Visualizar uma tarefa no backlog, no Kanban, no calendário ou em uma sprint deve representar o mesmo registro, com atualizações consistentes.

### 3.3 Cadastro e ciclo do projeto

O projeto deve possuir nome, descrição, objetivo, escopo, gestor, integrantes, início previsto, término previsto, prioridade, situação, entregas, marcos e orçamento opcional. Permita criar, editar, acompanhar e arquivar projetos.

Arquivamento preserva histórico e permite consulta ou restauração por pessoas autorizadas. Não confunda arquivamento com exclusão definitiva. Antes de ações que removam informações, informe o impacto sobre tarefas, arquivos, sprints e relatórios relacionados.

## 4. Usuários, equipes e permissões

Implemente os seguintes perfis funcionais, admitindo refinamentos compatíveis com o `agent.md`:

| Perfil | Capacidades esperadas |
| --- | --- |
| Administrador da organização | Gerenciar membros, espaços, configurações, permissões e recuperação de dados da organização. |
| Gestor de projeto | Administrar os projetos sob sua responsabilidade, integrantes, backlog, tarefas, sprints e aprovações. |
| Integrante | Consultar os projetos compartilhados consigo, colaborar e criar ou atualizar atividades conforme as permissões recebidas. |
| Cliente ou convidado | Acessar somente os projetos, documentos e entregas explicitamente compartilhados, com visualização, comentários ou aprovação conforme autorização. |

Regras obrigatórias:

- Compartilhar um projeto com uma equipe deve disponibilizar o trabalho aos seus integrantes autorizados, sem exigir compartilhar manualmente cada subtarefa.
- Participar da organização não concede acesso automático a todos os projetos.
- O criador da sprint pode administrá-la enquanto mantiver acesso ao projeto. Gestores e administradores também podem administrá-la e delegar essa capacidade.
- Permita distinguir visualização, comentário, edição e administração.
- Custo, orçamento e valores de horas podem ter acesso restrito, mesmo quando o trabalho operacional é compartilhado.
- Convites devem permitir acompanhar estados como pendente, aceito e revogado.
- Revogar acesso deve retirar a possibilidade de consultar ou alterar o conteúdo protegido, inclusive por links diretos, buscas, notificações, anexos e exportações.
- Histórico de autoria deve permanecer legível quando uma pessoa sair da equipe. Atividades abertas precisam permitir redistribuição.

## 5. Tarefas, subtarefas e checklists

### 5.1 Informações da atividade

Tarefas e subtarefas devem oferecer:

- Identificador estável, título, descrição e tipo, como atividade, correção ou entrega.
- Criador, responsável principal e colaboradores opcionais.
- Status, prioridade, etiquetas e campos personalizados.
- Datas de início e vencimento, estimativa de esforço e tempo realizado.
- Projeto, localização, sprint associada e relação com a tarefa principal, quando aplicável.
- Dependências, impedimentos e atividades relacionadas.
- Critérios de aceite, anexos, links, comentários e histórico de alterações.
- Acompanhantes que recebam as atualizações relevantes.

Permita criar, editar, atribuir, duplicar, pesquisar, filtrar, arquivar e atualizar atividades em lote, respeitando permissões. Duplicação deve deixar explícito o que será copiado e não copiar horas realizadas nem decisões históricas de aprovação como se pertencessem à nova tarefa.

### 5.2 Subtarefas

Uma tarefa pode conter várias subtarefas, cada uma com responsável, prazo, prioridade, status, comentários e estimativa próprios. A visão da tarefa principal deve mostrar o andamento das subtarefas e permitir abrir ou editar cada uma.

Suporte desdobramentos adicionais de subtarefas com limite documentado e apresentação compreensível. Impeça relações circulares e a associação entre projetos incompatíveis.

Por padrão, subtarefas acompanham a sprint da tarefa principal. A equipe pode planejar uma subtarefa separadamente em outra sprint, desde que a interface sinalize essa diferença e os relatórios contabilizem apenas o esforço realmente comprometido em cada ciclo.

Não considere a tarefa principal automaticamente concluída apenas porque as subtarefas terminaram: critérios de aceite, revisão e aprovação também precisam ser respeitados. A automação de fechamento, quando configurada, deve observar essas condições.

### 5.3 Checklists

Checklists são verificações simples dentro de uma atividade. Subtarefas são unidades de trabalho com acompanhamento próprio. Permita criar modelos de checklist e converter um item em subtarefa quando ele exigir responsável, prazo ou discussão próprios.

### 5.4 Status e impedimentos

Forneça um fluxo inicial como: A fazer, Em andamento, Em revisão e Concluído. Permita personalizar nomes, cores, ordem e etapas por equipe ou projeto, mantendo uma classificação funcional de não iniciado, em execução, concluído e cancelado.

Bloqueio deve registrar motivo, responsável pela resolução e data de abertura, sem apagar o estágio de execução da tarefa. Atraso deve ser calculado a partir do vencimento e da situação da atividade, não depender de marcação manual.

Se um status em uso for removido, exija uma correspondência para os registros existentes. Atividades canceladas devem aparecer separadas das entregas concluídas nos indicadores.

### 5.5 Dependências e validações

- Relacione atividades como predecessoras, sucessoras ou apenas relacionadas.
- Impeça dependências circulares e indique o que está bloqueando cada entrega.
- Destaque conflitos entre prazos, dependências e término da sprint.
- Permita definir se uma dependência pendente gera alerta ou impede o início ou a conclusão.
- Ao reagendar uma atividade, mostre o impacto nas dependentes e permita confirmar os ajustes necessários; não altere silenciosamente compromissos relacionados.

## 6. Backlog e sprints configuráveis pelo criador

### 6.1 Backlog

O backlog reúne demandas ainda não comprometidas em uma sprint. Permita ordenar, priorizar, estimar, atribuir, categorizar e filtrar atividades. Destaque demandas sem responsável, sem estimativa ou sem descrição suficiente para planejamento.

### 6.2 Configuração da sprint

O usuário criador deve definir livremente:

- Nome, objetivo e descrição.
- Projeto, participantes e pessoa responsável pelo ciclo.
- Data e horário de início e término, com fuso horário visível.
- Duração, inclusive períodos diferentes entre sprints.
- Dias úteis, feriados ou dias sem trabalho relevantes ao planejamento.
- Entregas, tarefas e subtarefas selecionadas.
- Método de estimativa: horas ou pontos de esforço.
- Capacidade planejada da equipe e regras de revisão ou aprovação.

Ofereça estados como Planejada, Em andamento, Encerrada e Cancelada. O fim do prazo deve sinalizar que a sprint está vencida; o encerramento exige conciliar pendências, por ação autorizada ou por automação explicitamente configurada.

### 6.3 Planejamento e início

- Permita selecionar atividades do backlog e visualizar esforço total, dependências, responsáveis e disponibilidade.
- Uma atividade executável não deve estar comprometida simultaneamente em duas sprints ativas. O histórico de participação em sprints anteriores deve ser preservado.
- Permita sprints paralelas para frentes diferentes, com aviso de sobreposição de capacidade das pessoas envolvidas.
- Ao iniciar a sprint, registre uma referência do escopo e esforço planejados para comparação posterior.
- Alterações posteriores continuam permitidas a quem tem autorização, mas devem registrar inclusões, remoções, mudanças de esforço e de prazo.
- Avise quando houver atividades com vencimento posterior ao término da sprint; uma exceção deve ficar explícita no planejamento.

### 6.4 Execução compartilhada

Disponibilize uma página da sprint com objetivo, período, integrantes, tarefas, subtarefas, entregas, indicadores e impedimentos. Mudanças feitas por uma pessoa devem aparecer para as demais, sem criar versões particulares dos mesmos registros.

Permita acompanhar a execução em lista ou Kanban, movimentar atividades entre status, registrar horas, comentar, anexar arquivos e solicitar revisão. Ao ocorrer edição concorrente, preserve alterações ou informe o conflito de forma clara, evitando perda silenciosa de trabalho.

### 6.5 Encerramento e continuidade

Antes do encerramento, apresente entregas concluídas, aprovações pendentes, atividades canceladas, bloqueios e trabalho restante. Para cada pendência, permita retornar ao backlog ou transferir para uma sprint futura.

Transferir uma pendência não duplica a tarefa e não transforma o resultado da sprint anterior em entrega concluída. Preserve o histórico e registre apenas o esforço restante no novo compromisso; a estimativa original continua consultável.

Registre resumo do ciclo, resultados, motivos de não conclusão e retrospectiva: o que funcionou, dificuldades e ações de melhoria. Ações de melhoria podem gerar tarefas no backlog.

### 6.6 Progresso sem dupla contagem

- Diferencie progresso operacional por quantidade de atividades de progresso por esforço.
- Para tarefas desdobradas e estimadas nas subtarefas, consolide o esforço pelas unidades executáveis, sem somar novamente o mesmo esforço na tarefa principal.
- Exiba quando a tarefa principal utiliza uma estimativa própria ou uma soma das subtarefas.
- Subtarefas planejadas em outro ciclo não devem compor o compromisso da sprint atual.
- Não calcule progresso de esforço quando não houver estimativas suficientes; mostre a ausência de dados.
- Conserve os resultados de sprints encerradas. Reabertura ou correção posterior exige permissão e registro explícito.

## 7. Colaboração, documentação e aprovações

### 7.1 Conversas no contexto do trabalho

Disponibilize comentários em tarefas, subtarefas e documentos, com respostas, menções a pessoas ou equipes e anexos. Registre autoria, edição e data. Permita acompanhar uma atividade sem ser seu responsável.

### 7.2 Comentários atribuídos

Um comentário pode ser atribuído a uma pessoa como solicitação acompanhável. Deve ter responsável, situação pendente ou resolvida e notificação de atribuição ou resolução. Solicitações obrigatórias não resolvidas devem impedir a aprovação ou conclusão conforme a regra do projeto.

### 7.3 Documentos e decisões

Permita criar e editar documentos compartilhados para instruções, atas, decisões e referências; vinculá-los a projetos e tarefas; manter histórico de versões; e comentar no contexto do documento. Respeite as permissões de leitura e edição.

### 7.4 Revisão de entregas

O responsável pode solicitar revisão a um aprovador autorizado. Este pode aprovar ou solicitar ajustes com justificativa. Registre versão ou evidência avaliada, pessoa, data e decisão.

Alterações materiais na entrega após aprovação devem indicar necessidade de nova revisão, sem apagar a aprovação anterior. Convidados podem aprovar somente os itens explicitamente compartilhados para essa finalidade.

## 8. Visualizações, navegação e busca

As visualizações devem utilizar a mesma base de atividades e manter filtros e permissões consistentes:

| Visualização | Entrega esperada |
| --- | --- |
| Lista ou tabela | Colunas configuráveis, ordenação, agrupamento, subtarefas expansíveis e edição permitida dos campos. |
| Kanban | Cartões agrupados por status ou outro campo, movimentação entre colunas e destaque de prazos e bloqueios. |
| Calendário | Atividades e marcos por data, com reagendamento sujeito às regras de prazo e dependência. |
| Cronograma Gantt | Períodos, marcos, dependências e impacto de mudanças no planejamento. |
| Carga de trabalho | Compromissos e disponibilidade por integrante e período. |
| Visão consolidada | Projetos e atividades de diferentes espaços acessíveis ao usuário, com filtros comuns. |

Disponibilize busca por título, identificador e conteúdo relevante, respeitando acesso. Permita filtrar por projeto, sprint, responsável, status, prioridade, etiqueta, período, bloqueio e campos personalizados.

Permita salvar visualizações pessoais ou compartilhadas e acessar itens recentes e favoritos. Ofereça uma visão "Meu trabalho" com atividades atribuídas, próximos prazos, atrasos, comentários atribuídos e aprovações pendentes.

## 9. Capacidade, tempo e finanças

### 9.1 Capacidade da equipe

Permita configurar disponibilidade por pessoa e período, considerando dias úteis, ausências e participação em diferentes projetos. Compare capacidade com esforço planejado e destaque sobrecarga antes da atribuição ou do início da sprint.

Sem estimativa, a atividade pode aparecer na quantidade de tarefas, mas não deve ser convertida arbitrariamente em horas. Pontos de esforço não devem ser tratados como horas nem usados como ranking de produtividade individual. Estimativas de pontos de equipes diferentes não devem ser somadas sem uma escala compatível.

### 9.2 Registro de tempo

Permita lançamento manual e cronômetro por tarefa ou subtarefa, com pessoa, data, duração e observação. Evite cronômetros simultâneos para a mesma pessoa. Correções devem preservar rastreabilidade. Compare estimado e realizado por atividade, projeto e sprint.

### 9.3 Orçamento e custos

Permita orçamento do projeto, custo por hora autorizado, despesas adicionais e classificação de horas faturáveis quando aplicável. Apresente previsto, realizado e saldo, distinguindo custo incorrido de projeção de custo futuro.

Não exponha valores financeiros a perfis sem autorização. Use a moeda definida para o projeto; não some moedas distintas sem conversão explicitamente configurada. Ausência de orçamento ou valor de hora não deve resultar em custos fictícios.

## 10. Metas, entregas, marcos e riscos

- Permita associar objetivos e metas mensuráveis aos projetos, com indicador, valor-alvo, prazo e responsável.
- Entregas devem se relacionar às tarefas necessárias e aos seus critérios de aceite.
- Marcos representam eventos importantes do cronograma e não precisam ter esforço próprio.
- Registre riscos com descrição, probabilidade, impacto, responsável, resposta planejada, prazo e situação.
- Permita transformar uma ação de mitigação em tarefa vinculada ao risco.
- Diferencie risco futuro de impedimento que já está afetando a execução.

## 11. Painéis, indicadores e relatórios

Disponibilize painéis pessoais, de projeto, de equipe e de sprint. Cada indicador deve indicar período, filtros e critério de cálculo.

Indicadores mínimos:

- Projetos por situação e entregas próximas.
- Atividades por status, responsável, prioridade e vencimento.
- Pendências, atrasos, bloqueios e aprovações aguardadas.
- Progresso de tarefas e subtarefas e avanço das entregas.
- Escopo e esforço planejados versus realizados por sprint.
- Inclusões, remoções e trabalho transferido entre ciclos.
- Estimativa versus horas realizadas e capacidade versus alocação.
- Orçamento, custos e riscos relevantes, conforme permissão.

Inclua gráficos de sprint quando houver dados suficientes: burndown para trabalho restante ao longo do tempo, burnup para trabalho concluído e mudanças de escopo, e velocidade para entregas concluídas por ciclo em uma escala comparável.

Sprints encerradas devem preservar a referência do planejamento e do resultado de fechamento. Cancelamentos, transferências e alterações de escopo precisam ficar visíveis; não podem melhorar artificialmente os indicadores.

Permita exportar relatórios e dados filtrados. Os totais apresentados devem refletir os itens visíveis e autorizados, sem revelar informações restritas por agregação.

## 12. Modelos, formulários e automações

### 12.1 Modelos reutilizáveis

Permita modelos de projeto, sprint, tarefa, subtarefas e checklists. O usuário deve escolher os elementos a reutilizar, como campos, responsáveis, estrutura e prazos relativos. Alterar um modelo não modifica retroativamente os registros já criados.

### 12.2 Formulários de entrada

Permita criar formulários para solicitações internas ou de clientes, com campos obrigatórios e destino configurado. Cada envio válido gera uma demanda rastreável no backlog, com solicitante, data, anexos e respostas.

Defina se o formulário é interno ou acessível por link. Acesso ao formulário não concede acesso ao projeto nem a outros envios. Permita triagem, categorização e priorização das solicitações.

### 12.3 Automações configuráveis

Ofereça regras com gatilho, condições e ações. Exemplos de comportamento esperado:

- Ao entrar em revisão, atribuir um revisor e notificá-lo.
- Ao atingir o vencimento com trabalho pendente, avisar o responsável e o gestor.
- Ao criar uma demanda de determinada categoria, aplicar um modelo e encaminhar à equipe correspondente.
- Ao concluir todas as subtarefas, encaminhar a tarefa principal para revisão, observando os critérios de aceite.
- Ao encerrar uma sprint, preparar o próximo ciclo conforme configuração e apresentar as pendências para destinação.

Permita ativar, pausar, editar e consultar o histórico de execução, incluindo falhas. Evite ciclos infinitos e ações duplicadas. A automação não pode ampliar permissões nem contornar aprovações obrigatórias.

### 12.4 Atividades recorrentes

Permita recorrência diária, semanal, mensal ou personalizada, com início, término opcional, responsável e política de geração. Diferencie recorrência por calendário de recorrência após a conclusão. Preserve a individualidade e o histórico de cada ocorrência.

## 13. Notificações e integrações

### 13.1 Notificações

Disponibilize central com lidas e não lidas, link para o contexto e preferências por tipo de evento. Cubra atribuições, menções, comentários atribuídos, vencimentos, alterações relevantes, bloqueios, revisões e início ou encerramento de sprints.

Evite duplicações e permita reduzir avisos sem ocultar pendências operacionais. Notificações não podem expor conteúdo de projetos aos quais o destinatário perdeu acesso. Canais externos dependem de conexão efetivamente configurada.

### 13.2 Calendário e outras ferramentas

Permita conectar calendário e ferramentas de comunicação ou trabalho compatíveis com as orientações do projeto. Cada integração deve informar o que sincroniza, sua direção, última atualização, estado e falhas. Desconectar deve interromper novas sincronizações sem apagar o histórico interno.

Impeça duplicações em novas tentativas de sincronização. Não declare uma integração concluída apenas por exibir um botão: ela precisa executar o fluxo real quando configurada. Na ausência de credenciais ou de escolha do provedor, registre a dependência e apresente estado claro de "não configurada", sem simular sucesso.

### 13.3 Importação e exportação

Permita importar atividades a partir de CSV ou planilha com mapeamento de colunas, prévia e validação. Preserve relações de subtarefas quando forem fornecidos identificadores compatíveis e apresente erros por linha. Não crie duplicações silenciosas em reimportações.

Permita exportar projetos, tarefas, subtarefas e relatórios em formatos adequados, respeitando filtros, acesso e relações entre registros. Uma exportação operacional não deve ser apresentada como backup completo se não contiver todos os dados necessários à recuperação.

## 14. Segurança, histórico e recuperação

- Garanta identificação dos usuários e aplicação efetiva das permissões em todas as operações, conforme os mecanismos definidos no `agent.md`.
- Registre autor, momento e conteúdo relevante de alterações em responsáveis, prazos, status, esforço, sprints, permissões e aprovações.
- Preserve valores anteriores e posteriores quando necessários para compreender a mudança.
- Ofereça recuperação de itens arquivados ou removidos dentro de uma política de retenção explícita.
- Preveja backup e restauração compatíveis com a infraestrutura definida no projeto, com procedimento documentado e verificado em ambiente seguro.
- Acessos a anexos, documentos e relatórios devem seguir a mesma proteção dos respectivos projetos.
- Ações sensíveis devem informar claramente alcance, consequências e possibilidade de reversão.

## 15. Experiência de uso

A interface deve ser em português do Brasil, com linguagem clara, navegação consistente e boa experiência no computador e no celular. Priorize os fluxos de criação rápida, atualização diária e acompanhamento da sprint.

Requisitos de experiência:

- Criar uma tarefa simples deve exigir poucos campos; detalhes avançados podem ser preenchidos depois.
- Exiba sempre o contexto de projeto, sprint e tarefa principal quando aplicável.
- Ofereça estados de carregamento, vazio, erro, salvamento e ausência de permissão.
- Preserve o trabalho preenchido quando ocorrer um erro recuperável.
- Não apresente botões ou ações como disponíveis quando não executam o comportamento anunciado.
- Suporte navegação por teclado, foco visível e alternativas a interações de arrastar e soltar.
- Use texto ou ícones além de cor para comunicar status, prioridade e bloqueio.
- Datas devem respeitar o fuso configurado para o ambiente, com indicação quando o fuso do usuário for diferente. Valide início anterior ao término e trate datas sem horário de forma consistente.
- Recursos de finanças, pontos e aprovações podem ser habilitados conforme a necessidade do projeto, sem obrigar equipes simples a preencher tudo.

## 16. Fluxos e critérios de aceite

Valide os cenários abaixo com usuários e papéis distintos. Os resultados precisam ser observáveis na aplicação; não basta que a tela exista.

| ID | Cenário | Resultado esperado |
| --- | --- | --- |
| AC-01 | Gestor cria projeto e compartilha com uma equipe | Integrantes autorizados encontram o projeto e colaboram no mesmo conjunto de registros. |
| AC-02 | Usuário sem acesso tenta abrir um projeto | Não acessa conteúdo por página, busca, anexo, relatório ou link direto. |
| AC-03 | Responsável divide uma tarefa entre pessoas | Subtarefas mantêm responsáveis, prazos e status próprios e aparecem consolidadas na tarefa principal. |
| AC-04 | Criador define uma sprint com duração própria | O período informado é respeitado e o ciclo fica visível à equipe autorizada. |
| AC-05 | Equipe planeja uma sprint | Backlog, estimativas, capacidade e dependências ajudam a identificar compromissos inviáveis. |
| AC-06 | Uma pessoa atualiza uma subtarefa | Outros integrantes veem a atualização nas visualizações e indicadores correspondentes. |
| AC-07 | Tarefa e subtarefas têm esforço relacionado | O mesmo esforço não é contado duas vezes no projeto, na carga ou na sprint. |
| AC-08 | Escopo muda após o início da sprint | A referência inicial permanece consultável e a mudança aparece no histórico e nos indicadores. |
| AC-09 | Uma entrega exige aprovação | Somente aprovador autorizado decide; ajustes e aprovações ficam registrados. |
| AC-10 | Sprint encerra com pendências | O usuário destina as pendências, preserva o resultado anterior e não cria cópias da mesma tarefa. |
| AC-11 | Usuário tenta criar dependência circular | A operação é impedida com explicação compreensível. |
| AC-12 | Atividade muda no Kanban | Lista, calendário, detalhes e painéis refletem o mesmo estado após atualização. |
| AC-13 | Há comentário atribuído obrigatório | Responsável recebe a solicitação e a conclusão respeita a regra de resolução. |
| AC-14 | Membro registra horas e despesas | Comparativos são atualizados; pessoas sem acesso financeiro não veem valores restritos. |
| AC-15 | Formulário recebe uma solicitação | Surge uma demanda no backlog correto sem conceder acesso indevido ao solicitante. |
| AC-16 | Automação ou recorrência é acionada | Executa a regra uma única vez por ocorrência válida, com histórico e falhas visíveis. |
| AC-17 | Arquivo com dados inválidos é importado | A prévia mostra problemas por linha e evita gravação ou duplicação silenciosa. |
| AC-18 | Cliente recebe acesso a uma entrega | Consegue realizar apenas as ações concedidas e não acessa outros itens ou valores internos. |
| AC-19 | Projeto é arquivado e restaurado | Histórico, vínculos, permissões e registros relacionados continuam consistentes. |
| AC-20 | Duas pessoas alteram o mesmo registro | Não ocorre perda silenciosa de alterações; o resultado ou o conflito é comunicado. |
| AC-21 | Modelo ou campo personalizado é aplicado | As configurações são reutilizadas sem copiar histórico indevido nem alterar instâncias anteriores. |
| AC-22 | Um risco gera ação de mitigação | A tarefa fica vinculada ao risco e pode ser planejada e acompanhada pela equipe. |
| AC-23 | Conexão externa não foi configurada | A aplicação indica a dependência; não informa sincronização ou envio fictícios. |
| AC-24 | Relatório compara sprints encerradas | Mantém os resultados históricos e distingue conclusões, cancelamentos e transferências. |
| AC-25 | Backup é restaurado em ambiente seguro | Dados e relações essenciais podem ser recuperados pelo procedimento documentado. |

### Exemplo integrado de uso

Uma gestora cria o projeto "Novo portal", compartilha com Design, Desenvolvimento e Conteúdo e cadastra a entrega "Página inicial publicada". A tarefa "Construir página inicial" é dividida em "Desenhar layout", "Implementar página" e "Validar conteúdo", com pessoas e estimativas próprias.

A gestora cria uma sprint com período escolhido por ela, seleciona as atividades e verifica a capacidade da equipe. Durante a execução, o layout é aprovado, uma dependência da implementação fica bloqueada e uma solicitação de ajuste é atribuída em comentário. Todos acompanham o mesmo andamento.

Ao encerrar o ciclo, a implementação está concluída e a validação de conteúdo continua pendente. A pendência é planejada no ciclo seguinte, com esforço restante explícito. A sprint encerrada conserva o que foi planejado e entregue, e a tarefa principal só é concluída quando a entrega satisfizer seus critérios de aceite.

## 17. Sequência de implementação e entrega

Organize o trabalho em incrementos funcionais:

1. Acesso, equipes, espaços, projetos e compartilhamento.
2. Tarefas, subtarefas, checklists, status, campos, dependências e histórico.
3. Backlog, planejamento, execução e encerramento de sprints.
4. Colaboração, documentos, aprovações e notificações.
5. Visualizações, capacidade, indicadores, horas, custos, metas e riscos.
6. Modelos, formulários, automações, recorrência, integrações, importação, exportação e recuperação.

Essa sequência não reduz o escopo a um MVP. Todos os módulos fazem parte do produto solicitado. Uma fase só deve ser tratada como concluída quando suas interações e regras funcionarem, não apenas quando as telas estiverem prontas.

Faça escolhas funcionais pequenas de forma consistente com este documento e registre decisões relevantes. Solicite esclarecimento apenas quando uma ambiguidade alterar materialmente o resultado ou bloquear uma integração indispensável. Não invente credenciais, regras externas nem resultados de validação.

Ao concluir, apresente:

- Funcionalidades entregues e como executar os principais fluxos.
- Critérios de aceite verificados e resultados efetivamente observados.
- Configurações necessárias para serviços externos e recuperação de dados.
- Limitações reais, pendências e decisões relevantes, sem declarar concluído o que ainda depende de implementação ou validação.

O resultado deve permitir uso cotidiano por uma equipe real, do recebimento da demanda até a aprovação da entrega, com responsabilidades claras, planejamento por sprints e histórico confiável.
