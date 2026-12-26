import { formatFieldNumber } from "@/lib/custom-fields";
import { formatDateOnly } from "@/lib/dates";
import { PROJECT_PRIORITY_LABELS, type ProjectPriority } from "@/lib/projects";
import {
  DEPENDENCY_EFFECT_LABELS,
  type DependencyEffect,
} from "@/lib/task-dependencies";
import {
  TASK_TYPE_LABELS,
  formatTaskNumber,
  minutesToHours,
  type TaskType,
} from "@/lib/tasks";

type Snapshot = Record<string, unknown> | null | undefined;

/** Nome das pessoas citadas na auditoria, resolvido de uma vez pela linha do tempo. */
export type PeopleNames = Record<string, string>;

const EMPTY = "—";

const text = (value: unknown) =>
  typeof value === "string" && value ? value : EMPTY;

const person = (id: unknown, people: PeopleNames) =>
  typeof id === "string" ? (people[id] ?? "Pessoa removida") : "ninguém";

const ids = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((id): id is string => typeof id === "string")
    : [];

const arrow = (label: string, from: string, to: string) =>
  `${label}: ${from} → ${to}`;

/** Campos de `task.update`, na ordem da tela. Descrição e critérios aparecem como "alterado" (D16). */
const FIELDS: Array<{
  key: string;
  label: string;
  format?: (value: unknown) => string;
  changedOnly?: string;
}> = [
  { key: "title", label: "Título" },
  { key: "description", label: "", changedOnly: "Descrição alterada" },
  {
    key: "type",
    label: "Tipo",
    format: (value) => TASK_TYPE_LABELS[value as TaskType] ?? text(value),
  },
  {
    key: "priority",
    label: "Prioridade",
    format: (value) =>
      PROJECT_PRIORITY_LABELS[value as ProjectPriority] ?? text(value),
  },
  { key: "listName", label: "Lista" },
  {
    key: "startDate",
    label: "Início",
    format: (value) =>
      typeof value === "string" ? formatDateOnly(value) : EMPTY,
  },
  {
    key: "dueDate",
    label: "Vencimento",
    format: (value) =>
      typeof value === "string" ? formatDateOnly(value) : EMPTY,
  },
  {
    key: "estimateMinutes",
    label: "Estimativa",
    format: (value) =>
      typeof value === "number" ? `${minutesToHours(value)} h` : EMPTY,
  },
  {
    key: "acceptanceCriteria",
    label: "",
    changedOnly: "Critérios de aceite alterados",
  },
];

function describeUpdate(before: Snapshot, after: Snapshot): string[] {
  const lines: string[] = [];
  for (const field of FIELDS) {
    if (!after || !(field.key in after)) continue;
    if (field.changedOnly) {
      lines.push(field.changedOnly);
      continue;
    }
    const format = field.format ?? text;
    lines.push(
      arrow(field.label, format(before?.[field.key]), format(after[field.key])),
    );
  }
  return lines.length > 0 ? lines : ["Tarefa alterada"];
}

function describeCollaborators(
  before: Snapshot,
  after: Snapshot,
  people: PeopleNames,
): string[] {
  const was = ids(before?.collaboratorIds);
  const now = ids(after?.collaboratorIds);
  const lines = [
    ...now
      .filter((id) => !was.includes(id))
      .map((id) => `Colaborador adicionado: ${person(id, people)}`),
    ...was
      .filter((id) => !now.includes(id))
      .map((id) => `Colaborador removido: ${person(id, people)}`),
  ];
  return lines.length > 0 ? lines : ["Colaboradores alterados"];
}

const names = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((name): name is string => typeof name === "string")
    : [];

function describeLabels(before: Snapshot, after: Snapshot): string[] {
  const was = names(before?.labels);
  const now = names(after?.labels);
  const lines = [
    ...now
      .filter((name) => !was.includes(name))
      .map((name) => `Etiqueta adicionada: ${name}`),
    ...was
      .filter((name) => !now.includes(name))
      .map((name) => `Etiqueta removida: ${name}`),
  ];
  return lines.length > 0 ? lines : ["Etiquetas alteradas"];
}

/** Valor auditado de um campo personalizado (D33), formatado pelo tipo do campo. */
function fieldValueText(type: unknown, value: unknown): string {
  if (type === "CHECKBOX") return value === "true" ? "Sim" : "Não";
  if (typeof value !== "string" || !value) return EMPTY;
  if (type === "NUMBER") return formatFieldNumber(value);
  if (type === "DATE") return formatDateOnly(value);
  return value;
}

/** Dependência criada ou removida, do ponto de vista da tarefa da linha do tempo (D33). */
function describeDependency(added: boolean, snapshot: Snapshot): string[] {
  const other = snapshot?.otherNumber;
  if (typeof other !== "number") return ["Dependências alteradas"];
  const number = formatTaskNumber(other);
  const effect = DEPENDENCY_EFFECT_LABELS[snapshot?.effect as DependencyEffect];
  switch (snapshot?.relation) {
    case "waits":
      return [
        added
          ? `Passou a aguardar ${number}${effect ? ` (${effect})` : ""}`
          : `Deixou de aguardar ${number}`,
      ];
    case "releases":
      return [
        added
          ? `Passou a liberar ${number}${effect ? ` (${effect})` : ""}`
          : `Deixou de liberar ${number}`,
      ];
    default:
      return [
        added
          ? `Relacionada a ${number}`
          : `Deixou de ser relacionada a ${number}`,
      ];
  }
}

