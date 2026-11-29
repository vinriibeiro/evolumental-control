# Cursos e materiais (Google Drive)

**Meus Cursos** (`/cursos`) reúne cursos do Google Drive e do YouTube, com módulos, visualizadores integrados, progresso e retomada de aulas.

## O que fica onde

| Onde | O quê |
|---|---|
| **Google Drive** | Os arquivos (vídeos, PDFs, documentos…). Continuam lá, com as permissões de sempre. |
| **App (local ou Supabase)** | Só referências: IDs do Drive, nomes, tipos (MIME), tamanho, hierarquia, ordem, nome personalizado, ocultação, vínculo com matéria/tópico e o progresso (concluído, último acesso). |

A visualização padrão usa o leitor incorporado do Google. Os leitores de PDF e HTML carregam o arquivo pela API com autorização de leitura. O leitor de PDF grava as marcações separadamente e oferece uma cópia offline opcional. O leitor de HTML mantém o documento em memória durante a exibição. [Leitor PDF](LEITOR-PDF.md)

- **Modo local:** catálogo e progresso ficam no IndexedDB **deste navegador**.
- **Supabase:** tabelas `course_sources`, `course_nodes` e `course_progress`, com RLS por usuário; sincronizam entre aparelhos da mesma conta.
- Ver os arquivos exige internet e permissão no Drive.

## Três autorizações diferentes

1. **Importar metadados** — o importador pede, por um clique, um token do Google com o escopo `drive.metadata.readonly` (nomes, tipos e pastas; sem conteúdo, sem escrita). Fluxo de token do Google Identity Services no navegador: **sem client secret e sem refresh token**. O token dura ~1 hora e fica só na memória da aba (não vai para banco, `localStorage`, logs ou Git). Sair da conta revoga o token.
2. **Ver o arquivo** — o iframe do Google usa a **sessão Google do próprio navegador**. O token do importador não autentica o iframe, e o login no VLM Control não dá acesso ao Drive. Se o arquivo for restrito, a pessoa precisa estar logada no Google com uma conta que tenha acesso.
3. **Catálogo e progresso** — protegidos pelo login do app (Supabase + RLS) ou pelo navegador (modo local).

O app nunca torna arquivos públicos nem altera permissões do Drive.

### Por que não há backend

O app é uma SPA estática. Para ler metadados basta um token de curta duração obtido no navegador; um backend só seria necessário para guardar refresh tokens/segredos e sincronizar sozinho — o que aqui não é preciso (a atualização é manual, pelo botão **Atualizar do Drive**).

## Configuração mínima (uma vez)

### 1. ID do cliente OAuth do Google

