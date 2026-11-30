# ⚽ FUTEBOL LEGENDS — Protótipo Multiplayer HTML5

Jogo de cartas colecionáveis e simulação tática de futebol em tempo real construído com **HTML5, CSS3, JavaScript (ES6+), Vite e Supabase**.

---

## 📁 Estrutura de Pastas

```text
futebol-legends/
├── index.html                          # Interface completa (5 telas responsivas)
├── package.json                        # Dependências (Vite + Supabase JS)
├── vite.config.js                      # Configuração do servidor local e mobile LAN
├── .env.example                        # Modelo de variáveis de ambiente públicas
├── .gitignore
├── README.md                           # Este guia de instalação e publicação
├── src/
│   ├── main.js                         # Orquestrador de UI, telas, escalação e playback
│   ├── config/
│   │   └── gameConfig.js               # Pesos por posição, compatibilidade, formações e estratégias
│   ├── data/
│   │   └── players.json                # 28 cartas históricas (Ronaldo Fenômeno, Pelé, Yashin, etc.)
│   ├── engine/
│   │   ├── ratingEngine.js             # Cálculo ponderado de OVR, validação e entrosamento
│   │   └── simulationEngine.js         # Motor determinístico (Mulberry32) de 90 minutos
│   ├── services/
│   │   ├── supabaseClient.js           # Conexão segura com Supabase (apenas chave anon)
│   │   └── multiplayerService.js       # Criação/entrada em salas por código, Realtime e Edge Function
│   ├── styles/
│   │   ├── main.css                    # Tema visual, layout responsivo e componentes
│   │   ├── cards.css                   # Estilização das 5 raridades e modal de atributos
│   │   └── pitch.css                   # Campo tático interativo, placar ao vivo e linha do tempo
│   └── ui/
│       └── cardRenderer.js             # Renderização modular das cartas colecionáveis
├── supabase/
│   ├── schema.sql                      # Tabela match_rooms, índices, triggers e RLS
│   └── functions/
│       └── simulate-match/
│           └── index.ts                # Edge Function segura para validação e simulação no servidor
└── tests/
    └── simulation.test.js              # Suíte de testes automatizados (Node native test runner)
```

---

## 🚀 1. Execução Local e Testes Automatizados

1. **Instale as dependências:**
   ```bash
   npm install
   ```

2. **Execute os testes automatizados do motor matemático:**
   ```bash
   npm test
   ```

3. **Inicie o servidor de desenvolvimento:**
   ```bash
   npm run dev
   ```
   Acesse `http://localhost:5173`. Mesmo sem configurar o Supabase inicialmente, o modo **JOGAR (VS CPU / TESTE)** já funciona localmente.

---

## 🗄️ 2. Configuração do Supabase (Multiplayer Online)

1. Crie uma conta gratuita em [supabase.com](https://supabase.com) e clique em **New Project**.
2. No painel do projeto, acesse **SQL Editor** → **New Query**, cole todo o conteúdo de `supabase/schema.sql` e clique em **Run**.
3. Acesse **Project Settings** → **API** e copie:
   - **Project URL**
   - **anon / public key** (⚠️ Nunca exponha a `service_role` key no frontend).
4. Na raiz do projeto, crie o arquivo `.env` a partir do `.env.example`:
   ```bash
   cp .env.example .env
   ```
   Preencha com suas credenciais públicas e reinicie o `npm run dev`.

### Implantando a Edge Function (Validação Autoritativa no Servidor)
Para executar a simulação exclusivamente no servidor via Supabase Edge Functions:
```bash
npx supabase login
npx supabase link --project-ref SEU_PROJECT_REF
npx supabase functions deploy simulate-match --no-verify-jwt
```

---

## 📱 3. Como Publicar e Testar com Dois Aparelhos Diferentes

### Opção A — Teste Rápido na Mesma Rede Wi-Fi (PC + Celular)
1. Rode `npm run dev` (o `vite.config.js` já está configurado com `host: true`).
2. Observe no terminal o endereço **Network** (ex: `http://192.168.1.15:5173`).
3. Abra `http://localhost:5173` no computador e `http://192.168.1.15:5173` no navegador do celular.

### Opção B — Publicação na Internet (Vercel / Netlify)
1. Suba o repositório para o GitHub.
2. Importe o projeto na **Vercel** ou **Netlify** (Build Command: `npm run build`, Output Directory: `dist`).
3. Nas configurações de **Environment Variables** da hospedagem, adicione `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
4. Faça o deploy e abra o link público em dois aparelhos diferentes (ex: 4G no celular e Wi-Fi no PC):
   - **Aparelho 1:** Digite o apelido → **CRIAR PARTIDA ONLINE** → Copie o código de 6 caracteres.
   - **Aparelho 2:** Digite o apelido → Insira o código → **ENTRAR COM CÓDIGO**.
   - Ambos montam suas equipes e clicam em **CONFIRMAR ESCALAÇÃO**. A partida será simulada uma única vez e exibida de forma idêntica nos dois dispositivos!
