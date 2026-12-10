/**
 * O Radix Select fechado escolhe a opção pela letra digitada. Onde escolher já grava, uma tecla solta não pode
 * mudar o valor: a lista só muda depois de aberta (Enter, Espaço ou setas).
 */
export function blockTypeahead(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  preventDefault: () => void;
}) {
  if (
    event.key.length === 1 &&
    event.key !== " " &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey
  )
    event.preventDefault();
}