1. [Google Cloud Console](https://console.cloud.google.com/) → crie (ou escolha) um projeto.
2. **APIs e serviços → Biblioteca** → ative a **Google Drive API**.
3. **Tela de consentimento OAuth** → tipo *Externo*, status *Em teste* → em **Usuários de teste**, adicione o seu e-mail Google. Escopo: `.../auth/drive.metadata.readonly`.
4. **Credenciais → Criar credenciais → ID do cliente OAuth → Aplicativo da Web**. Em **Origens JavaScript autorizadas**, inclua `http://localhost:5173` e a URL de produção (ex.: `https://seu-app.vercel.app`). Em **URIs de redirecionamento autorizados**, inclua a mesma origem seguida de `/cursos`, **exatamente** como o app monta (sem barra no fim, mesmo esquema e domínio): é o que o botão principal **Conectar com o Google** (mesma aba) usa. Para este projeto: `https://evolumental-control.vercel.app/cursos`, `https://evolumental-control-4eep.vercel.app/cursos` e `http://localhost:5173/cursos`. Sem a URI cadastrada o Google mostra **Erro 400: redirect_uri_mismatch** (visto em 07/11/2026); a tela Pastas do Drive mostra a URI exata da origem atual com um botão Copiar. A alteração no Google Cloud leva de alguns minutos a algumas horas para valer; enquanto isso, **Conectar em janela separada** não depende dessa URI (só das origens JavaScript).
5. Copie o **ID do cliente** (termina em `.apps.googleusercontent.com`). Ele é público por natureza; **não** use nem copie o *client secret*.
6. Use de uma das formas: variável `VITE_GOOGLE_CLIENT_ID` — já definida em `.env.production` (público, versionado) ou nas variáveis da Vercel — **ou** cole na própria tela, em **Pastas do Drive** (fica salvo só naquele navegador). Origens autorizadas hoje: `https://evolumental-control.vercel.app`, `https://evolumental-control-4eep.vercel.app` e `http://localhost:5173`; um domínio novo precisa ser adicionado no Google Cloud.

Enquanto o app estiver "Em teste", só os usuários de teste conseguem autorizar, e o Google mostra um aviso de app não verificado — esperado para uso pessoal.

Dois jeitos de conectar, ambos com o token só na memória da aba (`src/lib/googleAuth.ts`). Desde 07/11/2026 o botão principal **Conectar com o Google** leva a própria aba ao Google e volta para `/cursos` com o token no fragmento da URL, que é lido uma vez, conferido pelo `state` guardado em `sessionStorage` e apagado da URL; quando a autorização foi pedida por outra tela (o leitor de um PDF), a volta segue para ela (`returnTo`, só caminhos internos). **Conectar em janela separada** usa a janela do Google (GIS) e é a alternativa.

Por que a janela deixou de ser o padrão: com o app em modo de teste no Google Cloud, a janela mostra a tela **"O Google não verificou este app"** (basta tocar em **Continuar** e depois em **Permitir**), mas o navegador corta o vínculo entre a janela e o app nessa tela e o GIS avisa `popup_closed` antes de a pessoa autorizar — o app mostrava "Janela do Google fechada antes de autorizar" com a janela ainda aberta. Hoje o fluxo em janela ainda espera 20 s por uma resposta depois desse aviso (`POPUP_GRACE_MS`) e a mensagem explica a alternativa; o fluxo na mesma aba não depende de janela nem de cookies de terceiros. Para funcionar, a URI de redirecionamento (`<origem>/cursos`) precisa estar cadastrada no cliente OAuth (já está para os domínios acima).

### 2. Supabase (se usar a nuvem)

SQL Editor → cole e execute `supabase/migrations/20261103000000_courses_drive.sql`. Sem ela, a aba Cursos mostra "Falta ativar Cursos no banco"; o resto do app segue normal (inclusive a exportação).

## Importar e atualizar

1. **Pastas do Drive → Conectar com o Google** → cole o link da pasta → **Ler pasta e ver prévia**.
2. A prévia mostra cursos, módulos, aulas por tipo, itens sem visualizador, pastas vazias, falhas de leitura e o que muda em relação ao catálogo salvo. Ajuste:
   - **Cada subpasta é um curso** (padrão) ou **A pasta inteira é um curso** (subpastas viram módulos);
   - pastas do primeiro nível incluídas/excluídas.
3. **Importar**. Depois, na sala do curso, **Organizar** permite renomear, ocultar, subir/descer e vincular a matéria/tópico.

Regras da reimportação (`src/lib/courseImport.ts`):

- Itens são reconhecidos pelo **ID do Drive** na pasta em que estão: renomear no Drive só atualiza o nome; mover de pasta mantém o mesmo item (e o progresso).
- Nome personalizado, ocultação, vínculos e ordem/pasta definidas à mão são preservados.
- Sumiu de uma pasta lida **por completo** → "não encontrado" (removido ou sem acesso), sem apagar; volta a "disponível" se reaparecer.
- Pasta que falhou ou leitura truncada → nada abaixo dela é marcado como removido (fica "não verificado"). Falha na pasta raiz → o catálogo não é alterado.
- Pastas excluídas no mapeamento ficam guardadas como "excluídas" (com as personalizações) e voltam se forem incluídas de novo.
- Paginação completa, novas tentativas com espera para limites da API (429/403 de cota, 5xx), até 20.000 itens e 30 níveis por pasta.
- Atalhos viram referência ao alvo; pasta já incluída por outro caminho (ou ciclo) não é repetida. O mesmo arquivo em dois lugares vira duas referências ao mesmo ID, e o progresso é compartilhado (é por arquivo).
- Ordem natural (Aula 2 antes de Aula 10).

Remover uma pasta tira o catálogo dela do app (nada muda no Drive); o progresso fica e volta se a pasta for cadastrada de novo. "Zerar dados" zera o progresso dos cursos e mantém o catálogo.

## Pastas e capas do catálogo

Cursos com o mesmo nome-base e partes numeradas, por exemplo `(Parte 1)`, `(Parte 2)` ou `Vol. 3`, aparecem juntos em uma pasta. A pasta soma o progresso e abre a aula pendente do curso estudado mais recentemente. Cada parte mantém seu endereço e o progresso por arquivo. O agrupamento é calculado no catálogo, e as pastas originais do Drive ficam onde estão.

As capas das formações reconhecidas vêm das imagens de divulgação publicadas nas páginas da Data Science Academy. Cursos do YouTube usam a miniatura de uma aula. **Editar capa** aceita o endereço HTTPS de uma imagem e grava a preferência no perfil da conta. [Catálogo oficial de formações da DSA](https://www.datascienceacademy.com.br/formacoesdsa)

## Cursos do YouTube (Téo Me Why)

**Meus Cursos → Cursos do Téo (YouTube)** importa os 9 cursos gratuitos do Téo Me Why. As 135 aulas estão em `src/content/teoCourses.ts` e usam a mesma sala, progresso e retomada dos cursos do Drive.

- Como fica no banco (`src/lib/youtubeCourses.ts`, `src/services/youtubeCourses.ts`): uma fonte fixa `youtube-teomewhy-trilha` em `course_sources`; um nó `course` por curso (`drive_id` = `youtube-course-<chave>`) e um nó `item` por vídeo com `mime_type` `video/x-youtube` e `drive_id` = ID do vídeo (11 caracteres). Os IDs respeitam a regra de formato já existente (`^[A-Za-z0-9_-]{10,128}$`), então **não há migração**. A fonte aparece em Pastas do Drive com o selo YouTube e sem "Atualizar do Drive".
- Instalação idempotente: reconhece pela posição (`placement_key`); repetir não duplica e mantém o progresso (que é por vídeo). Se a trilha do Téo já foi instalada em Matérias, o curso recebe `subject_id` da matéria de mesmo nome e cada aula o `topic_id` do tópico de mesmo nome (o estudo é registrado neles).
- Player: `driveEmbedUrl` devolve `https://www.youtube-nocookie.com/embed/<id>?rel=0` para esse MIME e `isTrustedDriveUrl` aceita esse host; "Abrir no Drive" vira "Abrir no YouTube". Como no Drive, o app não sabe quanto do vídeo foi visto; a conclusão é manual.
- O botão some quando a fonte já existe. Remover a fonte em Pastas do Drive tira os cursos; o progresso fica e volta se instalar de novo.

## Visualização

O visualizador é escolhido pelo **MIME real** informado pelo Drive (ou pelo MIME fixo dos vídeos do YouTube):

| Tipo | Visualização |
|---|---|
| Vídeo do Drive | Player do navegador no celular com autorização de leitura. Visualizador do Drive no computador e como alternativa no celular. |
| PDF, áudio, imagem, Word, PowerPoint, Excel, texto, CSV | `drive.google.com/file/d/<id>/preview` |
| Documentos, Planilhas e Apresentações Google | `docs.google.com/.../<id>/preview` |
| HTML e XHTML | Leitor na aula com autorização de leitura do Drive |
| Outros (ZIP, JSON, Markdown, formulários…) | **Abrir no Drive** |

No celular, **Autorizar vídeo** concede a leitura para o player do navegador. O vídeo é transmitido por partes e o player ajusta a imagem inteira ao quadro. A autorização de leitura fica na aba e também é usada pelos leitores de PDF e HTML. [API do Google Drive](https://developers.google.com/workspace/drive/api/guides/manage-downloads?hl=pt-br)

Ao selecionar um HTML, o leitor abre o material da aula atual e usa a autorização de conteúdo já concedida na aba. **Autorizar leitura** volta ao arquivo selecionado depois de passar pelo Google. O documento é exibido em um iframe isolado, com estilos e imagens incorporadas, até 24 MiB. Scripts, formulários e recursos externos ficam bloqueados. [API do Google Drive](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/get)

Os endereços são montados pelo app a partir de IDs validados, só para `drive.google.com` e `docs.google.com` (nunca HTML/embed colado pelo usuário). O iframe usa `sandbox` (scripts, popups e apresentação) e `referrerpolicy="strict-origin-when-cross-origin"`.

**Limites honestos:** o iframe é de outro domínio, então o app não sabe se o conteúdo abriu, quanto foi assistido ou lido. A conclusão é **manual** (Concluir / Desmarcar conclusão); a retomada é da **última aula aberta**, não do segundo exato do vídeo nem da página do PDF. "O material não abriu?" lista as causas comuns (sem permissão, vídeo em processamento, cookies de terceiros bloqueados, arquivo removido) e "Abrir no Drive" fica sempre disponível.

A sala reaproveita o temporizador de foco (sessão ativa única e confirmação no Cronômetro), modo cinema e tela cheia da sala de vídeos. Com matéria/tópico vinculado (no item, módulo ou curso), o estudo é registrado nela.

## Sala do curso (player)

- **Aula como unidade:** uma pasta só com arquivos e no máximo um vídeo vira **uma aula**. O vídeo (ou, sem vídeo, o primeiro documento) é o conteúdo principal; os demais arquivos aparecem em **Materiais da aula** e nas abas acima do player. Pastas com vários vídeos viram uma aula por vídeo. O progresso conta aulas (conclusão do conteúdo principal).
- **Palco:** abas Videoaula/materiais, **material ao lado do vídeo** (tela dividida, no computador), recarregar e "Abrir no Drive".
- **Ações:** Anterior, Concluir/Desmarcar conclusão e **Concluir e avançar**; aviso ao concluir um módulo e o curso. No celular, barra fixa com Anterior / Concluir / Próxima.
- **Conteúdo do curso:** módulos com progresso e duração (dos vídeos, informada pelo Drive), check clicável em cada aula, busca, "Só pendentes", rolagem até a aula atual e Organizar (renomear, ocultar, reordenar, vincular).
- **Modo foco** (esconde o menu do app) e **tela cheia** (a sala inteira, com o player ocupando a altura), com cronômetro opcional (pode ser ocultado).
- **Atalhos:** N próxima, P anterior, C concluir, M modo foco, F tela cheia, S conteúdo, Esc sai do modo foco — com o foco na página (se o player do Google estiver selecionado, as teclas vão para ele).
- O avanço e a conclusão são manuais. Os controles de reprodução dependem do player em uso.

## Testes

- `src/lib/__tests__/courses.test.ts`: links/IDs/domínios, tipos, ordem natural, leitura com paginação, novas tentativas, falhas parciais, atalhos e ciclos, limite; plano e reimportação (sem duplicar, renomear, mover, ordem e pasta manuais, removidos e restaurados, leitura parcial, exclusão no mapeamento, mesmo arquivo em dois lugares); progresso e retomada; cliente HTTP só de metadados.
- `src/services/__tests__/courses.test.ts`: importação real no backend local, reimportação preservando progresso, falha fatal e parcial, prévia sem gravar, remoção da fonte, "zerar dados" e exclusão de matéria vinculada.
- `src/pages/courses/__tests__/Courses.test.tsx`: catálogo, busca, visualizador, concluir/desmarcar, anterior/próximo, persistência após recarregar, formato sem visualizador, item não encontrado e organização.
- `supabase/tests/rls.test.ts`: isolamento entre usuários (leitura, alteração, exclusão, FKs compostas), unicidade, validação de IDs, cascata e reset.
- `npm run test:e2e:cursos` (servidor Vite em modo local): fluxo completo no navegador com a **API do Google simulada** — conectar, validar link, prévia, importar com paginação, aula, concluir, recarregar, reimportar sem duplicar, cinema, tela cheia, formato sem visualizador, celular e regressão de Vídeos/Biblioteca/Cronômetro.

Os testes automatizados não acessam o Drive real. A incorporação foi validada à parte, com arquivos reais (PDF, MP4, DOCX e PPTX) num navegador sem login Google, porque as pastas testadas estavam compartilhadas por link; com pastas restritas, o visualizador depende do login Google no navegador.
