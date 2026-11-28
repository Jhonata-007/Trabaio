import React from "react";
import ReactDOM from "react-dom/client";
import { CssBaseline, ThemeProvider, createTheme } from "@mui/material";
import App from "./App.jsx";

const theme = createTheme({
  palette: {
    mode: "light",
    primary: { main: "#c3472b", dark: "#9e321e", contrastText: "#fffaf3" },
    secondary: { main: "#627b56" },
    background: { default: "#f7f5f0", paper: "#ffffff" },
    text: { primary: "#28251f", secondary: "#79766f" },
    divider: "#ece9e2",
    error: { main: "#bd3d34" },
  },
  typography: {
    fontFamily: '"DM Sans", "Segoe UI", sans-serif',
    h1: { fontFamily: '"Fraunces", Georgia, serif', fontWeight: 700 },
    h2: { fontFamily: '"Fraunces", Georgia, serif', fontWeight: 700 },
    h3: { fontFamily: '"Fraunces", Georgia, serif', fontWeight: 700 },
    button: { textTransform: "none", fontWeight: 650 },
  },
  shape: { borderRadius: 16 },
  components: {
    MuiButton: {
      styleOverrides: {
        root: { borderRadius: 12, paddingInline: 18, minHeight: 42 },
        containedPrimary: { boxShadow: "0 5px 14px rgba(195, 71, 43, .18)" },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: { border: "1px solid #eeece6", boxShadow: "0 5px 20px rgba(47, 39, 27, .035)" },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: { borderRadius: 12, backgroundColor: "#fff" },
      },
    },
  },
});

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <App />
    </ThemeProvider>
  </React.StrictMode>,
);
