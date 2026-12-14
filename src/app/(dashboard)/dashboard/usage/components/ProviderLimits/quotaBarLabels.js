export function getAvailableQuotaLabel(provider) {
  return String(provider || "").toLowerCase() === "groq"
    ? "Limites da API · saldo Free não confirmado"
    : "Cota disponível";
}

export function getDepletedQuotaLabel(provider) {
  return String(provider || "").toLowerCase() === "groq"
    ? "Limites da API esgotados"
    : "Cota esgotada";
}
