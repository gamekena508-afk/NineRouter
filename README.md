# NineRouter

**Free First — um endpoint local para múltiplos provedores de IA.**

NineRouter é uma distribuição independente, experimental, baseada no projeto MIT [9Router, de decolua e colaboradores](https://github.com/decolua/9router). A edição prioriza a descoberta de modelos gratuitos, organização de conexões, visibilidade de cotas e uma interface vermelha responsiva. Não é um serviço de inferência: conecta clientes aos provedores configurados por você.

## Interface

Capturas da edição compilada em uma instalação limpa, sem contas reais.

![Free First — provedores gratuitos em primeiro lugar](docs/screenshots/01-providers-free-first.png)

![Catálogo arquivado e cartões responsivos](docs/screenshots/02-archived-providers.png)

| Tema claro | Combos |
|---|---|
| ![Tema claro](docs/screenshots/03-light-theme.png) | ![Combos](docs/screenshots/04-combos.png) |

| Quota Tracker | Usage — topologia demonstrativa |
|---|---|
| ![Cotas](docs/screenshots/05-quota.png) | ![Topologia](docs/screenshots/06-usage-topology-demo.png) |

A topologia usa conexões e eventos sintéticos exclusivamente para demonstrar a animação; nenhuma inferência real foi executada.

## Recursos

| Área | Recursos |
|---|---|
| Providers | Free Tier primeiro, Custom, OAuth, API Key e catálogo arquivado; busca, filtros e testes de conexão |
| Endpoint & Key | Endpoint compatível com OpenAI, chaves locais e gerenciamento de acesso |
| Combos | Combinação de modelos e fallback conforme configuração |
| Usage | Métricas, histórico e topologia animada de conexões |
| Quota Tracker | Cotas informadas pelas rotas compatíveis |
| Token Saver | Ferramentas de economia de contexto |
| Media Providers | Rotas de imagem, voz, embedding, vídeo e web conforme disponibilidade |
| CLI Tools | Integrações opcionais com ferramentas de desenvolvimento |

**Free First não significa gratuito ilimitado.** Uma rota pode exigir conta, chave, plano ou ter cotas variáveis. Rotas não homologadas ou encerradas permanecem separadas. Não execute testes de provedores sem conferir possíveis custos.

## Instalação a partir do código

Requisitos: Node.js 24 LTS, npm e Git. A versão de desenvolvimento é distribuída como código, não como pacote npm ou instalador oficial.

```bash
git clone https://github.com/gamekena508-afk/NineRouter.git
cd NineRouter
npm ci
```

Crie um arquivo local `.env.local` baseado em `.env.example`. Configure uma senha inicial forte e um JWT_SECRET aleatório. Não compartilhe esse arquivo. Em seguida:

```bash
npm run dev:webpack
```

Abra http://127.0.0.1:20129. A instalação inicia sem contas, chaves de provedores ou sessões distribuídas. Para produção local, use `npm run build` e `npm start`. Não exponha diretamente à internet; a configuração padrão é loopback.

### Configurar provedores

1. Entre em Providers, começando pela categoria Free Tier.
2. Escolha o provedor e conecte sua própria conta ou chave pela interface.
3. Confira a oferta, limites e termos do provedor; teste somente as conexões desejadas.
4. Em Endpoint & Key, crie sua chave local e consulte os identificadores de modelos.

O endpoint de chat compatível é `http://127.0.0.1:20129/v1/chat/completions`. Consulte `/v1/models` para listar as rotas disponíveis. Não há garantia de disponibilidade de modelos gratuitos.

Os segredos OAuth de aplicativos herdados foram retirados desta distribuição. Os fluxos que dependem desses segredos exigem configuração de credenciais autorizadas do próprio usuário, conforme `.env.example`; não estão homologados neste lançamento. IDs de clientes públicos e marcas de provedores continuam sujeitos às condições dos respectivos serviços.

## Privacidade e segurança

Os dados persistentes usam um diretório NineRouter separado da instalação 9Router anterior (`%APPDATA%/NineRouter` no Windows e `~/.NineRouter` em sistemas Unix por padrão). É possível definir DATA_DIR. O repositório não inclui bancos de dados, tokens de sessão, contas pessoais, logs ou históricos antigos. A telemetria de página herdada foi removida. Funcionalidades opcionais de CLI, túnel, sincronização e MITM podem acessar configurações externas quando acionadas; revise sua finalidade e permissões antes de utilizar.

A atualização desta edição é por Git. O pacote npm original 9router não corresponde a NineRouter. Veja [segurança](docs/SECURITY.md) e [arquitetura](docs/ARCHITECTURE.md).

## Apoie o desenvolvimento

[Doar via LivePix](https://livepix.gg/julianshin)

## Licença e créditos

MIT. Copyright original (c) 2024–2026 decolua e colaboradores; veja [LICENSE](LICENSE). NineRouter é uma distribuição independente, não afiliada oficialmente ao projeto original. Créditos ao [9Router](https://github.com/decolua/9router) e às bibliotecas e provedores integrados. Os logotipos de terceiros identificam serviços e não implicam parceria.

**Validação desta edição:** instalação independente, compilação standalone, 179 rotas geradas, quatro larguras de tela verificadas, seis capturas e zero erros JavaScript coletados no ensaio visual. Sem homologação completa de inferência externa. Auditoria npm de produção reduziu 15 ocorrências para duas (uma alta e uma moderada, relacionadas a Monaco/DOMPurify; nenhuma crítica). Não exponha o servidor à internet.

**Status:** desenvolvimento experimental. A validação local não substitui uma auditoria completa de segurança nem garante autenticação e inferência em todos os provedores.
