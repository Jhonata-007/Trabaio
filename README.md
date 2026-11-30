# API de pizzarias

API CRUD feita com FastAPI e PostgreSQL. Cada pizzaria possui bairro, rua, nome,
telefone e horário de funcionamento obrigatórios. A coordenada (latitude e
longitude) é opcional.

## Executar com Docker Compose (recomendado)

Instale o Docker Desktop, copie o arquivo de exemplo e inicie os serviços:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Copie o valor gerado para `SESSION_SECRET` no `.env`. ou seja, pegue o valor gerado e substitua no env, tem um env de exemplo como deve ser
com a senha do adm tambem lá, entao clone o env e retire o .example e deve funcionar
`ADMIN_USERNAME` e `ADMIN_PASSWORD` 

```powershell
docker compose up --build
```

A interface ficará disponível em <http://localhost:5173>, a API em
<http://localhost:8000> e a documentação interativa em
<http://localhost:8000/docs>. A interface encaminha as chamadas à API pelo
Vite. O Compose aguarda o PostgreSQL ficar saudável antes de iniciar a API.
Os dados do banco ficam persistidos no volume `postgres_data`, inclusive quando
os containers são reiniciados.


Para parar os serviços, use `Ctrl+C` e depois `docker compose down`. Para apagar
também os dados persistidos do banco, use `docker compose down --volumes`.

As configurações do banco podem ser alteradas no `.env` (`POSTGRES_DB`,
`POSTGRES_USER` e `POSTGRES_PASSWORD`). Os valores padrão são adequados apenas
para desenvolvimento e teste local.

## Conta


O nome e usuário aceita de 3 a 32 letras sem acento ou números, sem espaços
ou símbolos. A comparação diferencia maiúsculas de minúsculas. As senhas têm
de 6 a 128 caracteres e são armazenadas com hash Argon2.

A conta adm é a unica que pode adicionar as pizzarias e deletar elas, então por favor não troque a senha ou o nome dela sem
avisar no grupo antes e enviar para git
## Executar localmente sem Docker (isso eu pedi ajuda da ia para fazer)

Para executar apenas a interface localmente, primeiro inicie a API seguindo os
passos abaixo. Em outro terminal:

```powershell
cd frontend
npm install
npm run dev
```

Abra <http://localhost:5173>. Durante o desenvolvimento, o Vite encaminha
`/api` para `http://127.0.0.1:8000`. Se a API estiver em outro endereço,
configure `VITE_API_PROXY_TARGET` antes de iniciar o Vite.

1. Crie o banco de dados PostgreSQL:

   ```sql
   CREATE DATABASE pizzarias;
   ```

