import { useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import LocationOnOutlinedIcon from "@mui/icons-material/LocationOnOutlined";
import LocalOfferOutlinedIcon from "@mui/icons-material/LocalOfferOutlined";

const days = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

const emptyForm = {
  nome: "",
  bairro: "",
  rua: "",
  telefone: "",
  latitude: "",
  longitude: "",
  descricao: "",
  preco_medio: "",
  desconto_percentual: "",
  horarios: [],
  promocoes: [],
};

function formatPrice(price) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(price);
}

export function PizzariaDialog({ open, pizzaria, busy, onClose, onSave }) {
  const [form, setForm] = useState(emptyForm);
  const [files, setFiles] = useState([]);
  const [profileFile, setProfileFile] = useState(null);
  const [removeProfileImage, setRemoveProfileImage] = useState(false);
  const [removeImageIds, setRemoveImageIds] = useState([]);
  const [error, setError] = useState("");
  const profilePreviewUrl = useMemo(
    () => (profileFile ? URL.createObjectURL(profileFile) : null),
    [profileFile],
  );

  useEffect(
    () => () => {
      if (profilePreviewUrl) URL.revokeObjectURL(profilePreviewUrl);
    },
    [profilePreviewUrl],
  );

  useEffect(() => {
    if (!open) return;
    setError("");
    setFiles([]);
    setProfileFile(null);
    setRemoveProfileImage(false);
    setRemoveImageIds([]);
    setForm(
      pizzaria
        ? {
            nome: pizzaria.nome,
            bairro: pizzaria.bairro,
            rua: pizzaria.rua,
            telefone: pizzaria.telefone,
            latitude: pizzaria.coordenada?.latitude ?? "",
            longitude: pizzaria.coordenada?.longitude ?? "",
            descricao: pizzaria.descricao ?? "",
            preco_medio: pizzaria.preco_medio ?? "",
            desconto_percentual: pizzaria.desconto_percentual ?? "",
            horarios: pizzaria.horarios ?? [],
            promocoes: pizzaria.promocoes ?? [],
          }
        : emptyForm,
    );
  }, [open, pizzaria]);

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  function toggleDay(day) {
    setForm((current) => {
      const currentDay = current.horarios.find((item) => item.dia === day);
      return {
        ...current,
        horarios: currentDay
          ? current.horarios.filter((item) => item.dia !== day)
          : [...current.horarios, { dia: day, abre: "18:00", fecha: "23:00" }],
      };
    });
  }

  function updateSchedule(day, field, value) {
    setForm((current) => ({
      ...current,
      horarios: current.horarios.map((item) =>
        item.dia === day ? { ...item, [field]: value } : item,
      ),
    }));
  }

  function togglePromotionDay(day) {
    setForm((current) => {
      const selected = current.promocoes.some((item) => item.dia === day);
      return {
        ...current,
        promocoes: selected
          ? current.promocoes.filter((item) => item.dia !== day)
          : [...current.promocoes, { dia: day, descricao: "" }],
      };
    });
  }

  function updatePromotion(day, descricao) {
    setForm((current) => ({
      ...current,
      promocoes: current.promocoes.map((item) =>
        item.dia === day ? { ...item, descricao } : item,
      ),
    }));
  }

  function submit(event) {
    event.preventDefault();
    setError("");
    const hasLatitude = form.latitude.trim() !== "";
    const hasLongitude = form.longitude.trim() !== "";

    if (form.horarios.length === 0) {
      setError("Selecione ao menos um dia e informe o horário de funcionamento.");
      return;
    }
    if (form.horarios.some((item) => item.abre === item.fecha)) {
      setError("O horário de abertura e fechamento de cada dia não pode ser igual.");
      return;
    }
    if (hasLatitude !== hasLongitude) {
      setError("Preencha latitude e longitude juntas ou deixe as duas em branco.");
      return;
    }

    let coordenada = null;
    if (hasLatitude) {
      const latitude = Number(form.latitude);
      const longitude = Number(form.longitude);
      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        setError("Confira as coordenadas: latitude vai de -90 a 90 e longitude de -180 a 180.");
        return;
      }
      coordenada = { latitude, longitude };
    }

    const preco = form.preco_medio === "" ? null : Number(form.preco_medio);
    if (preco !== null && (!Number.isFinite(preco) || preco <= 0)) {
      setError("O preço médio deve ser maior que zero.");
      return;
    }
    const desconto =
      form.desconto_percentual === "" ? null : Number(form.desconto_percentual);
    if (
      desconto !== null &&
      (!Number.isFinite(desconto) || desconto <= 0 || desconto > 100)
    ) {
      setError("O desconto deve ser maior que 0% e no máximo 100%.");
      return;
    }
    if (desconto !== null && preco === null) {
      setError("Informe o preço médio para aplicar um desconto.");
      return;
    }

    onSave(
      {
        nome: form.nome.trim(),
        bairro: form.bairro.trim(),
        rua: form.rua.trim(),
        telefone: form.telefone.trim(),
        horarios: days
          .map((day) => form.horarios.find((item) => item.dia === day))
          .filter(Boolean),
        promocoes: days
          .map((day) => form.promocoes.find((item) => item.dia === day))
          .filter(Boolean)
          .map((item) => ({ ...item, descricao: item.descricao.trim() })),
        descricao: form.descricao.trim() || null,
        preco_medio: preco === null ? null : form.preco_medio,
        desconto_percentual: desconto,
        coordenada,
      },
      profileFile,
      files,
      removeImageIds,
      Boolean(removeProfileImage && pizzaria?.foto_perfil && !profileFile),
    );
  }

  const existingImages = (pizzaria?.imagens ?? []).filter(
    (image) => !removeImageIds.includes(image.id),
  );
  const imageSlots = Math.max(0, 8 - existingImages.length - files.length);
  const currentProfile = removeProfileImage ? null : pizzaria?.foto_perfil;
  const precoPromocional =
    form.preco_medio !== "" &&
    form.desconto_percentual !== "" &&
    Number(form.preco_medio) > 0 &&
    Number(form.desconto_percentual) > 0 &&
    Number(form.desconto_percentual) <= 100
      ? Math.round(
          Number(form.preco_medio) *
            (1 - Number(form.desconto_percentual) / 100) *
            100,
        ) / 100
      : null;

  return (
    <Dialog
      open={open}
      onClose={() => !busy && onClose()}
      maxWidth="sm"
      fullWidth
      PaperProps={{ className: "form-dialog" }}
    >
      <Box component="form" onSubmit={submit}>
        <DialogTitle className="form-dialog-title">
          <Box>
            <Typography className="eyebrow">SEU GUIA LOCAL</Typography>
            <Typography variant="h2" className="form-heading">
              {pizzaria ? "Editar pizzaria" : "Novo lugar favorito"}
            </Typography>
          </Box>
          <IconButton aria-label="Fechar" onClick={onClose} disabled={busy}>
            <CloseRoundedIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent className="form-dialog-content">
          {error && (
            <Typography className="form-error" role="alert">
              {error}
            </Typography>
          )}
          <Stack spacing={2}>
            <TextField
              name="nome"
              label="Nome da pizzaria"
              value={form.nome}
              onChange={updateField}
              required
              inputProps={{ maxLength: 150 }}
              autoFocus
            />
            <Box className="form-two-columns">
              <TextField
                name="bairro"
                label="Bairro"
                value={form.bairro}
                onChange={updateField}
                required
                inputProps={{ maxLength: 120 }}
              />
              <TextField
                name="telefone"
                label="Telefone"
                value={form.telefone}
                onChange={updateField}
                required
                inputProps={{ maxLength: 30 }}
              />
            </Box>
            <TextField
              name="rua"
              label="Rua e número"
              value={form.rua}
              onChange={updateField}
              required
              inputProps={{ maxLength: 200 }}
            />

            <Box className="coordinate-section">
              <Stack direction="row" spacing={1} alignItems="center">
                <Typography className="coordinate-title">
                  Horário de funcionamento
                </Typography>
                <Typography className="optional-label">POR DIA</Typography>
              </Stack>
              <Typography className="coordinate-hint">
                Selecione os dias e defina a abertura e o fechamento.
              </Typography>
              <Stack className="day-selector" direction="row" flexWrap="wrap" gap={0.75}>
                {days.map((day) => {
                  const selected = form.horarios.some((item) => item.dia === day);
                  return (
                    <Chip
                      key={day}
                      label={day}
                      clickable
                      color={selected ? "primary" : "default"}
                      variant={selected ? "filled" : "outlined"}
                      onClick={() => toggleDay(day)}
                      aria-pressed={selected}
                    />
                  );
                })}
              </Stack>
              {days.map((day) => {
                const schedule = form.horarios.find((item) => item.dia === day);
                if (!schedule) return null;
                return (
                  <Box className="schedule-row" key={day}>
                    <Typography className="schedule-day">{day}</Typography>
                    <TextField
                      label="Abre"
                      type="time"
                      size="small"
                      value={schedule.abre}
                      onChange={(event) => updateSchedule(day, "abre", event.target.value)}
                      InputLabelProps={{ shrink: true }}
                    />
                    <Typography className="schedule-separator">até</Typography>
                    <TextField
                      label="Fecha"
                      type="time"
                      size="small"
                      value={schedule.fecha}
                      onChange={(event) => updateSchedule(day, "fecha", event.target.value)}
                      InputLabelProps={{ shrink: true }}
                    />
                  </Box>
                );
              })}
            </Box>

            <Box className="coordinate-section">
              <Stack direction="row" spacing={1} alignItems="center">
                <LocalOfferOutlinedIcon color="primary" fontSize="small" />
                <Typography className="coordinate-title">Promoções</Typography>
                <Typography className="optional-label">POR DIA · OPCIONAL</Typography>
              </Stack>
              <Typography className="coordinate-hint">
                Escolha os dias e descreva a promoção que ficará visível para todos.
              </Typography>
              <Stack className="day-selector" direction="row" flexWrap="wrap" gap={0.75}>
                {days.map((day) => {
                  const selected = form.promocoes.some((item) => item.dia === day);
                  return (
                    <Chip
                      key={day}
                      label={day}
                      clickable
                      color={selected ? "primary" : "default"}
                      variant={selected ? "filled" : "outlined"}
                      onClick={() => togglePromotionDay(day)}
                      aria-pressed={selected}
                    />
                  );
                })}
              </Stack>
              <Stack spacing={1.25} sx={{ mt: 1.5 }}>
                {days.map((day) => {
                  const promotion = form.promocoes.find((item) => item.dia === day);
                  if (!promotion) return null;
                  return (
                    <TextField
                      key={day}
                      label={`Promoção de ${day}`}
                      value={promotion.descricao}
                      onChange={(event) => updatePromotion(day, event.target.value)}
                      required
                      fullWidth
                      inputProps={{ maxLength: 300 }}
                    />
                  );
                })}
              </Stack>
            </Box>

            <Box className="coordinate-section">
              <Stack direction="row" spacing={1} alignItems="center">
                <Typography className="coordinate-title">Informações da pizzaria</Typography>
                <Typography className="optional-label">OPCIONAL</Typography>
              </Stack>
              <Typography className="coordinate-hint">
                O preço médio e a descrição ficam visíveis no guia.
              </Typography>
              <TextField
                name="preco_medio"
                label="Preço médio por pessoa (R$)"
                type="number"
                value={form.preco_medio}
                onChange={updateField}
                inputProps={{ step: "0.01", min: "0.01", max: "100000" }}
                sx={{ mt: 1.5 }}
              />
              <TextField
                name="desconto_percentual"
                label="Desconto promocional (%)"
                type="number"
                value={form.desconto_percentual}
                onChange={updateField}
                inputProps={{ step: "0.01", min: "0.01", max: "100" }}
                helperText="Opcional. O preço promocional será calculado automaticamente."
                sx={{ mt: 1.5 }}
              />
              {precoPromocional !== null && (
                <Typography color="error" sx={{ mt: 1 }}>
                  Preço com desconto: {formatPrice(precoPromocional)}
                </Typography>
              )}
              <TextField
                name="descricao"
                label="Descrição"
                value={form.descricao}
                onChange={updateField}
                multiline
                minRows={2}
                inputProps={{ maxLength: 2000 }}
                sx={{ mt: 1.5 }}
              />
            </Box>

            <Box className="coordinate-section">
              <Stack direction="row" spacing={1} alignItems="center">
                <LocationOnOutlinedIcon color="primary" fontSize="small" />
                <Typography className="coordinate-title">Localização</Typography>
                <Typography className="optional-label">OPCIONAL</Typography>
              </Stack>
              <Box className="form-two-columns" sx={{ mt: 1.5 }}>
                <TextField
                  name="latitude"
                  label="Latitude"
                  type="number"
                  value={form.latitude}
                  onChange={updateField}
                  inputProps={{ step: "any", min: -90, max: 90 }}
                />
                <TextField
                  name="longitude"
                  label="Longitude"
                  type="number"
                  value={form.longitude}
                  onChange={updateField}
                  inputProps={{ step: "any", min: -180, max: 180 }}
                />
              </Box>
            </Box>

            <Box className="coordinate-section">
              <Stack direction="row" spacing={1} alignItems="center">
                <ImageOutlinedIcon color="primary" fontSize="small" />
                <Typography className="coordinate-title">Foto de perfil</Typography>
                <Typography className="optional-label">OPCIONAL · 5 MB</Typography>
              </Stack>
              {currentProfile && !profileFile && (
                <Box className="profile-image-preview">
                  <img
                    src={`/api${currentProfile.url}`}
                    alt="Foto de perfil atual da pizzaria"
                  />
                  <Button
                    size="small"
                    color="error"
                    startIcon={<DeleteOutlineRoundedIcon />}
                    onClick={() => setRemoveProfileImage(true)}
                  >
                    Remover foto
                  </Button>
                </Box>
              )}
              {profileFile && (
                <Box className="profile-image-preview">
                  <img
                    src={profilePreviewUrl}
                    alt="Prévia da nova foto de perfil"
                  />
                  <Button
                    size="small"
                    color="inherit"
                    onClick={() => setProfileFile(null)}
                  >
                    Cancelar troca
                  </Button>
                </Box>
              )}
              <Button
                className="image-select-button"
                component="label"
                variant="outlined"
                startIcon={<ImageOutlinedIcon />}
                disabled={busy}
                sx={{ mt: 1.5 }}
              >
                Escolher foto de perfil
                <input
                  hidden
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => {
                    const selectedFile = event.target.files?.[0];
                    if (selectedFile) {
                      if (
                        !["image/jpeg", "image/png", "image/webp"].includes(selectedFile.type) ||
                        selectedFile.size > 5 * 1024 * 1024
                      ) {
                        setError("Escolha uma imagem JPG, PNG ou WebP de até 5 MB.");
                      } else {
                        setError("");
                        setRemoveProfileImage(false);
                        setProfileFile(selectedFile);
                      }
                    }
                    event.target.value = "";
                  }}
                />
              </Button>
              <Typography className="coordinate-hint">
                Identifica a pizzaria no cartão. JPG, PNG ou WebP.
              </Typography>
            </Box>

            <Box className="coordinate-section">
              <Stack direction="row" spacing={1} alignItems="center">
                <ImageOutlinedIcon color="primary" fontSize="small" />
                <Typography className="coordinate-title">Fotos da galeria</Typography>
                <Typography className="optional-label">ATÉ 8 · 5 MB CADA</Typography>
              </Stack>
              {existingImages.length > 0 && (
                <Box className="image-management-grid">
                  {existingImages.map((image) => (
                    <Box className="image-management-item" key={image.id}>
                      <img src={`/api${image.url}`} alt="Foto da galeria" />
                      <IconButton
                        aria-label="Remover foto da galeria"
                        size="small"
                        disabled={busy}
                        onClick={() =>
                          setRemoveImageIds((current) => [...current, image.id])
                        }
                      >
                        <DeleteOutlineRoundedIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  ))}
                </Box>
              )}
              <Button
                className="image-select-button"
                component="label"
                variant="outlined"
                startIcon={<ImageOutlinedIcon />}
                disabled={busy || imageSlots === 0}
                sx={{ mt: 1.5 }}
              >
                Adicionar fotos à galeria
                <input
                  hidden
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={(event) => {
                    const selectedFiles = Array.from(event.target.files ?? []);
                    const invalidFile = selectedFiles.find(
                      (file) =>
                        !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
                        file.size > 5 * 1024 * 1024,
                    );
                    if (invalidFile) {
                      setError("Escolha imagens JPG, PNG ou WebP de até 5 MB cada.");
                      event.target.value = "";
                      return;
                    }
                    setError("");
                    setFiles((current) =>
                      [...current, ...selectedFiles].slice(
                        0,
                        8 - existingImages.length,
                      ),
                    );
                    event.target.value = "";
                  }}
                />
              </Button>
              {files.length > 0 && (
                <Stack direction="row" flexWrap="wrap" gap={0.75} sx={{ mt: 1 }}>
                  {files.map((file, index) => (
                    <Chip
                      key={`${file.name}-${index}`}
                      label={file.name}
                      size="small"
                      onDelete={() =>
                        setFiles((current) => current.filter((_, i) => i !== index))
                      }
                    />
                  ))}
                </Stack>
              )}
              <Typography className="coordinate-hint">
                As fotos da galeria não substituem a foto de perfil.
              </Typography>
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions className="form-dialog-actions">
          <Button color="inherit" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            type="submit"
            disabled={busy}
            startIcon={busy ? <CircularProgress size={16} color="inherit" /> : null}
          >
            {pizzaria ? "Salvar alterações" : "Cadastrar pizzaria"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
