import os
import re
import secrets
from collections.abc import Generator
from contextlib import asynccontextmanager
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Annotated, Any

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, HTTPException, Request, Response, UploadFile, status
from pydantic import BaseModel, ConfigDict, Field, model_validator
from pwdlib import PasswordHash
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    LargeBinary,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    create_engine,
    event,
    func,
    inspect,
    select,
    text,
)
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, relationship, sessionmaker
from starlette.middleware.sessions import SessionMiddleware

load_dotenv()

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql+psycopg://postgres:postgres@localhost:5432/pizzarias",
)
SESSION_SECRET = os.getenv("SESSION_SECRET") or secrets.token_urlsafe(48)
ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "adm")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "adm123")
engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine, autoflush=False)
password_hash = PasswordHash.recommended()
DUMMY_PASSWORD_HASH = password_hash.hash("invalid-login-timing-check")


class Base(DeclarativeBase):
    pass


class Pizzaria(Base):
    __tablename__ = "pizzarias"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    bairro: Mapped[str] = mapped_column(String(120), nullable=False)
    rua: Mapped[str] = mapped_column(String(200), nullable=False)
    nome: Mapped[str] = mapped_column(String(150), nullable=False)
    telefone: Mapped[str] = mapped_column(String(30), nullable=False)
    horario_funcionamento: Mapped[str] = mapped_column(String(200), nullable=False)
    latitude: Mapped[float | None]
    longitude: Mapped[float | None]
    horarios_json: Mapped[list[dict[str, str]] | None] = mapped_column(
        "horarios", JSON, nullable=True
    )
    promocoes_json: Mapped[list[dict[str, str]] | None] = mapped_column(
        "promocoes", JSON, nullable=True
    )
    preco_medio: Mapped[Decimal | None] = mapped_column(
        Numeric(10, 2), nullable=True
    )
    desconto_percentual: Mapped[Decimal | None] = mapped_column(
        Numeric(5, 2), nullable=True
    )
    descricao: Mapped[str | None] = mapped_column(Text, nullable=True)
    arquivos_imagem: Mapped[list["ImagemPizzaria"]] = relationship(
        back_populates="pizzaria", cascade="all, delete-orphan"
    )
    comentarios: Mapped[list["ComentarioPizzaria"]] = relationship(
        back_populates="pizzaria", cascade="all, delete-orphan"
    )

    @property
    def coordenada(self) -> dict[str, float] | None:
        if self.latitude is None or self.longitude is None:
            return None
        return {"latitude": self.latitude, "longitude": self.longitude}

    @property
    def horarios(self) -> list[dict[str, str]]:
        return self.horarios_json or []

    @property
    def promocoes(self) -> list[dict[str, str]]:
        return self.promocoes_json or []

    @property
    def preco_promocional(self) -> Decimal | None:
        if self.preco_medio is None or self.desconto_percentual is None:
            return None
        valor = self.preco_medio * (
            Decimal("1") - self.desconto_percentual / Decimal("100")
        )
        return valor.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    @property
    def media_nota(self) -> float | None:
        notas = [
            comentario.nota
            for comentario in self.comentarios
            if comentario.publico
            and comentario.removido_em is None
            and comentario.nota is not None
        ]
        return sum(notas) / len(notas) if notas else None

    @property
    def total_notas(self) -> int:
        return sum(
            comentario.publico
            and comentario.removido_em is None
            and comentario.nota is not None
            for comentario in self.comentarios
        )

    @property
    def imagens(self) -> list[dict[str, str | int]]:
        return [
            {"id": imagem.id, "url": f"/pizzarias/{self.id}/imagens/{imagem.id}"}
            for imagem in self.arquivos_imagem
            if not imagem.foto_perfil
        ]

    @property
    def foto_perfil(self) -> dict[str, str | int] | None:
        imagem = next(
            (imagem for imagem in self.arquivos_imagem if imagem.foto_perfil),
            None,
        )
        if imagem is None:
            return None
        return {
            "id": imagem.id,
            "url": f"/pizzarias/{self.id}/imagens/{imagem.id}",
        }


class Conta(Base):
    __tablename__ = "contas"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    nome: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    senha_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    papel: Mapped[str] = mapped_column(String(20), nullable=False, default="usuario")
    foto_perfil_conteudo: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    foto_perfil_tipo: Mapped[str | None] = mapped_column(String(30), nullable=True)


