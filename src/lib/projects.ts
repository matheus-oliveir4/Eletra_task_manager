/** Chave de unicidade de nomes (equipe, espaço, pasta): aparada e em minúsculas, sem diferenciar maiúsculas. */
export function nameKey(name: string): string {
  return name.trim().toLocaleLowerCase("pt-BR");
}
