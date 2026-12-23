# Cinema ou Sofrimento

Roleta para duas ou mais pessoas, feita com React, TypeScript, Vite, Tailwind, GSAP e Lucide. Uso pessoal e não comercial no plano Hobby da Vercel. Os nomes, favoritos, notas, filmes assistidos e até mil sorteios ficam no navegador de cada dispositivo. Um link com `?filme=ID` compartilha o filme e, quando aplicável, o modo Cassino Indiano.

## Publicar na Vercel

1. Em **Add New → Project**, importe `Razera44/Roleta-Da-Desgra-a` da sua conta pessoal do GitHub. Use a raiz do repositório, o preset Vite e Node.js 24.x. Mantenha os comandos padrão de instalação e desenvolvimento.
2. Em **Environment Variables**, crie `TMDB_ACCESS_TOKEN` nos ambientes Production, Preview e Development que for usar. Copie o **API Read Access Token** das [configurações do TMDB](https://www.themoviedb.org/settings/api), sem a palavra Bearer. Nunca coloque o valor no código, no Git ou em variáveis públicas.
3. Clique em **Deploy**. Se mudar a variável depois, faça um novo deploy. Verifique `/api/movies?id=550` na URL publicada. Com o token válido, ela retorna JSON. Sem o token, a função retorna HTTP 204 e a roleta usa o catálogo local.

## Desenvolvimento local com a Vercel CLI

Para rodar sem vincular uma conta, use Node.js 24.x, execute `npm ci` e depois `npm run dev:vercel -- --local`. O catálogo local funciona sem credenciais.

Use Node.js 24.x. Após importar o projeto, execute na raiz:

```sh
npm ci
npx vercel login
npx vercel link
npx vercel env pull .env.local
npm run dev:vercel
```

Escolha o projeto já importado. Abra o endereço indicado pela CLI. Alternativamente, copie .env.example para .env.local e preencha a variável localmente. O arquivo local está ignorado pelo Git. O comando `npm run dev` inicia apenas o Vite e é usado internamente pela CLI. Para testar a função junto com a interface, use `npm run dev:vercel`.

```sh
npm test
npm run build
```

Os testes usam uma resposta simulada do TMDB e dispensam credenciais. O build verifica os tipos e gera dist. A Vercel compila api/movies.ts separadamente. O fallback da SPA exclui /api.

## Dados e consumo

- Cinema exige 7,5 ou mais com 500 votos. Sofrimento exige 25 votos e nota positiva até 4,5. Inassistível fica abaixo de 2, Horrível vai de 2 até menos de 3,5 e Ruim de 3,5 até 4,5.
- A função aceita apenas GET, usa destinos fixos no TMDB e limita a consulta externa a 5 segundos. A descoberta embaralha até 500 páginas por combinação de filtros e guarda a primeira por uma hora. Mistura títulos populares com outras páginas. No Sofrimento sem país ou idioma, 20% das rodadas priorizam a Índia. Uma consulta de detalhes inclui vídeos e provedores. O cache de sucesso dura 1 hora no navegador e 6 horas na CDN, com revalidação em segundo plano por até 24 horas. A rota é pública. Acompanhe o consumo em Usage na Vercel.
- Sem API, a seleção usa 476 registros históricos do [conjunto TMDB de Asaniczka](https://www.kaggle.com/datasets/asaniczka/tmdb-movies-dataset-2023-930k-movies), com sinopses em inglês e pôsteres do TMDB. Os dados podem divergir dos atuais. Na ausência de trailer ou ofertas, há links para pesquisar no YouTube e consultar o TMDB.
- Dados e imagens © respectivos titulares. This product uses the TMDB API but is not endorsed or certified by TMDB. Disponibilidade de streaming no Brasil fornecida por JustWatch via TMDB.

## Prioridade trash

Em Filtros, a preferência “Priorizar filmes tão ruins que fazem rir” fica ligada por padrão e é salva no navegador. Só afeta rodadas de Sofrimento. Na página sorteada ou no catálogo local, um filme com indícios de humor recebe peso 4 e os demais recebem peso 1. Os indícios incluem curadoria manual, paródia, criaturas improváveis e comédia misturada com terror ou ficção científica. A seleção manual complementar passa de 8% para 20% quando disponível fora das rodadas com prioridade indiana. A estimativa é subjetiva e não altera a nota do TMDB nem exige novas consultas.

## Roleta Russa e estatísticas

A Roleta Russa reúne cinco títulos diferentes de Cinema e um de Sofrimento. Cada título tem uma chance em seis. Se os filtros forem restritivos demais, ajuste a seleção. A raridade é uma classificação divertida baseada na nota TMDB. O botão Estatísticas no rodapé reúne os dados da dupla e sete conquistas permanentes neste navegador. O total de desistências é compartilhado.

## Efeitos da revelação

Os sorteios abrem cortinas sobre o resultado. Notas a partir de 8,5 recebem confetes dourados e notas abaixo de 3,5 recebem interferência de TV. O controle de som ativa o toque de cada raridade. Em navegadores com suporte à vibração, abra Quem escolhe? e marque Vibrar durante o sorteio. Movimento reduzido desativa as animações e a vibração. Abrir o histórico não reproduz a revelação.

## Sessões de Sofrimento

O Cassino Indiano é um modo independente. Ele aceita filmes da Índia com até 6,5 e pelo menos 25 votos. País e nível de Sofrimento são ignorados. Ação, fantasia e indícios de efeitos especiais recebem peso 4. O Bingo Indiano tem cartelas próprias. O catálogo local contém apenas os títulos indianos disponíveis no recorte histórico. O medidor é uma brincadeira calculada como 10 menos a nota do TMDB, com uma casa decimal. Na ficha do filme, abra Bingo Trash e desafio. Marque três acontecimentos em linha, coluna ou diagonal. A dupla pode trocar a tarefa antes de registrar quem desistiu primeiro. O registro conta uma única vez e pode ser desfeito. Volte pelo histórico para continuar a cartela do filme neste navegador.

## Quem escolhe?

Abra o menu de participantes ou use o botão no rodapé. Adicione nomes e mantenha pelo menos duas pessoas ativas. Cada pessoa ativa tem uma chance igual de escolher o filme. O botão de menos coloca a pessoa em Fora do sorteio. Use o botão de mais para trazê-la de volta com as mesmas notas e desafios. Editar um nome renomeia o participante existente. A maior diferença de notas considera todas as avaliações salvas, inclusive as de quem ficou fora da rodada atual.

## Salas online opcionais

Ative o login anônimo no Supabase Auth. Para um projeto novo, habilite pg_cron e execute `supabase/migrations/20260101000000_salas.sql` no SQL Editor. A migração ativa RLS e publica a tabela no Realtime. Se o Cron já foi agendado, mantenha apenas uma tarefa cine-expirar-salas. As salas expiram após seis horas sem atividade e a limpeza roda uma vez por hora.

Na Vercel, configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` (sb_publishable_) e publique novamente. Nunca inclua service_role, tokens privados ou senhas no bundle. Sem as duas variáveis, a página inicial continua local.

Abra Online, informe o apelido e crie a sala. Teste o convite em outro navegador ou dispositivo, pois abas do mesmo perfil compartilham a identidade anônima. Compartilhe o código só com os convidados. Os participantes veem apelidos e votos da sala. O anfitrião envia uma lista de IDs do catálogo e o banco escolhe um deles. A votação é consultiva. Sair da sala transfere a função de anfitrião se houver participantes. Fechar a aba mantém a vaga para reconexão. A expiração das salas não exclui usuários anônimos no Auth. Monitore limites de cadastro e uso no Supabase.