class ListaUsuario(Base):
    __tablename__ = "listas_usuario"
    __table_args__ = (UniqueConstraint("conta_id", "nome"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    conta_id: Mapped[int] = mapped_column(
        ForeignKey("contas.id", ondelete="CASCADE"), nullable=False, index=True
    )
    nome: Mapped[str] = mapped_column(String(60), nullable=False)
    descricao: Mapped[str | None] = mapped_column(String(500), nullable=True)
    favoritos: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    publica: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    conta: Mapped["Conta"] = relationship()
    itens: Mapped[list["ItemLista"]] = relationship(
        back_populates="lista", cascade="all, delete-orphan"
    )
    avaliacoes: Mapped[list["AvaliacaoLista"]] = relationship(
        back_populates="lista", cascade="all, delete-orphan"
    )


class ItemLista(Base):
    __tablename__ = "itens_lista"

    lista_id: Mapped[int] = mapped_column(
        ForeignKey("listas_usuario.id", ondelete="CASCADE"), primary_key=True
    )
    pizzaria_id: Mapped[int] = mapped_column(
        ForeignKey("pizzarias.id", ondelete="CASCADE"), primary_key=True
    )
    lista: Mapped[ListaUsuario] = relationship(back_populates="itens")
    pizzaria: Mapped[Pizzaria] = relationship()


class AvaliacaoLista(Base):
    __tablename__ = "avaliacoes_lista"
    __table_args__ = (
        UniqueConstraint("lista_id", "conta_id"),
        CheckConstraint("nota >= 1 AND nota <= 5"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    lista_id: Mapped[int] = mapped_column(
        ForeignKey("listas_usuario.id", ondelete="CASCADE"), nullable=False, index=True
    )
    conta_id: Mapped[int] = mapped_column(
        ForeignKey("contas.id", ondelete="CASCADE"), nullable=False, index=True
    )
    nota: Mapped[int] = mapped_column(Integer, nullable=False)
    lista: Mapped[ListaUsuario] = relationship(back_populates="avaliacoes")


class ImagemPizzaria(Base):
    __tablename__ = "imagens_pizzaria"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    pizzaria_id: Mapped[int] = mapped_column(
        ForeignKey("pizzarias.id", ondelete="CASCADE"), nullable=False, index=True
    )
    nome_arquivo: Mapped[str] = mapped_column(String(255), nullable=False)
    tipo_conteudo: Mapped[str] = mapped_column(String(30), nullable=False)
    conteudo: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    foto_perfil: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    pizzaria: Mapped[Pizzaria] = relationship(back_populates="arquivos_imagem")


class ComentarioPizzaria(Base):
    __tablename__ = "comentarios_pizzaria"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    pizzaria_id: Mapped[int] = mapped_column(
        ForeignKey("pizzarias.id", ondelete="CASCADE"), nullable=False, index=True
    )
    conta_id: Mapped[int] = mapped_column(
        ForeignKey("contas.id", ondelete="CASCADE"), nullable=False, index=True
    )
    conteudo: Mapped[str] = mapped_column(Text, nullable=False)
    nota: Mapped[int | None] = mapped_column(Integer, nullable=True)
    publico: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    removido_em: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    motivo_remocao: Mapped[str | None] = mapped_column(Text, nullable=True)
    removido_por_admin_id: Mapped[int | None] = mapped_column(
        ForeignKey("contas.id"), nullable=True
    )
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    conta: Mapped[Conta] = relationship(foreign_keys=[conta_id])
    pizzaria: Mapped[Pizzaria] = relationship(back_populates="comentarios")


class RegistroAlteracao(Base):
    __tablename__ = "logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    entidade: Mapped[str] = mapped_column(String(100), nullable=False)
    acao: Mapped[str] = mapped_column(String(20), nullable=False)
    registro_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    alteracoes: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class Credenciais(BaseModel):
    nome: str = Field(min_length=3, max_length=32, pattern=r"^[A-Za-z0-9]+$")
    senha: str = Field(min_length=6, max_length=128)


class ContaResposta(BaseModel):
    nome: str
    papel: str
    foto_perfil_url: str | None = None


class RegistroAlteracaoResposta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    entidade: str
    acao: str
    registro_id: str | None
    alteracoes: dict[str, Any]
    criado_em: datetime


class Coordenada(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


DIAS_SEMANA = {"Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"}


class HorarioDia(BaseModel):
    dia: str
    abre: str = Field(pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
    fecha: str = Field(pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")

    @model_validator(mode="after")
    def validar_dia_e_horario(self):
        if self.dia not in DIAS_SEMANA:
            raise ValueError("Dia da semana inválido")
        if self.abre == self.fecha:
            raise ValueError("A abertura e o fechamento não podem ser iguais")
        return self


class PromocaoDia(BaseModel):
    dia: str
    descricao: str = Field(min_length=1, max_length=300)

    @model_validator(mode="after")
    def validar_promocao(self):
        if self.dia not in DIAS_SEMANA:
            raise ValueError("Dia da semana inválido")
        self.descricao = self.descricao.strip()
        if not self.descricao:
            raise ValueError("Descreva a promoção")
        return self


class ImagemResposta(BaseModel):
    id: int
    url: str


class ModeracaoComentario(BaseModel):
    motivo: str = Field(min_length=3, max_length=500)


class PizzariaCampos(BaseModel):
    bairro: str = Field(min_length=1, max_length=120)
    rua: str = Field(min_length=1, max_length=200)
    nome: str = Field(min_length=1, max_length=150)
    telefone: str = Field(min_length=1, max_length=30)
    horarios: list[HorarioDia] = Field(min_length=1, max_length=7)
    promocoes: list[PromocaoDia] = Field(default_factory=list, max_length=7)
    descricao: str | None = Field(default=None, max_length=2000)
    preco_medio: Decimal | None = Field(
        default=None,
        gt=Decimal("0"),
        le=Decimal("100000"),
        max_digits=10,
        decimal_places=2,
    )
    desconto_percentual: Decimal | None = Field(
        default=None,
        gt=Decimal("0"),
        le=Decimal("100"),
        max_digits=5,
        decimal_places=2,
    )
    coordenada: Coordenada | None = None

    @model_validator(mode="after")
    def validar_dias_sem_repetir(self):
        if self.desconto_percentual is not None and self.preco_medio is None:
            raise ValueError("Informe o preço médio para aplicar o desconto")
        dias = [horario.dia for horario in self.horarios]
        if len(set(dias)) != len(dias):
            raise ValueError("Cada dia da semana pode aparecer apenas uma vez")
        dias_promocao = [promocao.dia for promocao in self.promocoes]
        if len(set(dias_promocao)) != len(dias_promocao):
            raise ValueError("Cada dia pode ter apenas uma promoção")
        return self


class PizzariaCriacao(PizzariaCampos):
    pass


class PizzariaAtualizacao(BaseModel):
    bairro: str = Field(default=None, min_length=1, max_length=120)
    rua: str = Field(default=None, min_length=1, max_length=200)
    nome: str = Field(default=None, min_length=1, max_length=150)
    telefone: str = Field(default=None, min_length=1, max_length=30)
    horarios: list[HorarioDia] = Field(default=None, min_length=1, max_length=7)
    promocoes: list[PromocaoDia] | None = Field(default=None, max_length=7)
    descricao: str | None = Field(default=None, max_length=2000)
    preco_medio: Decimal | None = Field(
        default=None,
        gt=Decimal("0"),
        le=Decimal("100000"),
        max_digits=10,
        decimal_places=2,
    )
    desconto_percentual: Decimal | None = Field(
        default=None,
        gt=Decimal("0"),
        le=Decimal("100"),
        max_digits=5,
        decimal_places=2,
    )
    coordenada: Coordenada | None = None

    @model_validator(mode="after")
    def validar_dias_sem_repetir(self):
        if self.horarios is not None:
            dias = [horario.dia for horario in self.horarios]
            if len(set(dias)) != len(dias):
                raise ValueError("Cada dia da semana pode aparecer apenas uma vez")
        if self.promocoes is not None:
            dias_promocao = [promocao.dia for promocao in self.promocoes]
            if len(set(dias_promocao)) != len(dias_promocao):
                raise ValueError("Cada dia pode ter apenas uma promoção")
        return self


class PizzariaResposta(PizzariaCampos):
    model_config = ConfigDict(from_attributes=True)

    horarios: list[HorarioDia] = Field(default_factory=list)
    id: int
    horario_funcionamento: str
    preco_promocional: Decimal | None = None
    imagens: list[ImagemResposta]
    foto_perfil: ImagemResposta | None
    media_nota: float | None
    total_notas: int


class ComentarioCriacao(BaseModel):
    conteudo: str = Field(min_length=1, max_length=2000)
    publico: bool = True
    nota: int | None = Field(default=None, ge=1, le=5)

    @model_validator(mode="after")
    def validar_nota_publica(self):
        if not self.publico and self.nota is not None:
            raise ValueError("Comentários privados não podem ter nota")
        return self


class ComentarioAtualizacao(BaseModel):
    conteudo: str = Field(min_length=1, max_length=2000)
    publico: bool
    nota: int | None = Field(default=None, ge=1, le=5)

    @model_validator(mode="after")
    def validar_nota_publica(self):
        if not self.publico and self.nota is not None:
            raise ValueError("Comentários privados não podem ter nota")
        return self


class ComentarioResposta(BaseModel):
    id: int
    autor: str
    autor_foto_url: str | None = None
    conteudo: str
    nota: int | None
    publico: bool
    meu: bool
    criado_em: datetime
    removido: bool
    motivo_remocao: str | None = None


class ListaCriacao(BaseModel):
    nome: str = Field(min_length=1, max_length=60)
    descricao: str | None = Field(default=None, max_length=500)
    publica: bool = False

    @model_validator(mode="after")
    def validar_nome(self):
        self.nome = self.nome.strip()
        if not self.nome:
            raise ValueError("O nome da lista não pode ficar vazio")
        if self.nome.casefold() == "favoritos":
            raise ValueError("O nome Favoritos é reservado")
        if self.descricao is not None:
            self.descricao = self.descricao.strip() or None
        return self


class ListaAtualizacao(BaseModel):
    nome: str | None = Field(default=None, min_length=1, max_length=60)
    descricao: str | None = Field(default=None, max_length=500)
    publica: bool = False

    @model_validator(mode="after")
    def validar_campos(self):
        if self.nome is not None:
            self.nome = self.nome.strip()
            if not self.nome:
                raise ValueError("O nome da lista não pode ficar vazio")
            if self.nome.casefold() == "favoritos":
                raise ValueError("O nome Favoritos é reservado")
        if self.descricao is not None:
            self.descricao = self.descricao.strip() or None
        if not self.model_fields_set:
            raise ValueError("Informe ao menos um campo para atualizar")
        return self


class ListaResposta(BaseModel):
    id: int
    nome: str
    descricao: str | None
    favoritos: bool
    publica: bool
    autor: str
    media_nota: float | None
    total_notas: int
    minha_nota: int | None = None
    pizzarias: list[PizzariaResposta]


class AvaliacaoListaEntrada(BaseModel):
    nota: int = Field(ge=1, le=5)


def obter_sessao() -> Generator[Session, None, None]:
    with SessionLocal() as session:
        yield session


SessaoBanco = Annotated[Session, Depends(obter_sessao)]


def obter_conta_atual(request: Request, session: SessaoBanco) -> Conta:
    conta_id = request.session.get("conta_id")
    if not isinstance(conta_id, int):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Faça login para continuar",
        )
    conta = session.get(Conta, conta_id)
    if conta is None:
        request.session.clear()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Faça login para continuar",
        )
    return conta


ContaAtual = Annotated[Conta, Depends(obter_conta_atual)]


def obter_conta_opcional(
    request: Request, session: SessaoBanco
) -> Conta | None:
    conta_id = request.session.get("conta_id")
    if not isinstance(conta_id, int):
        return None
    conta = session.get(Conta, conta_id)
    if conta is None:
        request.session.clear()
    return conta


ContaOpcional = Annotated[Conta | None, Depends(obter_conta_opcional)]


def exigir_administrador(conta: ContaAtual) -> Conta:
    if conta.papel != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Somente administradores podem alterar pizzarias",
        )
    return conta


Administrador = Annotated[Conta, Depends(exigir_administrador)]


_CAMPOS_EXCLUIDOS_DO_LOG = (
    "conta",
    "admin_id",
    "senha",
    "password",
    "hash",
    "token",
)


def _valor_de_log(valor: Any) -> Any:
    if isinstance(valor, (datetime, Decimal)):
        return valor.isoformat() if isinstance(valor, datetime) else str(valor)
    if isinstance(valor, bytes):
        return None
    if isinstance(valor, dict):
        return {str(chave): _valor_de_log(item) for chave, item in valor.items()}
    if isinstance(valor, (list, tuple)):
        return [_valor_de_log(item) for item in valor]
    return valor


def _campos_de_log(objeto: Base, acao: str) -> dict[str, Any]:
    inspecao = inspect(objeto)
    campos: dict[str, Any] = {}
    for atributo in inspecao.mapper.column_attrs:
        nome = atributo.key
        if any(termo in nome.lower() for termo in _CAMPOS_EXCLUIDOS_DO_LOG):
            continue
        if isinstance(getattr(objeto, nome, None), bytes):
            continue
        historico = inspecao.attrs[nome].history
        if acao == "alterado":
            if not historico.has_changes():
                continue
            antes = historico.deleted[0] if historico.deleted else None
            depois = historico.added[0] if historico.added else getattr(objeto, nome)
            campos[nome] = {
                "antes": _valor_de_log(antes),
                "depois": _valor_de_log(depois),
            }
        else:
            valor = _valor_de_log(getattr(objeto, nome, None))
            if valor is not None:
                campos[nome] = valor
    return campos


@event.listens_for(Session, "before_flush")
def preparar_logs_de_alteracao(
    session: Session, _: Any, __: Any
) -> None:
    if session.info.get("suppress_audit"):
        return
    pendentes = session.info.setdefault("pending_audit_logs", [])
    for objeto in session.new:
        if isinstance(objeto, (Conta, RegistroAlteracao)):
            continue
        pendentes.append((objeto, "adicionado", _campos_de_log(objeto, "adicionado")))
    for objeto in session.dirty:
        if isinstance(objeto, (Conta, RegistroAlteracao)) or not session.is_modified(
            objeto, include_collections=False
        ):
            continue
        campos = _campos_de_log(objeto, "alterado")
        if campos:
            pendentes.append((objeto, "alterado", campos))
    for objeto in session.deleted:
        if isinstance(objeto, (Conta, RegistroAlteracao)):
            continue
        pendentes.append((objeto, "excluido", _campos_de_log(objeto, "excluido")))


@event.listens_for(Session, "after_flush_postexec")
def gravar_logs_de_alteracao(session: Session, _: Any) -> None:
    pendentes = session.info.pop("pending_audit_logs", [])
    for objeto, acao, campos in pendentes:
        identidade = inspect(objeto).identity
        session.add(
            RegistroAlteracao(
                entidade=type(objeto).__tablename__,
                acao=acao,
                registro_id=":".join(map(str, identidade)) if identidade else None,
                alteracoes=campos,
            )
        )


def garantir_lista_favoritos(session: Session, conta_id: int) -> ListaUsuario:
    lista = session.scalar(
        select(ListaUsuario).where(
            ListaUsuario.conta_id == conta_id,
            ListaUsuario.favoritos.is_(True),
        )
    )
    if lista is None:
        lista = ListaUsuario(
            conta_id=conta_id,
            nome="Favoritos",
            descricao="Pizzarias que você quer guardar.",
            favoritos=True,
        )
        session.add(lista)
        session.flush()
    return lista


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    colunas = {coluna["name"] for coluna in inspect(engine).get_columns("pizzarias")}
    with engine.begin() as connection:
        if "horarios" not in colunas:
            connection.execute(text("ALTER TABLE pizzarias ADD COLUMN horarios JSON"))
        if "descricao" not in colunas:
            connection.execute(text("ALTER TABLE pizzarias ADD COLUMN descricao TEXT"))
        if "preco_medio" not in colunas:
            connection.execute(
                text("ALTER TABLE pizzarias ADD COLUMN preco_medio NUMERIC(10, 2)")
            )
        if "desconto_percentual" not in colunas:
            connection.execute(
                text("ALTER TABLE pizzarias ADD COLUMN desconto_percentual NUMERIC(5, 2)")
            )
        if "promocoes" not in colunas:
            connection.execute(text("ALTER TABLE pizzarias ADD COLUMN promocoes JSON"))
        if inspect(engine).has_table("listas_usuario"):
            colunas_listas = {
                coluna["name"] for coluna in inspect(engine).get_columns("listas_usuario")
            }
            if "publica" not in colunas_listas:
                connection.execute(
                    text(
                        "ALTER TABLE listas_usuario ADD COLUMN publica "
                        "BOOLEAN NOT NULL DEFAULT FALSE"
                    )
                )
        if inspect(engine).has_table("contas"):
            colunas_contas = {
                coluna["name"] for coluna in inspect(engine).get_columns("contas")
            }
            if "foto_perfil_conteudo" not in colunas_contas:
                connection.execute(
                    text(
                        "ALTER TABLE contas ADD COLUMN foto_perfil_conteudo "
                        f"{LargeBinary().compile(dialect=engine.dialect)}"
                    )
                )
            if "foto_perfil_tipo" not in colunas_contas:
                connection.execute(
                    text("ALTER TABLE contas ADD COLUMN foto_perfil_tipo VARCHAR(30)")
                )
        if inspect(engine).has_table("imagens_pizzaria"):
            colunas_imagens = {
                coluna["name"]
                for coluna in inspect(engine).get_columns("imagens_pizzaria")
            }
            if "foto_perfil" not in colunas_imagens:
                connection.execute(
                    text(
                        "ALTER TABLE imagens_pizzaria "
                        "ADD COLUMN foto_perfil BOOLEAN NOT NULL DEFAULT FALSE"
                    )
                )
        if inspect(engine).has_table("comentarios_pizzaria"):
            colunas_comentarios = {
                coluna["name"]
                for coluna in inspect(engine).get_columns("comentarios_pizzaria")
            }
            if "nota" not in colunas_comentarios:
                connection.execute(
                    text("ALTER TABLE comentarios_pizzaria ADD COLUMN nota INTEGER")
                )
            connection.execute(
                text(
                    "UPDATE comentarios_pizzaria SET nota = NULL "
                    "WHERE publico = FALSE AND nota IS NOT NULL"
                )
            )
            if "removido_em" not in colunas_comentarios:
                connection.execute(
                    text("ALTER TABLE comentarios_pizzaria ADD COLUMN removido_em TIMESTAMP")
                )
            if "motivo_remocao" not in colunas_comentarios:
                connection.execute(
                    text("ALTER TABLE comentarios_pizzaria ADD COLUMN motivo_remocao TEXT")
                )
            if "removido_por_admin_id" not in colunas_comentarios:
                connection.execute(
                    text(
                        "ALTER TABLE comentarios_pizzaria "
                        "ADD COLUMN removido_por_admin_id INTEGER"
                    )
                )
    if re.fullmatch(r"[A-Za-z0-9]{3,32}", ADMIN_USERNAME) is None:
        raise RuntimeError("ADMIN_USERNAME deve conter somente letras e números")
    if len(ADMIN_PASSWORD) < 6 or len(ADMIN_PASSWORD) > 128:
        raise RuntimeError("ADMIN_PASSWORD deve ter entre 6 e 128 caracteres")
    with SessionLocal() as session:
        conta_admin = session.scalar(
            select(Conta).where(Conta.nome == ADMIN_USERNAME)
        )
        if conta_admin is None:
            session.add(
                Conta(
                    nome=ADMIN_USERNAME,
                    senha_hash=password_hash.hash(ADMIN_PASSWORD),
                    papel="admin",
                )
            )
            session.commit()
        elif conta_admin.papel != "admin":
            raise RuntimeError(
                "ADMIN_USERNAME já pertence a uma conta sem privilégios de administrador"
            )
        for conta_id in session.scalars(select(Conta.id)):
            garantir_lista_favoritos(session, conta_id)
        session.commit()
    yield


app = FastAPI(title="API de Pizzarias", lifespan=lifespan)
app.add_middleware(
    SessionMiddleware,
    secret_key=SESSION_SECRET,
    session_cookie="pizzarias_session",
    max_age=60 * 60 * 12,
    same_site="lax",
    https_only=os.getenv("COOKIE_SECURE", "false").lower() == "true",
)


@app.get("/admin/logs", response_model=list[RegistroAlteracaoResposta])
def listar_logs(session: SessaoBanco, _: Administrador):
    return session.scalars(
        select(RegistroAlteracao)
        .order_by(RegistroAlteracao.criado_em.desc(), RegistroAlteracao.id.desc())
    ).all()


@app.post(
    "/auth/register",
    response_model=ContaResposta,
    status_code=status.HTTP_201_CREATED,
)
def registrar_conta(dados: Credenciais, session: SessaoBanco):
    if session.scalar(select(Conta).where(Conta.nome == dados.nome)) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Esse nome de usuário já está em uso",
        )
    conta = Conta(
        nome=dados.nome,
        senha_hash=password_hash.hash(dados.senha),
        papel="usuario",
    )
    session.add(conta)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Esse nome de usuário já está em uso",
        ) from None
    garantir_lista_favoritos(session, conta.id)
    session.commit()
    return resposta_conta(conta)


@app.post("/auth/login", response_model=ContaResposta)
def entrar(dados: Credenciais, request: Request, session: SessaoBanco):
    conta = session.scalar(select(Conta).where(Conta.nome == dados.nome))
    hash_para_verificar = conta.senha_hash if conta else DUMMY_PASSWORD_HASH
    senha_valida = password_hash.verify(dados.senha, hash_para_verificar)
    if conta is None or not senha_valida:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Nome de usuário ou senha incorretos",
        )
    request.session.clear()
    request.session["conta_id"] = conta.id
    return resposta_conta(conta)


@app.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
def sair(request: Request):
    request.session.clear()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.get("/auth/me", response_model=ContaResposta)
def conta_atual(conta: ContaAtual):
    return resposta_conta(conta)


def resposta_conta(conta: Conta) -> ContaResposta:
    return ContaResposta(
        nome=conta.nome,
        papel=conta.papel,
        foto_perfil_url="/auth/me/foto" if conta.foto_perfil_conteudo else None,
    )


@app.post("/auth/me/foto", response_model=ContaResposta)
async def atualizar_foto_perfil(
    conta: ContaAtual,
    session: SessaoBanco,
    arquivo: Annotated[UploadFile, File()],
):
    assinaturas = {
        "image/jpeg": lambda data: data.startswith(b"\xff\xd8\xff"),
        "image/png": lambda data: data.startswith(b"\x89PNG\r\n\x1a\n"),
        "image/webp": lambda data: data.startswith(b"RIFF") and data[8:12] == b"WEBP",
    }
    tipo = arquivo.content_type or ""
    try:
        if tipo not in assinaturas:
            raise HTTPException(status_code=415, detail="Use imagens JPEG, PNG ou WebP")
        conteudo = await arquivo.read(5 * 1024 * 1024 + 1)
        if len(conteudo) > 5 * 1024 * 1024:
            raise HTTPException(status_code=413, detail="A imagem deve ter no máximo 5 MB")
        if not assinaturas[tipo](conteudo):
            raise HTTPException(
                status_code=415,
                detail="O conteúdo do arquivo não corresponde ao formato da imagem",
            )
    finally:
        await arquivo.close()
    conta.foto_perfil_conteudo = conteudo
    conta.foto_perfil_tipo = tipo
    session.commit()
    session.refresh(conta)
    return resposta_conta(conta)


@app.get("/auth/me/foto")
def obter_foto_perfil(conta: ContaAtual):
    if not conta.foto_perfil_conteudo or not conta.foto_perfil_tipo:
        raise HTTPException(status_code=404, detail="Foto de perfil não encontrada")
    return Response(
        content=conta.foto_perfil_conteudo,
        media_type=conta.foto_perfil_tipo,
        headers={"Cache-Control": "private, no-store"},
    )


@app.get("/auth/usuarios/{conta_id}/foto")
def obter_foto_publica_usuario(
    conta_id: int, _: ContaAtual, session: SessaoBanco
):
    conta = session.get(Conta, conta_id)
    if conta is None or not conta.foto_perfil_conteudo or not conta.foto_perfil_tipo:
        raise HTTPException(status_code=404, detail="Foto de perfil não encontrada")
    return Response(
        content=conta.foto_perfil_conteudo,
        media_type=conta.foto_perfil_tipo,
        headers={"Cache-Control": "private, no-store"},
    )


@app.delete("/auth/me/foto", response_model=ContaResposta)
def remover_foto_perfil(conta: ContaAtual, session: SessaoBanco):
    conta.foto_perfil_conteudo = None
    conta.foto_perfil_tipo = None
    session.commit()
    return resposta_conta(conta)


def buscar_lista_propria(lista_id: int, conta: Conta, session: Session) -> ListaUsuario:
    lista = session.get(ListaUsuario, lista_id)
    if lista is None or lista.conta_id != conta.id:
        raise HTTPException(status_code=404, detail="Lista não encontrada")
    return lista


def resposta_lista(
    lista: ListaUsuario, conta_id: int | None = None
) -> ListaResposta:
    pizzarias = sorted(
        (item.pizzaria for item in lista.itens),
        key=lambda pizzaria: pizzaria.nome.casefold(),
    )
    notas = [avaliacao.nota for avaliacao in lista.avaliacoes]
    return ListaResposta(
        id=lista.id,
        nome=lista.nome,
        descricao=lista.descricao,
        favoritos=lista.favoritos,
        publica=lista.publica,
        autor=lista.conta.nome,
        media_nota=sum(notas) / len(notas) if notas else None,
        total_notas=len(notas),
        minha_nota=next(
            (
                avaliacao.nota
                for avaliacao in lista.avaliacoes
                if avaliacao.conta_id == conta_id
            ),
            None,
        ),
        pizzarias=[PizzariaResposta.model_validate(pizzaria) for pizzaria in pizzarias],
    )


@app.get("/listas", response_model=list[ListaResposta])
def listar_listas(session: SessaoBanco, conta: ContaAtual):
    garantir_lista_favoritos(session, conta.id)
    session.commit()
    listas = session.scalars(
        select(ListaUsuario)
        .where(ListaUsuario.conta_id == conta.id)
        .order_by(ListaUsuario.favoritos.desc(), ListaUsuario.nome)
    ).all()
    return [resposta_lista(lista, conta.id) for lista in listas]


@app.get("/listas/publicas", response_model=list[ListaResposta])
def listar_listas_publicas(session: SessaoBanco, conta: ContaOpcional):
    listas = session.scalars(
        select(ListaUsuario)
        .where(ListaUsuario.publica.is_(True), ListaUsuario.favoritos.is_(False))
        .order_by(ListaUsuario.id.desc())
    ).all()
    return [resposta_lista(lista, conta.id if conta else None) for lista in listas]


@app.get("/listas/publicas/{lista_id}", response_model=ListaResposta)
def obter_lista_publica(
    lista_id: int, session: SessaoBanco, conta: ContaOpcional
):
    lista = session.scalar(
        select(ListaUsuario).where(
            ListaUsuario.id == lista_id,
            ListaUsuario.publica.is_(True),
            ListaUsuario.favoritos.is_(False),
        )
    )
    if lista is None:
        raise HTTPException(status_code=404, detail="Lista pública não encontrada")
    return resposta_lista(lista, conta.id if conta else None)


@app.post(
    "/listas",
    response_model=ListaResposta,
    status_code=status.HTTP_201_CREATED,
)
def criar_lista(dados: ListaCriacao, session: SessaoBanco, conta: ContaAtual):
    lista = ListaUsuario(
        conta_id=conta.id,
        nome=dados.nome,
        descricao=dados.descricao,
        favoritos=False,
        publica=dados.publica,
    )
    session.add(lista)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Você já possui uma lista com esse nome",
        ) from None
    session.refresh(lista)
    return resposta_lista(lista, conta.id)


