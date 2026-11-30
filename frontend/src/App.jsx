import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  InputAdornment,
  Checkbox,
  Rating,
  Snackbar,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import AccessTimeRoundedIcon from "@mui/icons-material/AccessTimeRounded";
import FavoriteRoundedIcon from "@mui/icons-material/FavoriteRounded";
import FavoriteBorderRoundedIcon from "@mui/icons-material/FavoriteBorderRounded";
import ChatBubbleOutlineRoundedIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import HistoryRoundedIcon from "@mui/icons-material/HistoryRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import FilterListRoundedIcon from "@mui/icons-material/FilterListRounded";
import LocalPizzaRoundedIcon from "@mui/icons-material/LocalPizzaRounded";
import PlaylistAddRoundedIcon from "@mui/icons-material/PlaylistAddRounded";
import ListAltRoundedIcon from "@mui/icons-material/ListAltRounded";
import LocationOnOutlinedIcon from "@mui/icons-material/LocationOnOutlined";
import LocalOfferOutlinedIcon from "@mui/icons-material/LocalOfferOutlined";
import PhoneOutlinedIcon from "@mui/icons-material/PhoneOutlined";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { request } from "./api.js";
import { AuthPage } from "./components/AuthPage.jsx";
import { PizzariaDetailsDialog } from "./components/PizzariaDetailsDialog.jsx";
import { PizzariaDialog } from "./components/PizzariaDialog.jsx";
import { PizzariaPreco } from "./components/PizzariaPreco.jsx";
import { ProfileDialog } from "./components/ProfileDialog.jsx";
import "./styles.css";

const API_URL = "/api/pizzarias";
const WORKING_DAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

function isOpenAt(schedule, time) {
  const [openHour, openMinute] = schedule.abre.split(":").map(Number);
  const [closeHour, closeMinute] = schedule.fecha.split(":").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const open = openHour * 60 + openMinute;
  const close = closeHour * 60 + closeMinute;
  const current = hour * 60 + minute;

  if (close > open) return current >= open && current < close;
  return current >= open || current < close;
}

function formatPrice(price) {
  if (price == null) return null;
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number(price));
}

const weekdaySearchTerms = {
  Seg: "seg segunda segundas segunda-feira segunda-feira",
  Ter: "ter terça terca terças tercas terça-feira terca-feira",
  Qua: "qua quarta quartas quarta-feira",
  Qui: "qui quinta quintas quinta-feira",
  Sex: "sex sexta sextas sexta-feira",
  "Sáb": "sab sábado sabado sábados sabados",
  Dom: "dom domingo domingos",
};

function normalizeSearchText(value) {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/\s+/g, " ")
    .trim();
}

function getPizzariaSearchText(pizzaria) {
  const searchValues = [
    pizzaria.nome,
    pizzaria.bairro,
    pizzaria.rua,
    pizzaria.telefone,
  ];

  if (pizzaria.preco_medio != null) {
    const price = Number(pizzaria.preco_medio);
    searchValues.push(
      String(pizzaria.preco_medio),
      price.toFixed(2),
      price.toFixed(2).replace(".", ","),
      formatPrice(price),
    );
  }
  if (pizzaria.preco_promocional != null) {
    searchValues.push(
      String(pizzaria.preco_promocional),
      formatPrice(pizzaria.preco_promocional),
      `${pizzaria.desconto_percentual}%`,
    );
  }

  for (const horario of pizzaria.horarios ?? []) {
    searchValues.push(
      horario.dia,
      weekdaySearchTerms[horario.dia] ?? "",
      horario.abre,
      horario.fecha,
    );
  }

  return normalizeSearchText(searchValues.join(" "));
}