/** Eventos `task.sprint`: a tarefa entrou, saiu, foi transferida ou a sprint terminou (6a). */
function describeSprint(after: Snapshot): string[] {
  const name = text(after?.sprintName);
  switch (after?.event) {
    case "added":
      return [`Entrou na sprint ${name}`];
    case "removed":
      return [`Saiu da sprint ${name}`];
    case "closed":
      return [`Sprint ${name} encerrada`];
    case "canceled":
      return [`Sprint ${name} cancelada`];
    case "transferred":
      return [`Transferida da sprint ${name} para ${text(after.toSprintName)}`];
    default:
      return ["Sprint alterada"];
  }
}

/**
 * Frases da linha do tempo para uma entrada de auditoria da tarefa (D16). Ações desconhecidas viram
 * "Tarefa alterada", para a linha do tempo nunca quebrar com uma ação nova.
 */
export function describeTaskChange(
  action: string,
  before: Snapshot,
  after: Snapshot,
  people: PeopleNames = {},
): string[] {
  switch (action) {
    case "task.create":
      if (typeof after?.duplicatedFrom === "number")
        return [`Duplicada de ${formatTaskNumber(after.duplicatedFrom)}`];
      if (typeof after?.fromChecklistOf === "number")
        return [
          `Subtarefa criada a partir da checklist de ${formatTaskNumber(after.fromChecklistOf)}`,
        ];
      return [after?.parentId ? "Subtarefa criada" : "Tarefa criada"];
    case "task.update":
      return describeUpdate(before, after);
    case "task.assign":
      return [
        arrow(
          "Responsável",
          person(before?.assigneeId ?? null, people),
          person(after?.assigneeId ?? null, people),
        ),
      ];
    case "task.collaborators":
      return describeCollaborators(before, after, people);
    case "task.status":
      return [
        arrow("Status", text(before?.statusName), text(after?.statusName)),
      ];
    case "task.block":
      return [
        `Bloqueada: ${text(after?.blockedReason)}`,
        ...(typeof after?.blockedOwnerId === "string"
          ? [`Quem resolve: ${person(after.blockedOwnerId, people)}`]
          : []),
      ];
    case "task.unblock":
      return [
        "Desbloqueada",
        ...(typeof after?.note === "string" && after.note
          ? [`Observação: ${after.note}`]
          : []),
      ];
    case "task.archive":
    case "task.restore": {
      const verb = action === "task.archive" ? "Arquivada" : "Restaurada";
      return typeof after?.withTaskNumber === "number"
        ? [`${verb} junto com ${formatTaskNumber(after.withTaskNumber)}`]
        : [`Tarefa ${verb.toLowerCase()}`];
    }
    case "task.checklist.add":
      return [`Item adicionado à checklist: ${text(after?.text)}`];
    case "task.checklist.update":
      return [
        arrow("Item da checklist", text(before?.text), text(after?.text)),
      ];
    case "task.checklist.toggle":
      return [
        `${after?.done ? "Item concluído" : "Item reaberto"}: ${text(after?.text)}`,
      ];
    case "task.checklist.remove":
      return [`Item removido da checklist: ${text(before?.text)}`];
    case "task.checklist.reorder":
      return ["Checklist reordenada"];
    case "task.checklist.convert":
      return typeof after?.subtaskNumber === "number"
        ? [
            `Item da checklist convertido em ${formatTaskNumber(after.subtaskNumber)}`,
          ]
        : ["Item da checklist convertido em subtarefa"];
    case "task.labels":
      return describeLabels(before, after);
    case "task.dependency.add":
    case "task.dependency.remove":
      return describeDependency(
        action === "task.dependency.add",
        action === "task.dependency.add" ? after : before,
      );
    case "task.sprint":
      return describeSprint(after);
    case "task.fieldValue":
      return [
        arrow(
          text(after?.fieldName ?? before?.fieldName),
          fieldValueText(after?.type ?? before?.type, before?.value),
          fieldValueText(after?.type ?? before?.type, after?.value),
        ),
      ];
    default:
      return ["Tarefa alterada"];
  }
}

/** Ids de pessoas citados numa entrada, para resolver os nomes numa só consulta. */
export function peopleIn(before: Snapshot, after: Snapshot): string[] {
  const found = new Set<string>();
  for (const snapshot of [before, after]) {
    if (!snapshot) continue;
    for (const key of ["assigneeId", "blockedOwnerId"])
      if (typeof snapshot[key] === "string") found.add(snapshot[key]);
    for (const id of ids(snapshot.collaboratorIds)) found.add(id);
  }
  return [...found];
}