@app.put("/listas/{lista_id}/nota", response_model=ListaResposta)
def avaliar_lista(
    lista_id: int,
    dados: AvaliacaoListaEntrada,
    session: SessaoBanco,
    conta: ContaAtual,
):
    lista = session.scalar(
        select(ListaUsuario)
        .where(
            ListaUsuario.id == lista_id,
            ListaUsuario.publica.is_(True),
            ListaUsuario.favoritos.is_(False),
        )
        .with_for_update()
    )
    if lista is None:
        raise HTTPException(status_code=404, detail="Lista pública não encontrada")
    if lista.conta_id == conta.id:
        raise HTTPException(status_code=403, detail="Não é possível avaliar sua própria lista")
    avaliacao = session.scalar(
        select(AvaliacaoLista).where(
            AvaliacaoLista.lista_id == lista_id,
            AvaliacaoLista.conta_id == conta.id,
        )
    )
    if avaliacao is None:
        avaliacao = AvaliacaoLista(
            lista_id=lista_id, conta_id=conta.id, nota=dados.nota
        )
        session.add(avaliacao)
    else:
        avaliacao.nota = dados.nota
    session.commit()
    session.refresh(lista)
    return resposta_lista(lista, conta.id)


@app.patch("/listas/{lista_id}", response_model=ListaResposta)
def atualizar_lista(
    lista_id: int,
    dados: ListaAtualizacao,
    session: SessaoBanco,
    conta: ContaAtual,
):
    lista = buscar_lista_propria(lista_id, conta, session)
    if lista.favoritos:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A lista Favoritos não pode ser editada",
        )
    for campo, valor in dados.model_dump(exclude_unset=True).items():
        setattr(lista, campo, valor)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Você já possui uma lista com esse nome",
        ) from None
    session.refresh(lista)
    return resposta_lista(lista, conta.id)


