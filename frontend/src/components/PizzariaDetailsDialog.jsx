import { useEffect, useState } from "react";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  Paper,
  Rating,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import ForumOutlinedIcon from "@mui/icons-material/ForumOutlined";
import GavelOutlinedIcon from "@mui/icons-material/GavelOutlined";
import MapOutlinedIcon from "@mui/icons-material/MapOutlined";
import LocalOfferOutlinedIcon from "@mui/icons-material/LocalOfferOutlined";
import { request } from "../api.js";
import { PizzariaPreco } from "./PizzariaPreco.jsx";

const WEEK = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

export function PizzariaDetailsDialog({
  pizzaria,
  open,
  onClose,
  onPizzariaUpdated = async () => {},
  isAdmin = false,
  canComment = true,
}) {
  const [comments, setComments] = useState([]);
  const [comment, setComment] = useState("");
  const [nota, setNota] = useState(null);
  const [isPublic, setIsPublic] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [moderating, setModerating] = useState(null);
  const [moderationReason, setModerationReason] = useState("");
  const [moderationError, setModerationError] = useState("");
  const [viewingProfile, setViewingProfile] = useState(null);

  async function loadComments() {
    if (!pizzaria) return;
    setLoading(true);
    setError("");
    try {
      setComments(
        await request(`/api/pizzarias/${pizzaria.id}/comentarios`),
      );
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setComments([]);
    setComment("");
    setNota(null);
    setIsPublic(true);
    setEditingId(null);
    setModerating(null);
    setModerationReason("");
    setModerationError("");
    setViewingProfile(null);
    if (open && canComment) loadComments();
  }, [open, pizzaria?.id, canComment]);

  useEffect(() => {
    if (!editingId) {
      setIsPublic(!comments.some((item) => item.publico && item.meu));
    }
  }, [comments, editingId]);

  async function submitComment(event) {
    event.preventDefault();
    const body = { conteudo: comment.trim(), publico: isPublic, nota };
    if (!body.conteudo) return;
    setSaving(true);
    setError("");
    try {
      if (editingId) {
        await request(
          `/api/pizzarias/${pizzaria.id}/comentarios/${editingId}`,
          { method: "PATCH", body: JSON.stringify(body) },
        );
      } else {
        await request(`/api/pizzarias/${pizzaria.id}/comentarios`, {
          method: "POST",
          body: JSON.stringify(body),
        });
      }
      setComment("");
      setNota(null);
      setEditingId(null);
      setIsPublic(true);
      await loadComments();
      await onPizzariaUpdated();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  function startEditing(item) {
    setEditingId(item.id);
    setComment(item.conteudo);
    setNota(item.nota ?? null);
    setIsPublic(item.publico);
  }

  async function deleteComment(item) {
    setSaving(true);
    setError("");
    try {
      await request(
        `/api/pizzarias/${pizzaria.id}/comentarios/${item.id}`,
        { method: "DELETE" },
      );
      await loadComments();
      await onPizzariaUpdated();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  async function moderateComment(event) {
    event.preventDefault();
    const motivo = moderationReason.trim();
    if (!moderating || motivo.length < 3) {
      setError("Informe um motivo com ao menos 3 caracteres.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await request(
        `/api/pizzarias/${pizzaria.id}/comentarios/${moderating.id}/moderacao/remover`,
        { method: "POST", body: JSON.stringify({ motivo }) },
      );
      setModerating(null);
      setModerationReason("");
      setModerationError("");
      await loadComments();
      await onPizzariaUpdated();
    } catch (requestError) {
      setModerationError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  const hours = [...(pizzaria?.horarios ?? [])].sort(
    (a, b) => WEEK.indexOf(a.dia) - WEEK.indexOf(b.dia),
  );
  const publicComments = comments.filter((item) => item.publico);
  const privateComments = comments.filter((item) => !item.publico);
  const hasOwnPublicComment = publicComments.some((item) => item.meu);
  const canChangeCommentVisibility =
    !hasOwnPublicComment ||
    (editingId != null && publicComments.some((item) => item.id === editingId));

  function renderComment(item) {
    return (
      <Paper className="comment-card" key={item.id} elevation={0}>
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="flex-start"
          spacing={1}
        >
          <Button
            className="comment-profile-button"
            onClick={() => setViewingProfile(item)}
            aria-label={`Ver perfil de ${item.autor}`}
            sx={{
              p: 0,
              minWidth: 0,
              color: "inherit",
              textAlign: "left",
              textTransform: "none",
              justifyContent: "flex-start",
            }}
          >
            <Avatar
              src={item.autor_foto_url ? `/api${item.autor_foto_url}` : undefined}
              alt=""
              sx={{ width: 36, height: 36, mr: 1 }}
            >
              {item.autor?.[0]?.toUpperCase()}
            </Avatar>
            <Box>
              <Typography className="comment-author">{item.autor}</Typography>
              <Typography className="comment-visibility">
                {item.publico ? "Público" : "Privado · só você"}
              </Typography>
            </Box>
          </Button>
          {item.meu &&
            !item.removido &&
            !(isAdmin && item.publico) && (
              <Stack direction="row" spacing={0}>
                <IconButton
                  aria-label="Editar comentário"
                  size="small"
                  onClick={() => startEditing(item)}
                  disabled={saving}
                >
                  <EditOutlinedIcon fontSize="small" />
                </IconButton>
                <IconButton
                  aria-label="Excluir comentário"
                  size="small"
                  onClick={() => deleteComment(item)}
                  disabled={saving}
                >
                  <DeleteOutlineRoundedIcon fontSize="small" />
                </IconButton>
              </Stack>
            )}
          {isAdmin && item.publico && !item.removido && (
            <IconButton
              aria-label="Remover comentário público"
              size="small"
              color="error"
              onClick={() => {
                setModerating(item);
                setModerationReason("");
                setModerationError("");
              }}
              disabled={saving}
            >
              <GavelOutlinedIcon fontSize="small" />
            </IconButton>
          )}
        </Stack>
        <Typography className="comment-content">{item.conteudo}</Typography>
        {item.nota != null && (
          <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mt: 0.75 }}>
            <Rating value={item.nota} readOnly size="small" />
            <Typography className="pizzeria-rating-caption">{item.nota}/5</Typography>
          </Stack>
        )}
        {item.removido && (
          <Alert severity="warning" className="moderated-comment">
            Comentário removido pela administração.
            {item.motivo_remocao && (
              <Typography component="span" sx={{ display: "block", mt: 0.5 }}>
                Motivo: {item.motivo_remocao}
              </Typography>
            )}
          </Alert>
        )}
      </Paper>
    );
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      {pizzaria && (
        <>
          <DialogTitle className="details-dialog-title">
            <Box>
              <Typography className="eyebrow">DETALHES DO LUGAR</Typography>
              <Typography className="form-heading" variant="h2">
                {pizzaria.nome}
              </Typography>
              <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mt: 0.5 }}>
                <Rating
                  value={pizzaria.media_nota ?? 0}
                  precision={0.1}
                  readOnly
                  size="small"
                />
                <Typography className="pizzeria-rating-caption">
                  {pizzaria.media_nota == null
                    ? "Ainda sem avaliações"
                    : `${Number(pizzaria.media_nota).toFixed(1)} · ${pizzaria.total_notas} ${
                        pizzaria.total_notas === 1 ? "nota" : "notas"
                      }`}
                </Typography>
              </Stack>
            </Box>
            <IconButton aria-label="Fechar" onClick={onClose}>
              <CloseRoundedIcon />
            </IconButton>
          </DialogTitle>
          <DialogContent className="details-dialog-content">
            <Box className={`details-layout${canComment ? "" : " details-layout-visitor"}`}>
              <Box>
                {pizzaria.foto_perfil && (
                  <img
                    className="details-profile-image"
                    src={`/api${pizzaria.foto_perfil.url}`}
                    alt={`Foto de perfil de ${pizzaria.nome}`}
                  />
                )}
                {pizzaria.imagens?.length > 0 ? (
                  <Box className="details-gallery">
                    {pizzaria.imagens.map((image) => (
                      <img
                        key={image.id}
                        src={`/api${image.url}`}
                        alt={`Foto de ${pizzaria.nome}`}
                      />
                    ))}
                  </Box>
                ) : !pizzaria.foto_perfil ? (
                  <Box className="details-image-placeholder">
                    <Avatar className="empty-avatar">
                      <ForumOutlinedIcon />
                    </Avatar>
                    <Typography color="text.secondary">
                      Ainda não há fotos deste lugar.
                    </Typography>
                  </Box>
                ) : null}
                <Paper className="details-info-card" elevation={0}>
                  <Typography className="detail-text">
                    {pizzaria.rua}, {pizzaria.bairro}
                  </Typography>
                  <Typography className="detail-text">
                    Telefone: {pizzaria.telefone}
                  </Typography>
                  <PizzariaPreco
                    className="details-price"
                    preco={pizzaria.preco_medio}
                    precoPromocional={pizzaria.preco_promocional}
                    descontoPercentual={pizzaria.desconto_percentual}
                  />
                  {pizzaria.descricao && (
                    <Typography className="details-description">
                      {pizzaria.descricao}
                    </Typography>
                  )}
                  {pizzaria.promocoes?.length > 0 && (
                    <Box className="details-promotions">
                      <Stack direction="row" spacing={0.75} alignItems="center">
                        <LocalOfferOutlinedIcon color="primary" fontSize="small" />
                        <Typography className="coordinate-title">Promoções</Typography>
                      </Stack>
                      <Stack spacing={0.75} sx={{ mt: 1 }}>
                        {pizzaria.promocoes.map((promotion) => (
                          <Typography className="detail-text" key={promotion.dia}>
                            <strong>{promotion.dia}:</strong> {promotion.descricao}
                          </Typography>
                        ))}
                      </Stack>
                    </Box>
                  )}
                  <Typography className="coordinate-title" sx={{ mt: 2, mb: 1 }}>
                    Horários
                  </Typography>
                  {hours.length > 0 ? (
                    <Stack spacing={0.75}>
                      {hours.map((item) => (
                        <Stack
                          key={item.dia}
                          direction="row"
                          justifyContent="space-between"
                          className="details-hours-row"
                        >
                          <Typography className="detail-text">{item.dia}</Typography>
                          <Typography className="detail-text">
                            {item.abre}–{item.fecha}
                          </Typography>
                        </Stack>
                      ))}
                    </Stack>
                  ) : (
                    <Typography className="detail-text">
                      {pizzaria.horario_funcionamento}
                    </Typography>
                  )}
                  {pizzaria.coordenada && (
                    <Stack spacing={0.75} alignItems="flex-start" sx={{ mt: 1.5 }}>
                      <Typography className="coordinate-hint">
                        Localização: {pizzaria.coordenada.latitude},{" "}
                        {pizzaria.coordenada.longitude}
                      </Typography>
                      <Button
                        component="a"
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                          `${pizzaria.coordenada.latitude},${pizzaria.coordenada.longitude}`,
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        size="small"
                        variant="outlined"
                        startIcon={<MapOutlinedIcon />}
                      >
                        Abrir no Google Maps
                      </Button>
                    </Stack>
                  )}
                </Paper>
              </Box>

              {canComment && (
                <Box className="comments-panel">
                <Typography className="coordinate-title" variant="h3">
                  Comentários e notas
                </Typography>
                <Typography className="coordinate-hint">
                  Você pode publicar um comentário público por pizzaria. Notas são opcionais e só podem ser dadas em comentários públicos.
                </Typography>
                {error && (
                  <Alert severity="error" sx={{ mt: 1.5 }}>
                    {error}
                  </Alert>
                )}
                <Box component="form" onSubmit={submitComment} className="comment-form">
                  <TextField
                    label={editingId ? "Editar seu comentário" : "Escreva um comentário"}
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                    multiline
                    minRows={3}
                    maxRows={6}
                    fullWidth
                    required
                    inputProps={{ maxLength: 2000 }}
                  />
                  <Stack direction="row" spacing={1.5} alignItems="center">
                    <Typography className="detail-text">Sua nota (opcional)</Typography>
                    <Rating
                      value={nota}
                      onChange={(_, value) => setNota(value)}
                      precision={1}
                      disabled={saving || !isPublic}
                      getLabelText={(value) => `${value} ${value === 1 ? "estrela" : "estrelas"}`}
                    />
                    {nota != null && isPublic && (
                      <Button
                        size="small"
                        color="inherit"
                        onClick={() => setNota(null)}
                        disabled={saving}
                      >
                        Limpar
                      </Button>
                    )}
                  </Stack>
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={isPublic}
                        disabled={!canChangeCommentVisibility}
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setIsPublic(checked);
                          if (!checked) setNota(null);
                        }}
                        size="small"
                      />
                    }
                    label={
                      <Typography className="detail-text">
                        {isPublic
                          ? "Público: outros usuários poderão ler"
                          : "Privado: somente você poderá ler"}
                      </Typography>
                    }
                  />
                  {!isPublic && (
                    <Typography className="coordinate-hint">
                      Comentários privados não recebem nota nem alteram a média.
                    </Typography>
                  )}
                  <Stack direction="row" spacing={1} justifyContent="flex-end">
                    {editingId && (
                      <Button
                        color="inherit"
                        disabled={saving}
                        onClick={() => {
                          setEditingId(null);
                          setComment("");
                          setNota(null);
                          setIsPublic(true);
                        }}
                      >
                        Cancelar edição
                      </Button>
                    )}
                    <Button type="submit" variant="contained" disabled={saving}>
                      {saving ? <CircularProgress size={18} /> : editingId ? "Salvar" : "Publicar"}
                    </Button>
                  </Stack>
                </Box>

                <Box className="comments-list">
                  {loading ? (
                    <Box className="comments-loading">
                      <CircularProgress size={22} />
                    </Box>
                  ) : (
                    <>
                      <Box className="comment-group">
                        <Typography className="comment-group-title">
                          Comentários públicos ({publicComments.length})
                        </Typography>
                        {publicComments.length
                          ? publicComments.map(renderComment)
                          : (
                            <Typography className="comments-empty">
                              {hasOwnPublicComment
                                ? "Você já publicou seu comentário nesta pizzaria."
                                : "Ainda não há comentários públicos."}
                            </Typography>
                          )}
                      </Box>
                      <Box className="comment-group">
                        <Typography className="comment-group-title">
                          Meus comentários privados ({privateComments.length})
                        </Typography>
                        {privateComments.length
                          ? privateComments.map(renderComment)
                          : <Typography className="comments-empty">Você ainda não escreveu comentários privados.</Typography>}
                      </Box>
                    </>
                  )}
                </Box>
                </Box>
              )}
            </Box>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={onClose} color="inherit">
              Fechar
            </Button>
          </DialogActions>
        </>
      )}
      <Dialog
        open={Boolean(viewingProfile)}
        onClose={() => setViewingProfile(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Perfil</DialogTitle>
        <DialogContent>
          {viewingProfile && (
            <Stack direction="row" spacing={2} alignItems="center" sx={{ py: 1 }}>
              <Avatar
                src={
                  viewingProfile.autor_foto_url
                    ? `/api${viewingProfile.autor_foto_url}`
                    : undefined
                }
                sx={{ width: 64, height: 64 }}
              >
                {viewingProfile.autor?.[0]?.toUpperCase()}
              </Avatar>
              <Typography className="profile-username">
                {viewingProfile.autor}
              </Typography>
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setViewingProfile(null)} color="inherit">
            Fechar
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={Boolean(moderating)}
        onClose={() => !saving && setModerating(null)}
        maxWidth="xs"
        fullWidth
      >
        <Box component="form" onSubmit={moderateComment}>
          <DialogTitle>Remover comentário público?</DialogTitle>
          <DialogContent>
            <Typography color="text.secondary" sx={{ mb: 2 }}>
              O comentário será ocultado para os outros usuários. O motivo ficará visível somente para você e para quem escreveu.
            </Typography>
            {moderationError && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {moderationError}
              </Alert>
            )}
            <TextField
              label="Motivo da remoção"
              value={moderationReason}
              onChange={(event) => setModerationReason(event.target.value)}
              required
              fullWidth
              multiline
              minRows={2}
              inputProps={{ maxLength: 500, minLength: 3 }}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setModerating(null)} disabled={saving} color="inherit">
              Cancelar
            </Button>
            <Button
              type="submit"
              color="error"
              variant="contained"
              disabled={saving || moderationReason.trim().length < 3}
              startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <GavelOutlinedIcon />}
            >
              Remover comentário
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
    </Dialog>
  );
}
