import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Container,
  Link,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import LocalPizzaRoundedIcon from "@mui/icons-material/LocalPizzaRounded";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import { request } from "../api.js";

export function AuthPage({ onAuthenticated, onGuest, authError, onRetry }) {
  const [creating, setCreating] = useState(false);
  const [nome, setNome] = useState("");
  const [senha, setSenha] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function switchMode(nextMode) {
    setCreating(nextMode);
    setError("");
    setSuccess("");
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      if (creating) {
        await request("/api/auth/register", {
          method: "POST",
          body: JSON.stringify({ nome, senha }),
        });
        const account = await request("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ nome, senha }),
        });
        onAuthenticated(account);
      } else {
        const account = await request("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ nome, senha }),
        });
        onAuthenticated(account);
      }
    } catch (requestError) {
      if (creating && requestError.status === 401) {
        setCreating(false);
        setSuccess("Conta criada. Entre com seu nome de usuário e senha.");
      } else {
        setError(requestError.message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Box className="auth-shell">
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
          <Typography className="auth-top-note">BEM-VINDO AO SEU GUIA LOCAL</Typography>
        </Container>
      </Box>

      <Container maxWidth="lg" className="auth-content">
        <Box className="auth-hero">
          <Typography className="eyebrow">UM BOM PEDAÇO COMEÇA AQUI</Typography>
          <Typography className="auth-hero-title" variant="h1">
            Encontre seu
            <br />
            próximo <span>lugar favorito.</span>
          </Typography>
          <Typography className="auth-hero-description">
            Um guia feito para descobrir e guardar
            <br className="desktop-break" /> as melhores pizzarias da região.
          </Typography>
          <Box className="auth-illustration" aria-hidden="true">
            <span className="hero-sun" />
            <span className="hero-circle circle-one" />
            <span className="hero-circle circle-two" />
            <LocalPizzaRoundedIcon className="hero-pizza" />
            <span className="hero-sparkle sparkle-one">✳</span>
          </Box>
        </Box>

        <Paper className="auth-card" elevation={0}>
          <Box className="auth-icon">
            <LockOutlinedIcon />
          </Box>
          <Typography className="auth-title" variant="h2">
            {creating ? "Crie sua conta" : "Que bom ter você"}
          </Typography>
          <Typography className="auth-subtitle">
            {creating
              ? "Faça seu cadastro para explorar o guia."
              : "Entre para conhecer as pizzarias do seu guia."}
          </Typography>

          {(authError || error) && (
            <Alert severity="error" sx={{ mt: 2.5 }}>
              {error || authError}
              {authError && !error && (
                <Button color="inherit" size="small" onClick={onRetry}>
                  Tentar novamente
                </Button>
              )}
            </Alert>
          )}
          {success && (
            <Alert severity="success" sx={{ mt: 2.5 }}>
              {success}
            </Alert>
          )}

          <Box component="form" onSubmit={submit} className="auth-form">
            <TextField
              label="Nome de usuário"
              value={nome}
              onChange={(event) => setNome(event.target.value)}
              autoComplete="username"
              required
              fullWidth
              inputProps={{
                minLength: 3,
                maxLength: 32,
                pattern: "[A-Za-z0-9]+",
                title: "Use somente letras sem acento e números.",
              }}
            />
            <TextField
              label="Senha"
              type="password"
              value={senha}
              onChange={(event) => setSenha(event.target.value)}
              autoComplete={creating ? "new-password" : "current-password"}
              required
              fullWidth
              inputProps={{ minLength: 6, maxLength: 128 }}
            />
            {creating && (
              <Typography className="auth-hint">
                Nome com 3–32 letras ou números; letras maiúsculas e minúsculas
                são diferentes. A senha deve ter ao menos 6 caracteres.
              </Typography>
            )}
            <Button
              type="submit"
              variant="contained"
              fullWidth
              disabled={busy}
              className="auth-submit"
            >
              {busy ? (
                <CircularProgress size={21} color="inherit" />
              ) : creating ? (
                "Criar conta"
              ) : (
                "Entrar"
              )}
            </Button>
            {!creating && (
              <Button
                type="button"
                variant="outlined"
                fullWidth
                disabled={busy}
                onClick={onGuest}
              >
                Entrar como visitante
              </Button>
            )}
          </Box>

          <Typography className="auth-switch">
            {creating ? "Já tem uma conta?" : "Primeira vez por aqui?"}{" "}
            <Link
              component="button"
              type="button"
              underline="hover"
              onClick={() => switchMode(!creating)}
            >
              {creating ? "Fazer login" : "Criar conta"}
            </Link>
          </Typography>
          {!creating && (             /* DELETAR ISSO */
            <Typography className="admin-login-hint">
              Primeiro acesso local: <strong>adm</strong> / <strong>adm123</strong>.
              ESSA É A SENHA E O LOGIN DO ADM PARA TESTE, FAVOR DELETAR DEPOIS EM FRONTEND.COMPONENTS.AUTHPAGE.
            </Typography>
          )}
        </Paper>
      </Container>
      <Box className="auth-footer">FORNO · UM GUIA LOCAL FEITO COM CARINHO</Box>
    </Box>
  );
}