@app.delete("/listas/{lista_id}", status_code=status.HTTP_204_NO_CONTENT)
def deletar_lista(lista_id: int, session: SessaoBanco, conta: ContaAtual):
    lista = buscar_lista_propria(lista_id, conta, session)
    if lista.favoritos:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A lista Favoritos não pode ser excluída",
        )
    session.delete(lista)
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.put(
    "/listas/{lista_id}/pizzarias/{pizzaria_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def adicionar_pizzaria_lista(
    lista_id: int,
    pizzaria_id: int,
    session: SessaoBanco,
    conta: ContaAtual,
):
    lista = buscar_lista_propria(lista_id, conta, session)
    buscar_pizzaria(pizzaria_id, session)
    item = session.get(ItemLista, (lista.id, pizzaria_id))
    if item is None:
        session.add(ItemLista(lista_id=lista.id, pizzaria_id=pizzaria_id))
        session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.delete(
    "/listas/{lista_id}/pizzarias/{pizzaria_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def remover_pizzaria_lista(
    lista_id: int,
    pizzaria_id: int,
    session: SessaoBanco,
    conta: ContaAtual,
):
    lista = buscar_lista_propria(lista_id, conta, session)
    item = session.get(ItemLista, (lista.id, pizzaria_id))
    if item is not None:
        session.delete(item)
        session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.get("/")
