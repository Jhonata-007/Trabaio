import { Chip, Stack, Typography } from "@mui/material";
import StarRoundedIcon from "@mui/icons-material/StarRounded";

function formatPrice(price) {
  if (price == null) return null;
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number(price));
}

export function PizzariaPreco({
  preco,
  precoPromocional,
  descontoPercentual,
  className,
}) {
  if (preco == null) {
    return (
      <Typography className={className} color="text.secondary">
        Preço não informado
      </Typography>
    );
  }

  const emPromocao = precoPromocional != null && descontoPercentual != null;

  return (
    <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap">
      {emPromocao && (
        <StarRoundedIcon
          color="error"
          fontSize="small"
          aria-label="Preço promocional"
        />
      )}
      <Typography
        className={className}
        color={emPromocao ? "error" : undefined}
        fontWeight={emPromocao ? 700 : undefined}
      >
        {emPromocao ? formatPrice(precoPromocional) : formatPrice(preco)}
      </Typography>
      {emPromocao && (
        <>
          <Typography
            component="del"
            variant="body2"
            color="text.secondary"
            aria-label={`Preço original ${formatPrice(preco)}`}
          >
            {formatPrice(preco)}
          </Typography>
          <Chip
            size="small"
            color="error"
            variant="outlined"
            label={`-${Number(descontoPercentual)}%`}
          />
        </>
      )}
      <Typography component="span" variant="caption" color="text.secondary">
        por pessoa
      </Typography>
    </Stack>
  );
}
