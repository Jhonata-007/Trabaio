# Guia de Pizzarias

Aplicação web para descobrir e gerenciar pizzarias, com listas, comentários,
avaliações e uma área administrativa. 

## Stack e arquitetura

| Camada | Tecnologia |
|---|---|
| Interface | React  | 
| Componentes visuais | Material UI |
| Servidor de desenvolvimento e build | Vite  | 
| API | Python , FastAPI e Uvicorn | 
| ORM | SQLAlchemy 2 |
| Banco de dados | PostgreSQL 17 | 
| Driver PostgreSQL | Psycopg 3 | 
| Ambiente local | Docker Compose | 


## Executar com Docker Compose (recomendado)

Instale o Docker Desktop, copie o arquivo de exemplo.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Defina o valor gerado em `SESSION_SECRET` no `.env` 
Ou seja, pegue o valor gerado e altere no env exemplo para iniciar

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


## Conta


O nome e usuário aceita de 3 a 32 letras sem acento ou números, sem espaços
ou símbolos. A comparação diferencia maiúsculas de minúsculas. As senhas têm
de 6 a 128 caracteres e são armazenadas com hash Argon2.

A conta administrativa definida por `ADMIN_USERNAME` e `ADMIN_PASSWORD` pode
gerenciar as pizzarias e acessar os logs. 
para questão de teste, o nome da conta é adm e a senha é adm123

## Executar localmente sem Docker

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