async def root():
    return {"message": "Hello World"}


@app.get("/hello/{name}")
async def say_hello(name: str):
    return {"message": f"Hello {name}"}


@app.post(
    "/pizzarias",
    response_model=PizzariaResposta,
    status_code=status.HTTP_201_CREATED,
)
def criar_pizzaria(
    dados: PizzariaCriacao, session: SessaoBanco, _: Administrador
):
    campos = dados.model_dump(exclude={"coordenada", "horarios", "promocoes"})
    campos["horarios_json"] = [
        horario.model_dump() for horario in dados.horarios
    ]
    campos["promocoes_json"] = [
        promocao.model_dump() for promocao in dados.promocoes
    ]
    campos["horario_funcionamento"] = resumir_horarios(dados.horarios)
    if dados.coordenada is not None:
        campos["latitude"] = dados.coordenada.latitude
        campos["longitude"] = dados.coordenada.longitude
    pizzaria = Pizzaria(**campos)
    session.add(pizzaria)
    session.commit()
    session.refresh(pizzaria)
    return pizzaria


def resumir_horarios(horarios: list[HorarioDia]) -> str:
    ordem = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"]
    por_dia = {horario.dia: horario for horario in horarios}
    return "; ".join(
        f"{dia}: {por_dia[dia].abre}-{por_dia[dia].fecha}"
        for dia in ordem
        if dia in por_dia
    )


