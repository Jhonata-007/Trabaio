import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Avatar,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  Stack,
  Typography,
} from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import FavoriteRoundedIcon from "@mui/icons-material/FavoriteRounded";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import { request } from "../api.js";

export function ProfileDialog({
  open,
  account,
  favoriteList,
  onClose,
  onAccountUpdated,
  onSelectPizzeria,
}) {
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const previewUrl = useMemo(
    () => (file ? URL.createObjectURL(file) : null),
    [file],
  );

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  useEffect(() => {
    if (open) {
      setFile(null);
      setError("");
    }
  }, [open]);

  async function savePhoto() {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const body = new FormData();
      body.append("arquivo", file);
      const updatedAccount = await request("/api/auth/me/foto", {
        method: "POST",
        body,
      });
      onAccountUpdated(updatedAccount);
      setFile(null);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function removePhoto() {
    setBusy(true);
    setError("");
    try {
      const updatedAccount = await request("/api/auth/me/foto", {
        method: "DELETE",
      });
      onAccountUpdated(updatedAccount);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  const avatarSrc = previewUrl
    ? previewUrl
    : account?.foto_perfil_url
      ? `/api${account.foto_perfil_url}`
      : undefined;

  return (
    <Dialog open={open} onClose={() => !busy && onClose()} maxWidth="sm" fullWidth>
      <DialogTitle className="profile-dialog-title">
        <Box>
          <Typography className="eyebrow">SUA CONTA</Typography>
          <Typography variant="h2" className="form-heading">
            Meu perfil
          </Typography>
        </Box>
        <IconButton aria-label="Fechar" onClick={onClose} disabled={busy}>
          <CloseRoundedIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent className="profile-dialog-content">
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        <Stack direction="row" spacing={2} alignItems="center">
          <Avatar className="user-profile-avatar" src={avatarSrc}>
            {account?.nome?.[0]?.toUpperCase()}
          </Avatar>
          <Box>
            <Typography className="profile-username">{account?.nome}</Typography>
            <Typography className="coordinate-hint">
              Foto JPG, PNG ou WebP de até 5 MB.
            </Typography>
          </Box>
        </Stack>
        <Stack direction="row" spacing={1} flexWrap="wrap" sx={{ mt: 2 }}>
          <Button
            component="label"
            variant="outlined"
            startIcon={<ImageOutlinedIcon />}
            disabled={busy}
          >
            Escolher foto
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
                    setFile(selectedFile);
                  }
                }
                event.target.value = "";
              }}
            />
          </Button>
          {account?.foto_perfil_url && !file && (
            <Button
              color="error"
              startIcon={<DeleteOutlineRoundedIcon />}
              disabled={busy}
              onClick={removePhoto}
            >
              Remover foto
            </Button>
          )}
          {file && (
            <Button variant="contained" disabled={busy} onClick={savePhoto}>
              {busy ? <CircularProgress size={18} color="inherit" /> : "Salvar foto"}
            </Button>
          )}
        </Stack>

        <Box className="profile-favorites">
          <Stack direction="row" spacing={1} alignItems="center">
            <FavoriteRoundedIcon color="error" fontSize="small" />
            <Typography className="coordinate-title">Minhas pizzarias favoritas</Typography>
          </Stack>
          {favoriteList?.pizzarias?.length ? (
            <List disablePadding>
              {favoriteList.pizzarias.map((pizzaria) => (
                <ListItemButton
                  key={pizzaria.id}
                  onClick={() => onSelectPizzeria(pizzaria)}
                  sx={{ px: 0, borderBottom: "1px solid #f1eee8" }}
                >
                  <ListItemText
                    primary={pizzaria.nome}
                    secondary={`${pizzaria.bairro} · ${pizzaria.rua}`}
                  />
                </ListItemButton>
              ))}
            </List>
          ) : (
            <Typography className="coordinate-hint" sx={{ mt: 1 }}>
              Você ainda não salvou pizzarias nos favoritos.
            </Typography>
          )}
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} color="inherit" disabled={busy}>
          Fechar
        </Button>
      </DialogActions>
    </Dialog>
  );
}