function PizzariaCard({
  pizzaria,
  canManage,
  isFavorite,
  onFavorite,
  onAddToList,
  onRemoveFromList,
  onEdit,
  onDelete,
  onDetails,
}) {
  return (
    <Card className="pizzeria-card" elevation={0}>
      {(pizzaria.foto_perfil || pizzaria.imagens?.[0]) && (
        <Box
          component="img"
          className="pizzeria-cover"
          src={`/api${(pizzaria.foto_perfil || pizzaria.imagens[0]).url}`}
          alt={`Foto de ${pizzaria.nome}`}
        />
      )}
      <CardContent className="pizzeria-card-content">
        <Stack direction="row" spacing={1.75} alignItems="flex-start">
          <Avatar className="pizza-avatar">
            <LocalPizzaRoundedIcon />
          </Avatar>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography className="pizzeria-name" variant="h3">
              {pizzaria.nome}
            </Typography>
            <Typography className="neighborhood-label">{pizzaria.bairro}</Typography>
            {pizzaria.media_nota != null && (
              <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mt: 0.4 }}>
                <Rating value={pizzaria.media_nota} precision={0.1} readOnly size="small" />
                <Typography className="pizzeria-rating-caption">
                  {Number(pizzaria.media_nota).toFixed(1)} ({pizzaria.total_notas})
                </Typography>
              </Stack>
            )}
          </Box>
          <Stack direction="row" spacing={0.25}>
            {onFavorite && (
              <IconButton
                aria-label={isFavorite ? `Remover ${pizzaria.nome} dos favoritos` : `Adicionar ${pizzaria.nome} aos favoritos`}
                onClick={() => onFavorite(pizzaria)}
                size="small"
                color={isFavorite ? "error" : "default"}
              >
                {isFavorite ? <FavoriteRoundedIcon fontSize="small" /> : <FavoriteBorderRoundedIcon fontSize="small" />}
              </IconButton>
            )}
            {onAddToList && (
              <IconButton
                aria-label={`Adicionar ${pizzaria.nome} a uma lista`}
                onClick={() => onAddToList(pizzaria)}
                size="small"
              >
                <PlaylistAddRoundedIcon fontSize="small" />
              </IconButton>
            )}
            {onRemoveFromList && (
              <IconButton
                aria-label={`Remover ${pizzaria.nome} desta lista`}
                onClick={() => onRemoveFromList(pizzaria)}
                size="small"
              >
                <DeleteOutlineRoundedIcon fontSize="small" />
              </IconButton>
            )}
            {canManage && (
              <>
                <IconButton
                  aria-label={`Editar ${pizzaria.nome}`}
                  onClick={() => onEdit(pizzaria)}
                  size="small"
                >
                  <EditOutlinedIcon fontSize="small" />
                </IconButton>
                <IconButton
                  aria-label={`Excluir ${pizzaria.nome}`}
                  className="delete-button"
                  onClick={() => onDelete(pizzaria)}
                  size="small"
                >
                  <DeleteOutlineRoundedIcon fontSize="small" />
                </IconButton>
              </>
            )}
          </Stack>
        </Stack>

        <Divider sx={{ my: 2.25 }} />

        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1.25} alignItems="flex-start">
            <LocationOnOutlinedIcon className="detail-icon" />
            <Typography className="detail-text">{pizzaria.rua}</Typography>
          </Stack>
          <Stack direction="row" spacing={1.25} alignItems="center">
            <PhoneOutlinedIcon className="detail-icon" />
            <Typography className="detail-text">{pizzaria.telefone}</Typography>
          </Stack>
          <Stack direction="row" spacing={1.25} alignItems="flex-start">
            <AccessTimeRoundedIcon className="detail-icon" />
            <Typography className="detail-text">
              {pizzaria.horarios?.length
                ? pizzaria.horarios
                    .map((item) => `${item.dia} ${item.abre}–${item.fecha}`)
                    .join(" · ")
                : pizzaria.horario_funcionamento}
            </Typography>
          </Stack>
          {pizzaria.promocoes?.length > 0 && (
            <Box className="pizzeria-promotions">
              <Stack direction="row" spacing={0.75} alignItems="center">
                <LocalOfferOutlinedIcon className="detail-icon" />
                <Typography className="promotion-heading">Promoções</Typography>
              </Stack>
              {pizzaria.promocoes.map((promotion) => (
                <Typography className="promotion-line" key={promotion.dia}>
                  <strong>{promotion.dia}:</strong> {promotion.descricao}
                </Typography>
              ))}
            </Box>
          )}
          {pizzaria.preco_medio != null && (
            <PizzariaPreco
              className="card-price"
              preco={pizzaria.preco_medio}
              precoPromocional={pizzaria.preco_promocional}
              descontoPercentual={pizzaria.desconto_percentual}
            />
          )}
          {pizzaria.coordenada && (
            <Chip
              className="coordinate-chip"
              label={`${pizzaria.coordenada.latitude.toFixed(4)}, ${pizzaria.coordenada.longitude.toFixed(4)}`}
              size="small"
              variant="outlined"
            />
          )}
          <Button
            className="details-button"
            startIcon={<ChatBubbleOutlineRoundedIcon />}
            onClick={() => onDetails(pizzaria)}
            size="small"
          >
            Detalhes e comentários
          </Button>
        </Stack>
      </CardContent>
    </Card>
  );
}