@app.get("/pizzarias", response_model=list[PizzariaResposta])
def listar_pizzarias(session: SessaoBanco, _: ContaOpcional):
    return session.scalars(select(Pizzaria).order_by(Pizzaria.id)).all()


def buscar_pizzaria(pizzaria_id: int, session: Session) -> Pizzaria:
    pizzaria = session.get(Pizzaria, pizzaria_id)
    if pizzaria is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pizzaria não encontrada",
        )
    return pizzaria


def bloquear_pizzaria(pizzaria_id: int, session: Session) -> Pizzaria:
    pizzaria = session.scalar(
        select(Pizzaria)
        .where(Pizzaria.id == pizzaria_id)
        .with_for_update()
    )
    if pizzaria is None:
        raise HTTPException(status_code=404, detail="Pizzaria não encontrada")
    return pizzaria


@app.get("/pizzarias/{pizzaria_id}", response_model=PizzariaResposta)
def obter_pizzaria(pizzaria_id: int, session: SessaoBanco, _: ContaOpcional):
    return buscar_pizzaria(pizzaria_id, session)


@app.put("/pizzarias/{pizzaria_id}", response_model=PizzariaResposta)
def substituir_pizzaria(
    pizzaria_id: int,
    dados: PizzariaCriacao,
    session: SessaoBanco,
    _: Administrador,
):
    pizzaria = buscar_pizzaria(pizzaria_id, session)
    campos = dados.model_dump(exclude={"coordenada", "horarios", "promocoes"})
    campos["horarios_json"] = [
        horario.model_dump() for horario in dados.horarios
    ]
    campos["promocoes_json"] = [
        promocao.model_dump() for promocao in dados.promocoes
    ]
    campos["horario_funcionamento"] = resumir_horarios(dados.horarios)
    if dados.coordenada is not None:
        campos["latitude"] = dados.coordenada.latitude
        campos["longitude"] = dados.coordenada.longitude
    else:
        campos["latitude"] = None
        campos["longitude"] = None
    for campo, valor in campos.items():
        setattr(pizzaria, campo, valor)
    session.commit()
    session.refresh(pizzaria)
    return pizzaria