2. Crie e ative um ambiente virtual, instale as dependências e configure a
   conexão:

   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   if (!(Test-Path .env)) { Copy-Item .env.example .env }
   ```

3. Edite `DATABASE_URL` no arquivo `.env` com o usuário, a senha e o endereço
   do seu PostgreSQL e preencha `SESSION_SECRET` com uma chave aleatória
   (gere-a com `python -c "import secrets; print(secrets.token_urlsafe(48))"`).
   Ao iniciar a API, as tabelas necessárias serão criadas e o esquema antigo
   de pizzarias será atualizado sem remover os registros existentes.

4. Inicie o servidor:

   ```powershell
   uvicorn main:app --reload
   ```

A documentação interativa fica em <http://127.0.0.1:8000/docs>.

## Endpoints

| Método | Endpoint | Ação |
| --- | --- | --- |
| `POST` | `/auth/register` | Criar conta comum |
| `POST` | `/auth/login` | Entrar |
| `GET` | `/auth/me` | Consultar conta atual |
| `POST` | `/auth/me/foto` | Enviar ou atualizar foto de perfil |
| `GET` | `/auth/me/foto` | Visualizar foto de perfil |
| `GET` | `/auth/usuarios/{id}/foto` | Visualizar foto do autor de um comentário (com login) |
| `DELETE` | `/auth/me/foto` | Remover foto de perfil |
| `POST` | `/auth/logout` | Sair |
| `GET` | `/admin/logs` | Consultar alterações registradas (administrador) |
| `GET` | `/listas` | Listar listas próprias |
| `POST` | `/listas` | Criar lista própria (privada por padrão) |
| `PATCH` | `/listas/{id}` | Editar lista própria e sua visibilidade |
| `DELETE` | `/listas/{id}` | Excluir lista própria |
| `GET` | `/listas/publicas` | Listar listas compartilhadas no hall de novidades |
| `GET` | `/listas/publicas/{id}` | Consultar uma lista pública |
| `PUT` | `/listas/{id}/nota` | Avaliar uma lista pública de 1 a 5 estrelas |
| `POST` | `/pizzarias` | Criar pizzaria |
| `GET` | `/pizzarias` | Listar pizzarias |
| `GET` | `/pizzarias/{id}` | Consultar pizzaria |
| `PUT` | `/pizzarias/{id}` | Substituir todos os dados |
| `PATCH` | `/pizzarias/{id}` | Atualizar somente os dados enviados |
| `DELETE` | `/pizzarias/{id}` | Excluir pizzaria |
| `POST` | `/pizzarias/{id}/imagens` | Adicionar imagens (administrador) |
| `GET` | `/pizzarias/{id}/imagens/{imagem_id}` | Visualizar foto de perfil ou da galeria |
| `DELETE` | `/pizzarias/{id}/imagens/{imagem_id}` | Remover imagem (administrador) |
| `GET` | `/pizzarias/{id}/comentarios` | Listar comentários públicos e os próprios |
| `POST` | `/pizzarias/{id}/comentarios` | Criar comentário com nota opcional de 1 a 5 |
| `PATCH` | `/pizzarias/{id}/comentarios/{comentario_id}` | Editar comentário e nota próprios |
| `DELETE` | `/pizzarias/{id}/comentarios/{comentario_id}` | Excluir comentário próprio |
| `POST` | `/pizzarias/{id}/comentarios/{comentario_id}/moderacao/remover` | Moderar comentário público (administrador) |

As rotas de pizzarias exigem login; criação, edição e exclusão exigem a conta
administradora.

A tabela `logs` é criada automaticamente junto com o esquema. Ela registra
inclusões, edições e exclusões feitas pelo ORM, e o histórico só pode ser
consultado por administradores. Dados da tabela de contas, senhas, hashes,
arquivos binários e referências a contas não são incluídos nos registros.

Exemplo de corpo para criar:

```json
{
  "bairro": "Centro",
  "rua": "Rua das Flores, 123",
  "nome": "Pizza da Praça",
  "telefone": "(11) 5555-0101",
  "horarios": [
    { "dia": "Seg", "abre": "18:00", "fecha": "23:00" },
    { "dia": "Sáb", "abre": "17:00", "fecha": "00:00" }
  ],
  "promocoes": [
    { "dia": "Ter", "descricao": "Pizza grande com 20% de desconto" }
  ],
  "descricao": "Pizzaria artesanal com forno a lenha.",
  "preco_medio": 55.5,
  "coordenada": { "latitude": -23.5505, "longitude": -46.6333 }
}
```

Envie a foto de perfil no campo multipart `foto_perfil` e as imagens adicionais
no campo `arquivos` para `/pizzarias/{id}/imagens`.
`descricao`, `preco_medio` e `coordenada` são opcionais. Para uma nota privada,
envie `"publico": false` ao criar um comentário. Cada conta pode ter somente um
comentário público por pizzaria, mas pode criar vários comentários privados.
Inclua `"nota": 1` a `"nota": 5` para avaliar a pizzaria; esse campo é opcional
e só pode ser usado em comentários públicos. A média e a quantidade de notas
públicas não moderadas são retornadas como `media_nota` e `total_notas` nos dados
da pizzaria.
Administradores também podem definir promoções por dia no campo opcional
`promocoes`, com uma entrada `{ "dia": "Ter", "descricao": "..." }` para cada
dia; elas aparecem nos cartões e nos detalhes da pizzaria.
O administrador também pode informar `desconto_percentual` (de 0,01% a 100%)
junto com `preco_medio`. A API calcula `preco_promocional` arredondado para
centavos; a interface destaca o novo preço com uma estrela vermelha e mostra o
preço original tachado.

Para enviar a foto do perfil da conta, use multipart no endpoint
`/auth/me/foto`, com o arquivo no campo `arquivo`. São aceitos JPEG, PNG ou WebP
de até 5 MB.

Listas privadas não aparecem no hall de novidades. Cada pessoa pode avaliar uma
lista pública com uma nota de 1 a 5; a nota pode ser atualizada e a própria lista
não pode ser avaliada pelo seu autor. As respostas incluem `media_nota`,
`total_notas` e `minha_nota`.