function ListaDialog({ open, lista, busy, onClose, onSave }) {
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [publica, setPublica] = useState(false);

  useEffect(() => {
    setNome(lista?.nome ?? "");
    setDescricao(lista?.descricao ?? "");
    setPublica(lista?.publica ?? false);
  }, [lista, open]);

  function submit(event) {
    event.preventDefault();
    onSave({ nome: nome.trim(), descricao: descricao.trim() || null, publica });
  }

  return (
    <Dialog open={open} onClose={() => !busy && onClose()} maxWidth="xs" fullWidth>
      <Box component="form" onSubmit={submit}>
        <DialogTitle>{lista ? "Editar lista" : "Criar lista"}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              label="Nome da lista"
              value={nome}
              onChange={(event) => setNome(event.target.value)}
              required
              autoFocus
              inputProps={{ maxLength: 60 }}
            />
            <TextField
              label="Descrição"
              value={descricao}
              onChange={(event) => setDescricao(event.target.value)}
              multiline
              minRows={2}
              inputProps={{ maxLength: 500 }}
            />
            <FormControlLabel
              control={
                <Checkbox
                  checked={publica}
                  onChange={(event) => setPublica(event.target.checked)}
                  disabled={busy}
                />
              }
              label={
                <Stack>
                  <Typography className="detail-text">Lista pública</Typography>
                  <Typography className="coordinate-hint">
                    Aparecerá no hall de novidades e poderá ser avaliada.
                  </Typography>
                </Stack>
              }
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={onClose} disabled={busy} color="inherit">Cancelar</Button>
          <Button type="submit" variant="contained" disabled={busy || !nome.trim()}>
            {busy ? <CircularProgress size={18} /> : lista ? "Salvar" : "Criar lista"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

function ListaPickerDialog({ pizzaria, listas, busy, onToggle, onClose }) {
  return (
    <Dialog open={Boolean(pizzaria)} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>
        Adicionar às listas
        {pizzaria && (
          <Typography className="coordinate-hint" sx={{ mt: 0.5 }}>
            {pizzaria.nome}
          </Typography>
        )}
      </DialogTitle>
      <DialogContent dividers>
        <Stack>
          {listas.map((lista) => {
            const checked = lista.pizzarias.some((item) => item.id === pizzaria?.id);
            return (
              <FormControlLabel
                key={lista.id}
                disabled={busy}
                control={
                  <Checkbox
                    checked={checked}
                    onChange={() => onToggle(lista, checked)}
                  />
                }
                label={
                  <Stack>
                    <Typography className="detail-text">{lista.nome}</Typography>
                    {lista.descricao && (
                      <Typography className="coordinate-hint">{lista.descricao}</Typography>
                    )}
                  </Stack>
                }
              />
            );
          })}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose}>Concluir</Button>
      </DialogActions>
    </Dialog>
  );
}

function ListaCard({
  lista,
  onOpen,
  onEdit,
  onDelete,
  readOnly = false,
  canRate = false,
  onRate,
  ratingBusy = false,
}) {
  return (
    <Card className="user-list-card" elevation={0}>
      <CardContent>
        <Stack direction="row" alignItems="flex-start" spacing={1}>
          <Avatar className={lista.favoritos ? "favorite-list-avatar" : "pizza-avatar"}>
            {lista.favoritos ? <FavoriteRoundedIcon /> : <ListAltRoundedIcon />}
          </Avatar>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography className="pizzeria-name" variant="h3">{lista.nome}</Typography>
            <Typography className="coordinate-hint">
              {readOnly ? `Por ${lista.autor} · ` : ""}
              {lista.pizzarias.length} {lista.pizzarias.length === 1 ? "pizzaria" : "pizzarias"}
            </Typography>
            {!readOnly && !lista.favoritos && (
              <Chip
                label={lista.publica ? "Pública" : "Privada"}
                size="small"
                variant="outlined"
                sx={{ mt: 0.75, height: 23, fontSize: 10 }}
              />
            )}
          </Box>
          {!readOnly && !lista.favoritos && (
            <Stack direction="row">
              <IconButton aria-label={`Editar lista ${lista.nome}`} size="small" onClick={() => onEdit(lista)}>
                <EditOutlinedIcon fontSize="small" />
              </IconButton>
              <IconButton aria-label={`Excluir lista ${lista.nome}`} size="small" color="error" onClick={() => onDelete(lista)}>
                <DeleteOutlineRoundedIcon fontSize="small" />
              </IconButton>
            </Stack>
          )}
        </Stack>
        {lista.descricao && (
          <Typography className="list-description">{lista.descricao}</Typography>
        )}
        {readOnly && (
          <Stack spacing={0.5} sx={{ mt: 1.5 }}>
            <Stack direction="row" spacing={0.75} alignItems="center">
              <Rating
                value={lista.media_nota ?? 0}
                precision={0.1}
                readOnly
                size="small"
              />
              <Typography className="pizzeria-rating-caption">
                {lista.media_nota == null
                  ? "Sem avaliações"
                  : `${Number(lista.media_nota).toFixed(1)} (${lista.total_notas})`}
              </Typography>
            </Stack>
            {canRate && (
              <Stack direction="row" spacing={0.75} alignItems="center">
                <Typography className="coordinate-hint">Sua nota</Typography>
                <Rating
                  value={lista.minha_nota}
                  precision={1}
                  disabled={ratingBusy}
                  onChange={(_, nota) => nota && onRate(lista, nota)}
                  getLabelText={(nota) => `${nota} ${nota === 1 ? "estrela" : "estrelas"}`}
                />
              </Stack>
            )}
          </Stack>
        )}
        <Button
          className="details-button"
          fullWidth
          onClick={() => onOpen(lista)}
          sx={{ mt: 2 }}
        >
          Abrir lista
        </Button>
      </CardContent>
    </Card>
  );
}

export default function App() {
  const [account, setAccount] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState("");
  const [pizzarias, setPizzarias] = useState([]);
  const [listas, setListas] = useState([]);
  const [publicLists, setPublicLists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listasLoading, setListasLoading] = useState(true);
  const [publicListsLoading, setPublicListsLoading] = useState(true);
  const [logs, setLogs] = useState([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedDays, setSelectedDays] = useState([]);
  const [openAtTime, setOpenAtTime] = useState("");
  const [activeSection, setActiveSection] = useState("pizzarias");
  const [selectedListId, setSelectedListId] = useState(null);
  const [selectedPublicListId, setSelectedPublicListId] = useState(null);
  const [listDialogOpen, setListDialogOpen] = useState(false);
  const [editingList, setEditingList] = useState(null);
  const [listPickerPizzeria, setListPickerPizzeria] = useState(null);
  const [listToDelete, setListToDelete] = useState(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [detailsPizzaria, setDetailsPizzaria] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [listBusy, setListBusy] = useState(false);
  const [ratingListId, setRatingListId] = useState(null);
  const [notice, setNotice] = useState({ message: "", severity: "success" });

  const checkSession = useCallback(async () => {
    setAuthLoading(true);
    setAuthError("");
    try {
      const currentAccount = await request("/api/auth/me");
      setAccount(currentAccount);
    } catch (error) {
      setAccount(null);
      if (error.status !== 401) setAuthError(error.message);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  const loadPizzarias = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const data = await request(API_URL);
      setPizzarias(data);
    } catch (error) {
      if (error.status === 401) {
        setAccount(null);
        setPizzarias([]);
        return;
      }
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadListas = useCallback(async () => {
    setListasLoading(true);
    try {
      const data = await request("/api/listas");
      setListas(data);
    } catch (error) {
      if (error.status === 401) {
        setAccount(null);
        setListas([]);
        return;
      }
      showNotice(error.message, "error");
    } finally {
      setListasLoading(false);
    }
  }, []);

  const loadPublicLists = useCallback(async () => {
    setPublicListsLoading(true);
    try {
      setPublicLists(await request("/api/listas/publicas"));
    } catch (error) {
      showNotice(error.message, "error");
    } finally {
      setPublicListsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (account) {
      loadPizzarias();
      loadPublicLists();
      if (account.papel === "visitante") {
        setListas([]);
        setListasLoading(false);
      } else {
        loadListas();
      }
    } else {
      setPizzarias([]);
      setListas([]);
      setListasLoading(false);
      setPublicLists([]);
      setPublicListsLoading(false);
    }
  }, [account, loadPizzarias, loadListas, loadPublicLists]);

  function showNotice(message, severity = "success") {
    setNotice({ message, severity });
  }

  async function loadLogs() {
    setActiveSection("logs");
    setLogsLoading(true);
    setLogsError("");
    try {
      setLogs(await request("/api/admin/logs"));
    } catch (error) {
      setLogsError(error.message);
    } finally {
      setLogsLoading(false);
    }
  }

  const favoriteList = listas.find((lista) => lista.favoritos);
  const selectedOwnedList = listas.find((lista) => lista.id === selectedListId);
  const selectedPublicList = publicLists.find(
    (lista) => lista.id === selectedPublicListId,
  );
  const selectedList =
    activeSection === "novidades" ? selectedPublicList : selectedOwnedList;
  const listedPizzarias = selectedList?.pizzarias ?? [];
  const sourcePizzarias =
    (activeSection === "listas" || activeSection === "novidades") && selectedList
      ? listedPizzarias
      : pizzarias;
  const visiblePizzarias = useMemo(() => {
    const terms = normalizeSearchText(search).split(" ").filter(Boolean);
    return sourcePizzarias.filter((pizzaria) => {
      const searchableText = getPizzariaSearchText(pizzaria);
      if (!terms.every((term) => searchableText.includes(term))) return false;

      const schedules = pizzaria.horarios ?? [];
      const matchingDays =
        selectedDays.length === 0
          ? schedules
          : schedules.filter((schedule) => selectedDays.includes(schedule.dia));
      if (
        selectedDays.length > 0 &&
        matchingDays.length === 0 &&
        !openAtTime
      ) {
        return false;
      }
      if (openAtTime) {
        const isOpenOnSelectedDay = selectedDays.some((day) => {
          const ownSchedule = schedules.find((schedule) => schedule.dia === day);
          if (ownSchedule && isOpenAt(ownSchedule, openAtTime)) return true;

          const dayIndex = WORKING_DAYS.indexOf(day);
          const previousDay = WORKING_DAYS[(dayIndex + WORKING_DAYS.length - 1) % WORKING_DAYS.length];
          const previousSchedule = schedules.find(
            (schedule) => schedule.dia === previousDay,
          );
          if (!previousSchedule) return false;
          const opensAt = previousSchedule.abre.split(":").map(Number);
          const closesAt = previousSchedule.fecha.split(":").map(Number);
          const openMinutes = opensAt[0] * 60 + opensAt[1];
          const closeMinutes = closesAt[0] * 60 + closesAt[1];
          const [hour, minute] = openAtTime.split(":").map(Number);
          return (
            closeMinutes <= openMinutes &&
            hour * 60 + minute < closeMinutes
          );
        });
        const isOpenOnAnyDay =
          selectedDays.length === 0 &&
          schedules.some((schedule) => isOpenAt(schedule, openAtTime));
        if (!isOpenOnSelectedDay && !isOpenOnAnyDay) return false;
      }
      return true;
    });
  }, [sourcePizzarias, search, selectedDays, openAtTime]);

  const activeFilterCount = selectedDays.length + Number(Boolean(openAtTime));

  function openFavoriteList() {
    if (!favoriteList) return;
    setActiveSection("listas");
    setSelectedListId(favoriteList.id);
    setSelectedPublicListId(null);
    setSearch("");
  }

  async function toggleFavorite(pizzaria) {
    if (!favoriteList) return;
    const alreadyFavorite = favoriteList.pizzarias.some((item) => item.id === pizzaria.id);
    try {
      await request(
        `/api/listas/${favoriteList.id}/pizzarias/${pizzaria.id}`,
        { method: alreadyFavorite ? "DELETE" : "PUT" },
      );
      await loadListas();
    } catch (error) {
      showNotice(error.message, "error");
    }
  }

  async function ratePublicList(lista, nota) {
    setRatingListId(lista.id);
    try {
      const updatedList = await request(`/api/listas/${lista.id}/nota`, {
        method: "PUT",
        body: JSON.stringify({ nota }),
      });
      setPublicLists((current) =>
        current.map((item) => item.id === updatedList.id ? updatedList : item),
      );
      showNotice("Sua avaliação foi salva.");
    } catch (error) {
      showNotice(error.message, "error");
    } finally {
      setRatingListId(null);
    }
  }

  async function refreshPizzaria(pizzariaId) {
    try {
      const updatedPizzaria = await request(`${API_URL}/${pizzariaId}`);
      setPizzarias((current) =>
        current.map((item) => item.id === pizzariaId ? updatedPizzaria : item),
      );
      setListas((current) =>
        current.map((lista) => ({
          ...lista,
          pizzarias: lista.pizzarias.map((item) =>
            item.id === pizzariaId ? updatedPizzaria : item,
          ),
        })),
      );
      setDetailsPizzaria((current) =>
        current?.id === pizzariaId ? updatedPizzaria : current,
      );
    } catch (error) {
      showNotice(error.message, "error");
    }
  }

  async function toggleListMembership(lista, isMember) {
    if (!listPickerPizzeria) return;
    setListBusy(true);
    try {
      await request(
        `/api/listas/${lista.id}/pizzarias/${listPickerPizzeria.id}`,
        { method: isMember ? "DELETE" : "PUT" },
      );
      await loadListas();
    } catch (error) {
      showNotice(error.message, "error");
    } finally {
      setListBusy(false);
    }
  }

  async function saveLista(values) {
    setListBusy(true);
    try {
      await request(
        editingList ? `/api/listas/${editingList.id}` : "/api/listas",
        {
          method: editingList ? "PATCH" : "POST",
          body: JSON.stringify(values),
        },
      );
      setListDialogOpen(false);
      setEditingList(null);
      showNotice(editingList ? "Lista atualizada." : "Lista criada.");
      await loadListas();
      await loadPublicLists();
    } catch (error) {
      showNotice(error.message, "error");
    } finally {
      setListBusy(false);
    }
  }

  async function deleteLista() {
    if (!listToDelete) return;
    setListBusy(true);
    try {
      await request(`/api/listas/${listToDelete.id}`, { method: "DELETE" });
      if (selectedListId === listToDelete.id) setSelectedListId(null);
      setListToDelete(null);
      showNotice("Lista excluída.");
      await loadListas();
    } catch (error) {
      showNotice(error.message, "error");
    } finally {
      setListBusy(false);
    }
  }

  async function removeFromSelectedList(pizzaria) {
    if (!selectedList) return;
    try {
      await request(
        `/api/listas/${selectedList.id}/pizzarias/${pizzaria.id}`,
        { method: "DELETE" },
      );
      await loadListas();
    } catch (error) {
      showNotice(error.message, "error");
    }
  }

  function openCreate() {
    setSelected(null);
    setFormOpen(true);
  }

  function openEdit(pizzaria) {
    setSelected(pizzaria);
    setFormOpen(true);
  }

  async function savePizzaria(values, profileFile, files, removeImageIds, removeProfileImage) {
    setBusy(true);
    try {
      const saved = await request(selected ? `${API_URL}/${selected.id}` : API_URL, {
        method: selected ? "PUT" : "POST",
        body: JSON.stringify(values),
      });
      let imageError = "";
      try {
        for (const imageId of removeImageIds) {
          await request(`${API_URL}/${saved.id}/imagens/${imageId}`, {
            method: "DELETE",
          });
        }
        if (removeProfileImage && selected?.foto_perfil) {
          await request(
            `${API_URL}/${saved.id}/imagens/${selected.foto_perfil.id}`,
            { method: "DELETE" },
          );
        }
        if (profileFile || files.length > 0) {
          const formData = new FormData();
          if (profileFile) formData.append("foto_perfil", profileFile);
          for (const file of files) formData.append("arquivos", file);
          await request(`${API_URL}/${saved.id}/imagens`, {
            method: "POST",
            body: formData,
          });
        }
      } catch (error) {
        imageError = error.message;
      }
      setFormOpen(false);
      showNotice(
        imageError
          ? `Pizzaria salva, mas não foi possível salvar as fotos: ${imageError}`
          : selected
            ? "Pizzaria atualizada com sucesso."
            : "Pizzaria cadastrada com sucesso.",
        imageError ? "warning" : "success",
      );
      await loadPizzarias();
    } catch (error) {
      showNotice(error.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await request(`${API_URL}/${deleting.id}`, { method: "DELETE" });
      setDeleting(null);
      showNotice("Pizzaria removida.");
      await loadPizzarias();
      await loadListas();
    } catch (error) {
      showNotice(error.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    try {
      await request("/api/auth/logout", { method: "POST" });
      setAccount(null);
      setFormOpen(false);
      setDeleting(null);
      setActiveSection("pizzarias");
      setSelectedListId(null);
      setSelectedPublicListId(null);
      setSearch("");
      setSelectedDays([]);
      setOpenAtTime("");
      setFiltersOpen(false);
      showNotice("Você saiu da sua conta.");
    } catch (error) {
      showNotice(error.message, "error");
    }
  }

  if (authLoading) {
    return (
      <Box className="auth-loading">
        <CircularProgress />
      </Box>
    );
  }

  if (!account) {
    return (
      <AuthPage
        onAuthenticated={setAccount}
        onGuest={() => {
          setAuthError("");
          setActiveSection("pizzarias");
          setSelectedListId(null);
          setSelectedPublicListId(null);
          setSearch("");
          setSelectedDays([]);
          setOpenAtTime("");
          setFiltersOpen(false);
          setAccount({ nome: "Visitante", papel: "visitante" });
        }}
        authError={authError}
        onRetry={checkSession}
      />
    );
  }

  const isAdmin = account.papel === "admin";
  const isVisitor = account.papel === "visitante";

  return (
    <Box className="app-shell">
      <Box className="topbar">
        <Container maxWidth="lg" className="topbar-inner">
          <Stack direction="row" spacing={1.25} alignItems="center">
            <Box className="brand-mark">
              <LocalPizzaRoundedIcon />
            </Box>
            <Typography className="brand-name">forno</Typography>
            <Box className="brand-divider" />
            <Typography className="brand-caption">GUIA DE PIZZARIAS</Typography>
          </Stack>
          <Stack direction="row" spacing={1} alignItems="center">
            <Chip
              label={isVisitor ? "VISITANTE" : isAdmin ? "ADMINISTRADOR" : "VISUALIZAÇÃO"}
              size="small"
              className="topbar-chip"
            />
            <Typography className="signed-in-name">{account.nome}</Typography>
            {!isVisitor && (
              <Button
                size="small"
                color="inherit"
                startIcon={
                  <Avatar
                    className="topbar-profile-avatar"
                    src={account.foto_perfil_url ? `/api${account.foto_perfil_url}` : undefined}
                  >
                    {account.nome[0]?.toUpperCase()}
                  </Avatar>
                }
                onClick={() => setProfileOpen(true)}
              >
                Perfil
              </Button>
            )}
            <IconButton aria-label="Sair da conta" onClick={logout} size="small">
              <LogoutRoundedIcon fontSize="small" />
            </IconButton>
          </Stack>
        </Container>
      </Box>

      <Container maxWidth="lg" className="page-content">
        <Box className="section-navigation">
          <Button
            variant={activeSection === "pizzarias" ? "contained" : "text"}
            startIcon={<LocalPizzaRoundedIcon />}
            onClick={() => {
              setActiveSection("pizzarias");
              setSelectedListId(null);
              setSelectedPublicListId(null);
            }}
          >
            Pizzarias
          </Button>
          {!isVisitor && (
            <Button
              variant={activeSection === "listas" && !selectedListId ? "contained" : "text"}
              startIcon={<ListAltRoundedIcon />}
              onClick={() => {
                setActiveSection("listas");
                setSelectedListId(null);
                setSelectedPublicListId(null);
              }}
            >
              Minhas listas
            </Button>
          )}
          <Button
            variant={activeSection === "novidades" && !selectedPublicListId ? "contained" : "text"}
            startIcon={<FavoriteRoundedIcon />}
            onClick={() => {
              setActiveSection("novidades");
              setSelectedListId(null);
              setSelectedPublicListId(null);
            }}
          >
            Novidades
          </Button>
          {!isVisitor && (
            <Button
              className="favorite-shortcut"
              startIcon={<FavoriteRoundedIcon />}
              onClick={openFavoriteList}
            >
              Favoritos
            </Button>
          )}
          {isAdmin && (
            <Button
              variant={activeSection === "logs" ? "contained" : "text"}
              startIcon={<HistoryRoundedIcon />}
              onClick={loadLogs}
            >
              Registros
            </Button>
          )}
        </Box>

        <Box className="list-toolbar">
          <Box>
            <Typography className="section-title" variant="h2">
              {activeSection === "logs"
                ? "Registros de alterações"
                : activeSection === "pizzarias"
                ? "Pizzarias"
                : activeSection === "novidades"
                  ? selectedList?.nome ?? "Novidades"
                  : selectedList?.nome ?? "Suas listas"}
            </Typography>
            <Typography className="section-subtitle">
              {activeSection === "logs"
                ? "Histórico administrativo. Dados de contas e senhas são omitidos."
                : activeSection === "pizzarias"
                ? `${pizzarias.length} ${pizzarias.length === 1 ? "lugar para descobrir" : "lugares para descobrir"}`
                : activeSection === "novidades"
                  ? selectedList
                    ? `${selectedList.pizzarias.length} pizzarias · lista pública de ${selectedList.autor}`
                    : "Listas públicas compartilhadas pela comunidade"
                : selectedList
                  ? `${selectedList.pizzarias.length} ${selectedList.pizzarias.length === 1 ? "pizzaria salva" : "pizzarias salvas"}`
                  : "Organize seus lugares favoritos"}
            </Typography>
          </Box>
          <Stack className="toolbar-actions" direction="row" spacing={1.25}>
            {(activeSection === "pizzarias" || selectedList) && (
              <>
                {selectedList && (
                  <Button
                    color="inherit"
                    startIcon={<ArrowBackRoundedIcon />}
                    onClick={() => {
                      if (activeSection === "novidades") setSelectedPublicListId(null);
                      else setSelectedListId(null);
                    }}
                  >
                    {activeSection === "novidades" ? "Novidades" : "Minhas listas"}
                  </Button>
                )}
                <TextField
                  className="search-field"
                  size="small"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Nome, bairro, preço ou dia..."
                  inputProps={{ "aria-label": "Buscar por nome, bairro, preço ou dia de funcionamento" }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchRoundedIcon fontSize="small" />
                      </InputAdornment>
                    ),
                  }}
                />
                <Button
                  variant={filtersOpen || activeFilterCount > 0 ? "outlined" : "text"}
                  startIcon={<FilterListRoundedIcon />}
                  onClick={() => setFiltersOpen((open) => !open)}
                  aria-expanded={filtersOpen}
                >
                  Filtros{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
                </Button>
              </>
            )}
            {activeSection === "pizzarias" && isAdmin && (
              <Button
                variant="contained"
                color="primary"
                startIcon={<AddRoundedIcon />}
                onClick={openCreate}
              >
                Nova pizzaria
              </Button>
            )}
            {!isVisitor && activeSection === "listas" && !selectedOwnedList && (
              <Button
                variant="contained"
                startIcon={<AddRoundedIcon />}
                onClick={() => {
                  setEditingList(null);
                  setListDialogOpen(true);
                }}
              >
                Criar lista
              </Button>
            )}
          </Stack>
        </Box>

        {filtersOpen && (activeSection === "pizzarias" || selectedList) && (
          <Box className="search-filters">
            <Box className="filter-group">
              <Typography className="filter-label">Dias de funcionamento</Typography>
              <Stack direction="row" flexWrap="wrap" gap={0.75}>
                {WORKING_DAYS.map((day) => {
                  const active = selectedDays.includes(day);
                  return (
                    <Chip
                      key={day}
                      label={day}
                      clickable
                      color={active ? "primary" : "default"}
                      variant={active ? "filled" : "outlined"}
                      onClick={() =>
                        setSelectedDays((current) =>
                          active
                            ? current.filter((value) => value !== day)
                            : [...current, day],
                        )
                      }
                      aria-pressed={active}
                    />
                  );
                })}
              </Stack>
            </Box>
            <TextField
              className="open-time-filter"
              label="Aberta às"
              type="time"
              size="small"
              value={openAtTime}
              onChange={(event) => setOpenAtTime(event.target.value)}
              InputLabelProps={{ shrink: true }}
              helperText="Combina com os dias selecionados"
            />
            {activeFilterCount > 0 && (
              <Button
                color="inherit"
                onClick={() => {
                  setSelectedDays([]);
                  setOpenAtTime("");
                }}
              >
                Limpar filtros
              </Button>
            )}
          </Box>
        )}

        {activeSection === "logs" ? (
          logsLoading ? (
            <Box className="state-panel">
              <CircularProgress size={30} />
              <Typography color="text.secondary">Carregando registros...</Typography>
            </Box>
          ) : logsError ? (
            <Alert severity="error" action={
              <Button color="inherit" size="small" onClick={loadLogs}>
                Tentar novamente
              </Button>
            }>
              Não foi possível carregar os registros: {logsError}
            </Alert>
          ) : logs.length ? (
            <Stack spacing={1.5}>
              {logs.map((log) => (
                <Card key={log.id}>
                  <CardContent>
                    <Stack spacing={1}>
                      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                        <Chip size="small" label={log.acao} />
                        <Typography fontWeight={600}>{log.entidade}</Typography>
                        <Typography color="text.secondary">
                          Registro {log.registro_id ?? "novo"}
                        </Typography>
                        <Typography color="text.secondary" sx={{ ml: "auto !important" }}>
                          {new Date(log.criado_em).toLocaleString("pt-BR")}
                        </Typography>
                      </Stack>
                      {Object.entries(log.alteracoes).map(([campo, valor]) => (
                        <Typography key={campo} variant="body2" sx={{ overflowWrap: "anywhere" }}>
                          <strong>{campo}:</strong>{" "}
                          {valor && typeof valor === "object" && "antes" in valor && "depois" in valor
                            ? `${JSON.stringify(valor.antes)} → ${JSON.stringify(valor.depois)}`
                            : JSON.stringify(valor)}
                        </Typography>
                      ))}
                    </Stack>
                  </CardContent>
                </Card>
              ))}
            </Stack>
          ) : (
            <Box className="empty-state">
              <Avatar className="empty-avatar">
                <HistoryRoundedIcon />
              </Avatar>
              <Typography className="empty-title" variant="h3">
                Nenhuma alteração registrada
              </Typography>
              <Typography className="empty-description">
                Novas inclusões, edições e exclusões aparecerão aqui.
              </Typography>
            </Box>
          )
        ) : activeSection === "novidades" && !selectedPublicListId ? (
          publicListsLoading ? (
            <Box className="state-panel">
              <CircularProgress size={30} />
              <Typography color="text.secondary">Carregando novidades...</Typography>
            </Box>
          ) : publicLists.length ? (
            <Box className="user-list-grid">
              {publicLists.map((lista) => (
                <ListaCard
                  key={lista.id}
                  lista={lista}
                  readOnly
                  canRate={!isVisitor && lista.autor !== account.nome}
                  ratingBusy={ratingListId === lista.id}
                  onRate={ratePublicList}
                  onOpen={(item) => setSelectedPublicListId(item.id)}
                />
              ))}
            </Box>
          ) : (
            <Box className="empty-state">
              <Avatar className="empty-avatar">
                <ListAltRoundedIcon />
              </Avatar>
              <Typography className="empty-title" variant="h3">
                Ainda não há listas públicas
              </Typography>
              <Typography className="empty-description">
                Listas compartilhadas pela comunidade aparecerão aqui.
              </Typography>
            </Box>
          )
        ) : activeSection === "listas" && !selectedListId ? (
          listasLoading ? (
            <Box className="state-panel">
              <CircularProgress size={30} />
              <Typography color="text.secondary">Carregando listas...</Typography>
            </Box>
          ) : (
            <Box className="user-list-grid">
              {listas.map((lista) => (
                <ListaCard
                  key={lista.id}
                  lista={lista}
                  onOpen={(item) => {
                    setActiveSection("listas");
                    setSelectedListId(item.id);
                  }}
                  onEdit={(item) => {
                    setEditingList(item);
                    setListDialogOpen(true);
                  }}
                  onDelete={setListToDelete}
                />
              ))}
            </Box>
          )
        ) : loading ||
          (activeSection === "listas" && listasLoading) ||
          (activeSection === "novidades" && publicListsLoading) ? (
          <Box className="state-panel">
            <CircularProgress size={30} />
            <Typography color="text.secondary">Carregando lugares...</Typography>
          </Box>
        ) : loadError ? (
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" onClick={loadPizzarias}>
                Tentar novamente
              </Button>
            }
          >
            Não foi possível carregar as pizzarias: {loadError}
          </Alert>
        ) : visiblePizzarias.length === 0 ? (
          <Box className="empty-state">
            <Avatar className="empty-avatar">
              {selectedList?.favoritos ? <FavoriteRoundedIcon /> : <LocalPizzaRoundedIcon />}
            </Avatar>
            <Typography className="empty-title" variant="h3">
              {search
                ? "Nenhum resultado por aqui"
                : selectedList
                  ? selectedList.favoritos
                    ? "Seus favoritos aparecem aqui"
                    : "Esta lista ainda está vazia"
                  : "Seu guia começa aqui"}
            </Typography>
            <Typography className="empty-description">
              {search
                ? "Tente buscar por outro nome, bairro ou rua."
                : selectedList
                  ? "Adicione pizzarias usando o ícone de lista nos cartões."
                  : "Cadastre sua primeira pizzaria e guarde aquele lugar especial."}
            </Typography>
            {!search && activeSection === "pizzarias" && isAdmin && (
              <Button
                variant="contained"
                startIcon={<AddRoundedIcon />}
                onClick={openCreate}
                sx={{ mt: 2.5 }}
              >
                Cadastrar pizzaria
              </Button>
            )}
          </Box>
        ) : (
          <Box className="pizzeria-grid">
            {visiblePizzarias.map((pizzaria) => (
              <PizzariaCard
                key={pizzaria.id}
                pizzaria={pizzaria}
                canManage={isAdmin}
                isFavorite={Boolean(favoriteList?.pizzarias.some((item) => item.id === pizzaria.id))}
                onFavorite={!isVisitor ? toggleFavorite : undefined}
                onAddToList={!isVisitor ? setListPickerPizzeria : undefined}
                onRemoveFromList={
                  activeSection === "listas" && selectedOwnedList
                    ? removeFromSelectedList
                    : undefined
                }
                onEdit={openEdit}
                onDelete={setDeleting}
                onDetails={setDetailsPizzaria}
              />
            ))}
          </Box>
        )}

        <Box className="page-footer">
          <span>Feito com carinho — e uma boa dose de dor de cabeça.</span>
          <span>FORNO · GUIA LOCAL</span>
        </Box>
      </Container>

      <PizzariaDialog
        open={formOpen}
        pizzaria={selected}
        busy={busy}
        onClose={() => setFormOpen(false)}
        onSave={savePizzaria}
      />
      <PizzariaDetailsDialog
        pizzaria={detailsPizzaria}
        open={Boolean(detailsPizzaria)}
        isAdmin={isAdmin}
        canComment={!isVisitor}
        onPizzariaUpdated={() => detailsPizzaria && refreshPizzaria(detailsPizzaria.id)}
        onClose={() => setDetailsPizzaria(null)}
      />
      {!isVisitor && (
        <ProfileDialog
          open={profileOpen}
          account={account}
          favoriteList={favoriteList}
          onClose={() => setProfileOpen(false)}
          onAccountUpdated={setAccount}
          onSelectPizzeria={(pizzaria) => {
            setProfileOpen(false);
            setDetailsPizzaria(pizzaria);
          }}
        />
      )}
      {!isVisitor && <ListaDialog
        open={listDialogOpen}
        lista={editingList}
        busy={listBusy}
        onClose={() => {
          setListDialogOpen(false);
          setEditingList(null);
        }}
        onSave={saveLista}
      />}
      {!isVisitor && <ListaPickerDialog
        pizzaria={listPickerPizzeria}
        listas={listas}
        busy={listBusy}
        onToggle={toggleListMembership}
        onClose={() => setListPickerPizzeria(null)}
      />}

      {!isVisitor && <Dialog
        open={Boolean(listToDelete)}
        onClose={() => !listBusy && setListToDelete(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle className="confirm-title">Excluir lista?</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary">
            {listToDelete
              ? `A lista “${listToDelete.nome}” será excluída. As pizzarias não serão apagadas.`
              : ""}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setListToDelete(null)} disabled={listBusy} color="inherit">
            Cancelar
          </Button>
          <Button onClick={deleteLista} disabled={listBusy} color="error" variant="contained">
            {listBusy ? <CircularProgress size={16} color="inherit" /> : "Excluir lista"}
          </Button>
        </DialogActions>
      </Dialog>}

      <Dialog
        open={Boolean(deleting)}
        onClose={() => !busy && setDeleting(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle className="confirm-title">Remover pizzaria?</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary">
            {deleting
              ? `“${deleting.nome}” será removida do seu guia. Esta ação não pode ser desfeita.`
              : ""}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setDeleting(null)} disabled={busy} color="inherit">
            Cancelar
          </Button>
          <Button
            onClick={confirmDelete}
            disabled={busy}
            color="error"
            variant="contained"
            startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <DeleteOutlineRoundedIcon />}
          >
            Remover
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={Boolean(notice.message)}
        autoHideDuration={4500}
        onClose={() => setNotice((current) => ({ ...current, message: "" }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          severity={notice.severity}
          variant="filled"
          onClose={() => setNotice((current) => ({ ...current, message: "" }))}
        >
          {notice.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