@app.patch("/pizzarias/{pizzaria_id}", response_model=PizzariaResposta)
def atualizar_pizzaria(
    pizzaria_id: int,
    dados: PizzariaAtualizacao,
    session: SessaoBanco,
    _: Administrador,
):
    pizzaria = buscar_pizzaria(pizzaria_id, session)
    campos = dados.model_dump(exclude_unset=True)
    coordenada = campos.pop("coordenada", None)
    horarios = campos.pop("horarios", None)
    promocoes = campos.pop("promocoes", None)
    for campo, valor in campos.items():
        setattr(pizzaria, campo, valor)
    if "horarios" in dados.model_fields_set:
        pizzaria.horarios_json = [horario.model_dump() for horario in horarios]
        pizzaria.horario_funcionamento = resumir_horarios(horarios)
    if "promocoes" in dados.model_fields_set:
        pizzaria.promocoes_json = promocoes or []
    if "coordenada" in dados.model_fields_set:
        pizzaria.latitude = coordenada.latitude if coordenada is not None else None
        pizzaria.longitude = coordenada.longitude if coordenada is not None else None
    if pizzaria.desconto_percentual is not None and pizzaria.preco_medio is None:
        raise HTTPException(
            status_code=422,
            detail="Informe o preço médio para aplicar o desconto",
        )
    session.commit()
    session.refresh(pizzaria)
    return pizzaria


@app.delete(
    "/pizzarias/{pizzaria_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def deletar_pizzaria(
    pizzaria_id: int, session: SessaoBanco, _: Administrador
):
    pizzaria = buscar_pizzaria(pizzaria_id, session)
    session.delete(pizzaria)
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.post(
    "/pizzarias/{pizzaria_id}/imagens",
    response_model=list[ImagemResposta],
    status_code=status.HTTP_201_CREATED,
)
async def adicionar_imagens(
    pizzaria_id: int,
    session: SessaoBanco,
    _: Administrador,
    foto_perfil: Annotated[UploadFile | None, File()] = None,
    arquivos: Annotated[list[UploadFile] | None, File()] = None,
):
    pizzaria = buscar_pizzaria(pizzaria_id, session)
    arquivos = arquivos or []
    if foto_perfil is None and not arquivos:
        raise HTTPException(status_code=400, detail="Selecione ao menos uma imagem")
    existentes = sum(not imagem.foto_perfil for imagem in pizzaria.arquivos_imagem)
    if existentes + len(arquivos) > 8:
        raise HTTPException(
            status_code=400, detail="Cada pizzaria pode ter no máximo 8 fotos na galeria"
        )

    uploads = ([(foto_perfil, True)] if foto_perfil is not None else []) + [
        (arquivo, False) for arquivo in arquivos
    ]
    assinaturas = {
        "image/jpeg": lambda data: data.startswith(b"\xff\xd8\xff"),
        "image/png": lambda data: data.startswith(b"\x89PNG\r\n\x1a\n"),
        "image/webp": lambda data: data.startswith(b"RIFF") and data[8:12] == b"WEBP",
    }
    novos: list[tuple[UploadFile, bool, bytes]] = []
    try:
        for arquivo, is_foto_perfil in uploads:
            tipo = arquivo.content_type or ""
            if tipo not in assinaturas:
                raise HTTPException(
                    status_code=415, detail="Use imagens JPEG, PNG ou WebP"
                )
            conteudo = await arquivo.read(5 * 1024 * 1024 + 1)
            if len(conteudo) > 5 * 1024 * 1024:
                raise HTTPException(
                    status_code=413, detail="Cada imagem deve ter no máximo 5 MB"
                )
            if not assinaturas[tipo](conteudo):
                raise HTTPException(
                    status_code=415,
                    detail="O conteúdo do arquivo não corresponde ao formato da imagem",
                )
            novos.append((arquivo, is_foto_perfil, conteudo))
    finally:
        for arquivo, _ in uploads:
            await arquivo.close()

    registros = []
    for arquivo, is_foto_perfil, conteudo in novos:
        imagem = None
        if is_foto_perfil:
            imagem = next(
                (item for item in pizzaria.arquivos_imagem if item.foto_perfil),
                None,
            )
        if imagem is None:
            imagem = ImagemPizzaria(
                pizzaria_id=pizzaria_id,
                nome_arquivo=(arquivo.filename or "imagem")[:255],
                tipo_conteudo=arquivo.content_type or "application/octet-stream",
                conteudo=conteudo,
                foto_perfil=is_foto_perfil,
            )
            session.add(imagem)
        else:
            imagem.nome_arquivo = (arquivo.filename or "imagem")[:255]
            imagem.tipo_conteudo = arquivo.content_type or "application/octet-stream"
            imagem.conteudo = conteudo
        registros.append(imagem)
    session.commit()
    return [
        ImagemResposta(id=imagem.id, url=f"/pizzarias/{pizzaria_id}/imagens/{imagem.id}")
        for imagem in registros
    ]


@app.get("/pizzarias/{pizzaria_id}/imagens/{imagem_id}")
def obter_imagem(
    pizzaria_id: int,
    imagem_id: int,
    session: SessaoBanco,
    _: ContaOpcional,
):
    imagem = session.get(ImagemPizzaria, imagem_id)
    if imagem is None or imagem.pizzaria_id != pizzaria_id:
        raise HTTPException(status_code=404, detail="Imagem não encontrada")
    return Response(
        content=imagem.conteudo,
        media_type=imagem.tipo_conteudo,
        headers={"Cache-Control": "private, max-age=3600"},
    )


@app.delete(
    "/pizzarias/{pizzaria_id}/imagens/{imagem_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def deletar_imagem(
    pizzaria_id: int,
    imagem_id: int,
    session: SessaoBanco,
    _: Administrador,
):
    imagem = session.get(ImagemPizzaria, imagem_id)
    if imagem is None or imagem.pizzaria_id != pizzaria_id:
        raise HTTPException(status_code=404, detail="Imagem não encontrada")
    session.delete(imagem)
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.get(
    "/pizzarias/{pizzaria_id}/comentarios",
    response_model=list[ComentarioResposta],
)
def listar_comentarios(
    pizzaria_id: int, session: SessaoBanco, conta: ContaAtual
):
    buscar_pizzaria(pizzaria_id, session)
    comentarios = session.scalars(
        select(ComentarioPizzaria)
        .where(
            ComentarioPizzaria.pizzaria_id == pizzaria_id,
            (
                (ComentarioPizzaria.publico.is_(True))
                & (
                    (ComentarioPizzaria.removido_em.is_(None))
                    | (ComentarioPizzaria.conta_id == conta.id)
                    | (conta.papel == "admin")
                )
            )
            | (ComentarioPizzaria.conta_id == conta.id),
        )
        .order_by(ComentarioPizzaria.criado_em.desc())
    ).all()
    return [
        ComentarioResposta(
            id=comentario.id,
            autor=comentario.conta.nome,
            autor_foto_url=(
                f"/auth/usuarios/{comentario.conta.id}/foto"
                if comentario.conta.foto_perfil_conteudo
                else None
            ),
            conteudo=comentario.conteudo,
            publico=comentario.publico,
            meu=comentario.conta_id == conta.id,
            criado_em=comentario.criado_em,
            removido=comentario.removido_em is not None,
            motivo_remocao=(
                comentario.motivo_remocao
                if comentario.removido_em is not None
                and (conta.papel == "admin" or comentario.conta_id == conta.id)
                else None
            ),
            nota=comentario.nota,
        )
        for comentario in comentarios
    ]


@app.post(
    "/pizzarias/{pizzaria_id}/comentarios",
    response_model=ComentarioResposta,
    status_code=status.HTTP_201_CREATED,
)
def criar_comentario(
    pizzaria_id: int,
    dados: ComentarioCriacao,
    session: SessaoBanco,
    conta: ContaAtual,
):
    bloquear_pizzaria(pizzaria_id, session)
    if dados.publico and session.scalar(
        select(ComentarioPizzaria.id).where(
            ComentarioPizzaria.pizzaria_id == pizzaria_id,
            ComentarioPizzaria.conta_id == conta.id,
            ComentarioPizzaria.publico.is_(True),
        )
    ) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Você já possui um comentário público para esta pizzaria",
        )
    comentario = ComentarioPizzaria(
        pizzaria_id=pizzaria_id,
        conta_id=conta.id,
        conteudo=dados.conteudo.strip(),
        publico=dados.publico,
        nota=dados.nota,
    )
    if not comentario.conteudo:
        raise HTTPException(status_code=422, detail="O comentário não pode ficar vazio")
    session.add(comentario)
    session.commit()
    session.refresh(comentario)
    return ComentarioResposta(
        id=comentario.id,
        autor=conta.nome,
        autor_foto_url=(
            f"/auth/usuarios/{conta.id}/foto"
            if conta.foto_perfil_conteudo
            else None
        ),
        conteudo=comentario.conteudo,
        publico=comentario.publico,
        meu=True,
        criado_em=comentario.criado_em,
        removido=False,
        motivo_remocao=None,
        nota=comentario.nota,
    )


def buscar_comentario_proprio(
    comentario_id: int, conta: Conta, session: Session
) -> ComentarioPizzaria:
    comentario = session.get(ComentarioPizzaria, comentario_id)
    if comentario is None or comentario.conta_id != conta.id:
        raise HTTPException(status_code=404, detail="Comentário não encontrado")
    return comentario


@app.patch(
    "/pizzarias/{pizzaria_id}/comentarios/{comentario_id}",
    response_model=ComentarioResposta,
)
def atualizar_comentario(
    pizzaria_id: int,
    comentario_id: int,
    dados: ComentarioAtualizacao,
    session: SessaoBanco,
    conta: ContaAtual,
):
    comentario = buscar_comentario_proprio(comentario_id, conta, session)
    if comentario.pizzaria_id != pizzaria_id:
        raise HTTPException(status_code=404, detail="Comentário não encontrado")
    bloquear_pizzaria(pizzaria_id, session)
    if comentario.removido_em is not None:
        raise HTTPException(
            status_code=409, detail="Um comentário moderado não pode ser editado"
        )
    if dados.publico and session.scalar(
        select(ComentarioPizzaria.id).where(
            ComentarioPizzaria.pizzaria_id == pizzaria_id,
            ComentarioPizzaria.conta_id == conta.id,
            ComentarioPizzaria.publico.is_(True),
            ComentarioPizzaria.id != comentario_id,
        )
    ) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Você já possui outro comentário público para esta pizzaria",
        )
    comentario.conteudo = dados.conteudo.strip()
    comentario.publico = dados.publico
    comentario.nota = dados.nota
    if not comentario.conteudo:
        raise HTTPException(status_code=422, detail="O comentário não pode ficar vazio")
    session.commit()
    session.refresh(comentario)
    return ComentarioResposta(
        id=comentario.id,
        autor=conta.nome,
        autor_foto_url=(
            f"/auth/usuarios/{conta.id}/foto"
            if conta.foto_perfil_conteudo
            else None
        ),
        conteudo=comentario.conteudo,
        publico=comentario.publico,
        meu=True,
        criado_em=comentario.criado_em,
        removido=False,
        motivo_remocao=None,
        nota=comentario.nota,
    )


@app.delete(
    "/pizzarias/{pizzaria_id}/comentarios/{comentario_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def deletar_comentario(
    pizzaria_id: int,
    comentario_id: int,
    session: SessaoBanco,
    conta: ContaAtual,
):
    comentario = buscar_comentario_proprio(comentario_id, conta, session)
    if comentario.pizzaria_id != pizzaria_id:
        raise HTTPException(status_code=404, detail="Comentário não encontrado")
    if comentario.removido_em is not None:
        raise HTTPException(
            status_code=409, detail="Este comentário já foi moderado"
        )
    if conta.papel == "admin" and comentario.publico:
        raise HTTPException(
            status_code=403,
            detail="Comentários públicos devem ser removidos pela rota de moderação",
        )
    session.delete(comentario)
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.post(
    "/pizzarias/{pizzaria_id}/comentarios/{comentario_id}/moderacao/remover",
    response_model=ComentarioResposta,
)
def moderar_comentario_publico(
    pizzaria_id: int,
    comentario_id: int,
    dados: ModeracaoComentario,
    session: SessaoBanco,
    admin: Administrador,
):
    comentario = session.get(ComentarioPizzaria, comentario_id)
    if comentario is None or comentario.pizzaria_id != pizzaria_id:
        raise HTTPException(status_code=404, detail="Comentário não encontrado")
    if not comentario.publico:
        raise HTTPException(
            status_code=403,
            detail="Administradores só podem moderar comentários públicos",
        )
    if comentario.removido_em is not None:
        raise HTTPException(status_code=409, detail="Este comentário já foi moderado")
    motivo = dados.motivo.strip()
    if len(motivo) < 3:
        raise HTTPException(
            status_code=422, detail="Informe um motivo com ao menos 3 caracteres"
        )
    comentario.removido_em = datetime.now().astimezone()
    comentario.motivo_remocao = motivo
    comentario.removido_por_admin_id = admin.id
    session.commit()
    session.refresh(comentario)
    return ComentarioResposta(
        id=comentario.id,
        autor=comentario.conta.nome,
        autor_foto_url=(
            f"/auth/usuarios/{comentario.conta.id}/foto"
            if comentario.conta.foto_perfil_conteudo
            else None
        ),
        conteudo=comentario.conteudo,
        publico=True,
        meu=comentario.conta_id == admin.id,
        criado_em=comentario.criado_em,
        removido=True,
        motivo_remocao=motivo,
        nota=comentario.nota,
    )
