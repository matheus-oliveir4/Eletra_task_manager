import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import {
  isSelectType,
  parseFieldValue,
  uniqueCopyName,
  type CustomFieldType,
  type FieldValueData,
} from "@/lib/custom-fields";
import { dateOnlyToDate, dateToDateOnly } from "@/lib/dates";
import { nameKey } from "@/lib/projects";
import {
  MAX_FIELDS,
  MAX_FIELD_OPTIONS,
  type CopyFieldsInput,
  type FieldInput,
  type FieldOptionInput,
  type OptionVersionInput,
  type ReorderFieldsInput,
  type ReorderOptionsInput,
  type SetFieldActiveInput,
  type TaskFieldValueInput,
  type UpdateFieldInput,
  type UpdateOptionInput,
} from "@/lib/validation/task-extras";
import { conflictError, recordAudit } from "@/server/audit/audit";
import { authorize, type Actor } from "@/server/authz/policy";
import {
  adminProjectsOf,
  getProjectAccess,
} from "@/server/authz/project-access";
import { lockTask } from "@/server/authz/task-access";
import { db } from "@/server/db";
import { DomainError, FORBIDDEN_MESSAGE } from "@/server/errors";
import { refOf, writableTask, type TaskRef } from "@/server/tasks/mutations";
import {
  invalidState,
  isUniqueViolation,
  notFound,
} from "@/server/tasks/shared";
import {
  byPosition,
  configurableProject,
  lockConfigurable,
} from "@/server/tasks/workflow";

const FIELD_LIMIT_MESSAGE = `O projeto chegou ao limite de ${MAX_FIELDS} campos.`;
const OPTION_LIMIT_MESSAGE = `O campo chegou ao limite de ${MAX_FIELD_OPTIONS} opções.`;
const ONLY_SELECT_MESSAGE = "Só campos de seleção têm opções.";
const FIELD_UNAVAILABLE = "Este campo não está disponível nesta tarefa.";
const FIELD_INACTIVE = "Este campo está desativado.";
const COPY_UNAVAILABLE =
  "Algum campo escolhido não está mais disponível. Atualize a lista e tente de novo.";

const duplicateField = () =>
  new DomainError(
    "DUPLICATE",
    "Já existe um campo com este nome neste projeto.",
    { field: "name" },
  );
const duplicateOption = () =>
  new DomainError(
    "DUPLICATE",
    "Já existe uma opção com este rótulo neste campo (talvez arquivada).",
    { field: "label" },
  );

export type FieldOption = {
  id: string;
  label: string;
  position: number;
  version: number;
  archived: boolean;
};

export type ProjectField = {
  id: string;
  name: string;
  type: CustomFieldType;
  position: number;
  version: number;
  active: boolean;
  /** Tarefas com valor neste campo (inclusive arquivadas). */
  valueCount: number;
  options: FieldOption[];
};

export type CopyableProject = {
  id: string;
  name: string;
  fields: {
    id: string;
    name: string;
    type: CustomFieldType;
    options: string[];
  }[];
};

/** Campos auditáveis do campo. */
function fieldSnapshot(field: {
  name: string;
  type: string;
  position: number;
  active: boolean;
}) {
  return {
    name: field.name,
    type: field.type,
    position: field.position,
    active: field.active,
  };
}

/** Campos auditáveis da opção. */
function optionSnapshot(option: {
  label: string;
  position: number;
  archivedAt: Date | null;
}) {
  return {
    label: option.label,
    position: option.position,
    archived: Boolean(option.archivedAt),
  };
}

/** Campos do projeto (inclusive inativos) com as opções, em ordem, para quem vê o projeto (D34). */
export async function listFields(
  actor: Actor,
  projectId: string,
): Promise<ProjectField[]> {
  const { project, permission } = await getProjectAccess(actor, projectId);
  authorize(actor, "project.view", {
    permission,
    archived: Boolean(project.archivedAt),
  });
  const fields = await db.customField.findMany({
    where: { projectId: project.id },
    orderBy: byPosition,
    include: {
      fieldOptions: { orderBy: byPosition },
      _count: { select: { taskValues: true } },
    },
  });
  return fields.map((field) => ({
    id: field.id,
    name: field.name,
    type: field.type,
    position: field.position,
    version: field.version,
    active: field.active,
    valueCount: field._count.taskValues,
    options: field.fieldOptions.map((option) => ({
      id: option.id,
      label: option.label,
      position: option.position,
      version: option.version,
      archived: Boolean(option.archivedAt),
    })),
  }));
}

async function findField(projectId: string, fieldId: string) {
  const field = await db.customField.findFirst({
    where: { id: fieldId, projectId },
  });
  if (!field) throw notFound();
  return field;
}

async function findOption(fieldId: string, optionId: string) {
  const option = await db.customFieldOption.findFirst({
    where: { id: optionId, fieldId },
  });
  if (!option) throw notFound();
  return option;
}

async function assertFieldNameFree(
  projectId: string,
  key: string,
  exceptId?: string,
) {
  const taken = await db.customField.findFirst({
    where: {
      projectId,
      nameKey: key,
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  if (taken) throw duplicateField();
}

async function assertOptionLabelFree(
  fieldId: string,
  key: string,
  exceptId?: string,
) {
  const taken = await db.customFieldOption.findFirst({
    where: {
      fieldId,
      labelKey: key,
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  if (taken) throw duplicateOption();
}

/** D26: até 50 campos por projeto; o tipo é fixo; opções iniciais só em campos de seleção. */
export async function createField(
  actor: Actor,
  input: FieldInput,
): Promise<{ id: string }> {
  const project = await configurableProject(actor, input.projectId);
  const key = nameKey(input.name);
  await assertFieldNameFree(project.id, key);
  try {
    return await db.$transaction(async (tx) => {
      await lockConfigurable(tx, project.id);
      const last = await tx.customField.aggregate({
        where: { projectId: project.id },
        _max: { position: true },
        _count: true,
      });
      if (last._count >= MAX_FIELDS) throw invalidState(FIELD_LIMIT_MESSAGE);
      const field = await tx.customField.create({
        data: {
          organizationId: project.organizationId,
          projectId: project.id,
          name: input.name,
          nameKey: key,
          type: input.type,
          position: (last._max.position ?? -1) + 1,
          createdById: actor.id,
          fieldOptions: {
            create: input.options.map((label, position) => ({
              organizationId: project.organizationId,
              label,
              labelKey: nameKey(label),
              position,
            })),
          },
        },
      });
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "customField.create",
        entityType: "customField",
        entityId: field.id,
        after: {
          projectId: project.id,
          ...fieldSnapshot(field),
          options: input.options,
        },
      });
      return { id: field.id };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateField();
    throw error;
  }
}

async function writeField(
  actor: Actor,
  field: Awaited<ReturnType<typeof findField>>,
  version: number,
  action:
    "customField.update" | "customField.activate" | "customField.deactivate",
  data: Prisma.CustomFieldUncheckedUpdateManyInput,
) {
  if (version !== field.version)
    throw await conflictError(db, "customField", field.id);
  await db.$transaction(async (tx) => {
    await lockConfigurable(tx, field.projectId);
    const result = await tx.customField.updateMany({
      where: { id: field.id, version },
      data: { ...data, version: { increment: 1 } },
    });
    if (result.count === 0)
      throw await conflictError(tx, "customField", field.id);
    const updated = await tx.customField.findUniqueOrThrow({
      where: { id: field.id },
    });
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action,
      entityType: "customField",
      entityId: field.id,
      before: fieldSnapshot(field),
      after: fieldSnapshot(updated),
    });
  });
}

export async function updateField(
  actor: Actor,
  input: UpdateFieldInput,
): Promise<void> {
  const project = await configurableProject(actor, input.projectId);
  const field = await findField(project.id, input.fieldId);
  const key = nameKey(input.name);
  await assertFieldNameFree(project.id, key, field.id);
  try {
    await writeField(actor, field, input.version, "customField.update", {
      name: input.name,
      nameKey: key,
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateField();
    throw error;
  }
}

/** D28: desativar tira o campo dos formulários e filtros; os valores ficam. */
export async function setFieldActive(
  actor: Actor,
  input: SetFieldActiveInput,
): Promise<void> {
  const project = await configurableProject(actor, input.projectId);
  const field = await findField(project.id, input.fieldId);
  if (field.active === input.active)
    throw invalidState(
      input.active
        ? "Este campo já está ativo."
        : "Este campo já está desativado.",
    );
  await writeField(
    actor,
    field,
    input.version,
    input.active ? "customField.activate" : "customField.deactivate",
    { active: input.active },
  );
}

type OrderTarget =
  | { kind: "field"; projectId: string }
  | { kind: "option"; projectId: string; fieldId: string };

/** D10: confere a ordem esperada e regrava as posições na mesma transação. */
async function reorder(
  actor: Actor,
  target: OrderTarget,
  input: { expected: string[]; order: string[] },
) {
  const entityType =
    target.kind === "field" ? "customFieldOrder" : "customFieldOptionOrder";
  const entityId = target.kind === "field" ? target.projectId : target.fieldId;
  await db.$transaction(async (tx) => {
    await lockConfigurable(tx, target.projectId);
    const current =
      target.kind === "field"
        ? await tx.customField.findMany({
            where: { projectId: target.projectId },
            orderBy: byPosition,
            select: { id: true },
          })
        : await tx.customFieldOption.findMany({
            where: { fieldId: target.fieldId },
            orderBy: byPosition,
            select: { id: true },
          });
    const currentIds = current.map((row) => row.id);
    if (currentIds.join(",") !== input.expected.join(","))
      throw await conflictError(tx, entityType, entityId);
    for (const [position, id] of input.order.entries()) {
      if (target.kind === "field")
        await tx.customField.update({ where: { id }, data: { position } });
      else
        await tx.customFieldOption.update({
          where: { id },
          data: { position },
        });
    }
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action:
        target.kind === "field"
          ? "customField.reorder"
          : "customFieldOption.reorder",
      entityType,
      entityId,
      before: { order: currentIds },
      after: { order: input.order },
    });
  });
}

export async function reorderFields(
  actor: Actor,
  input: ReorderFieldsInput,
): Promise<void> {
  const project = await configurableProject(actor, input.projectId);
  await reorder(actor, { kind: "field", projectId: project.id }, input);
}

export async function reorderOptions(
  actor: Actor,
  input: ReorderOptionsInput,
): Promise<void> {
  const project = await configurableProject(actor, input.projectId);
  const field = await findField(project.id, input.fieldId);
  await reorder(
    actor,
    { kind: "option", projectId: project.id, fieldId: field.id },
    input,
  );
}

/** Campo de seleção do projeto em que se mexe nas opções. */
async function selectField(actor: Actor, projectId: string, fieldId: string) {
  const project = await configurableProject(actor, projectId);
  const field = await findField(project.id, fieldId);
  if (!isSelectType(field.type)) throw invalidState(ONLY_SELECT_MESSAGE);
  return { project, field };
}

export async function addOption(
  actor: Actor,
  input: FieldOptionInput,
): Promise<{ id: string }> {
  const { project, field } = await selectField(
    actor,
    input.projectId,
    input.fieldId,
  );
  const key = nameKey(input.label);
  await assertOptionLabelFree(field.id, key);
  try {
    return await db.$transaction(async (tx) => {
      await lockConfigurable(tx, project.id);
      const last = await tx.customFieldOption.aggregate({
        where: { fieldId: field.id },
        _max: { position: true },
        _count: true,
      });
      if (last._count >= MAX_FIELD_OPTIONS)
        throw invalidState(OPTION_LIMIT_MESSAGE);
      const option = await tx.customFieldOption.create({
        data: {
          organizationId: project.organizationId,
          fieldId: field.id,
          label: input.label,
          labelKey: key,
          position: (last._max.position ?? -1) + 1,
        },
      });
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "customFieldOption.create",
        entityType: "customFieldOption",
        entityId: option.id,
        after: { fieldId: field.id, ...optionSnapshot(option) },
      });
      return { id: option.id };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateOption();
    throw error;
  }
}

async function writeOption(
  actor: Actor,
  projectId: string,
  option: Awaited<ReturnType<typeof findOption>>,
  version: number,
  action:
    | "customFieldOption.update"
    | "customFieldOption.archive"
    | "customFieldOption.restore",
  data: Prisma.CustomFieldOptionUncheckedUpdateManyInput,
) {
  if (version !== option.version)
    throw await conflictError(db, "customFieldOption", option.id);
  await db.$transaction(async (tx) => {
    await lockConfigurable(tx, projectId);
    const result = await tx.customFieldOption.updateMany({
      where: { id: option.id, version },
      data: { ...data, version: { increment: 1 } },
    });
    if (result.count === 0)
      throw await conflictError(tx, "customFieldOption", option.id);
    const updated = await tx.customFieldOption.findUniqueOrThrow({
      where: { id: option.id },
    });
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action,
      entityType: "customFieldOption",
      entityId: option.id,
      before: { fieldId: option.fieldId, ...optionSnapshot(option) },
      after: { fieldId: option.fieldId, ...optionSnapshot(updated) },
    });
  });
}

/** Renomear a opção muda o rótulo mostrado nos valores; a linha do tempo guarda o rótulo do momento. */
export async function updateOption(
  actor: Actor,
  input: UpdateOptionInput,
): Promise<void> {
  const { project, field } = await selectField(
    actor,
    input.projectId,
    input.fieldId,
  );
  const option = await findOption(field.id, input.optionId);
  const key = nameKey(input.label);
  await assertOptionLabelFree(field.id, key, option.id);
  try {
    await writeOption(
      actor,
      project.id,
      option,
      input.version,
      "customFieldOption.update",
      { label: input.label, labelKey: key },
    );
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateOption();
    throw error;
  }
}

/** D26: arquivar tira a opção da escolha nova; os valores que a usam ficam. */
export async function archiveOption(
  actor: Actor,
  input: OptionVersionInput,
): Promise<void> {
  const { project, field } = await selectField(
    actor,
    input.projectId,
    input.fieldId,
  );
  const option = await findOption(field.id, input.optionId);
  if (option.archivedAt) throw invalidState("Esta opção já está arquivada.");
  await writeOption(
    actor,
    project.id,
    option,
    input.version,
    "customFieldOption.archive",
    { archivedAt: new Date() },
  );
}

export async function restoreOption(
  actor: Actor,
  input: OptionVersionInput,
): Promise<void> {
  const { project, field } = await selectField(
    actor,
    input.projectId,
    input.fieldId,
  );
  const option = await findOption(field.id, input.optionId);
  if (!option.archivedAt) throw invalidState("Esta opção não está arquivada.");
  await writeOption(
    actor,
    project.id,
    option,
    input.version,
    "customFieldOption.restore",
    { archivedAt: null },
  );
}

/** D29: campos ativos de outros projetos em que o ator tem Administrar, com as opções não arquivadas. */
export async function listCopyableFields(
  actor: Actor,
  projectId: string,
): Promise<CopyableProject[]> {
  const project = await configurableProject(actor, projectId);
  const sources = await adminProjectsOf(actor, project.id);
  if (sources.length === 0) return [];
  const fields = await db.customField.findMany({
    where: {
      projectId: { in: sources.map((source) => source.id) },
      active: true,
    },
    orderBy: byPosition,
    include: {
      fieldOptions: { where: { archivedAt: null }, orderBy: byPosition },
    },
  });
  return sources
    .map((source) => ({
      id: source.id,
      name: source.name,
      fields: fields
        .filter((field) => field.projectId === source.id)
        .map((field) => ({
          id: field.id,
          name: field.name,
          type: field.type,
          options: field.fieldOptions.map((option) => option.label),
        })),
    }))
    .filter((source) => source.fields.length > 0);
}

/**
 * D29 (AC-21): copia nome, tipo e opções não arquivadas como campos novos do projeto atual, sem valores
 * nem histórico da origem. Nome repetido recebe " (2)"; a auditoria registra a origem.
 */
export async function copyFields(
  actor: Actor,
  input: CopyFieldsInput,
): Promise<{ count: number }> {
  const project = await configurableProject(actor, input.projectId);
  const source = await getProjectAccess(actor, input.sourceProjectId);
  if (source.permission.level !== "ADMIN")
    throw new DomainError("FORBIDDEN", FORBIDDEN_MESSAGE);
  try {
    return await db.$transaction(async (tx) => {
      await lockConfigurable(tx, project.id);
      const fields = await tx.customField.findMany({
        where: {
          id: { in: input.fieldIds },
          projectId: source.project.id,
          active: true,
        },
        orderBy: byPosition,
        include: {
          fieldOptions: { where: { archivedAt: null }, orderBy: byPosition },
        },
      });
      if (fields.length !== input.fieldIds.length)
        throw new DomainError("INVALID_STATE", COPY_UNAVAILABLE, {
          field: "fieldIds",
        });
      const existing = await tx.customField.findMany({
        where: { projectId: project.id },
        select: { nameKey: true, position: true },
      });
      if (existing.length + fields.length > MAX_FIELDS)
        throw invalidState(FIELD_LIMIT_MESSAGE);
      const taken = new Set(existing.map((field) => field.nameKey));
      let position = Math.max(-1, ...existing.map((field) => field.position));
      for (const original of fields) {
        const name = uniqueCopyName(original.name, taken, nameKey);
        taken.add(nameKey(name));
        position += 1;
        const options = original.fieldOptions.map((option) => option.label);
        const copy = await tx.customField.create({
          data: {
            organizationId: project.organizationId,
            projectId: project.id,
            name,
            nameKey: nameKey(name),
            type: original.type,
            position,
            createdById: actor.id,
            fieldOptions: {
              create: options.map((label, index) => ({
                organizationId: project.organizationId,
                label,
                labelKey: nameKey(label),
                position: index,
              })),
            },
          },
        });
        await recordAudit(tx, {
          organizationId: actor.organizationId,
          actorId: actor.id,
          action: "customField.copy",
          entityType: "customField",
          entityId: copy.id,
          after: {
            projectId: project.id,
            ...fieldSnapshot(copy),
            options,
            copiedFrom: {
              projectId: source.project.id,
              projectName: source.project.name,
              fieldId: original.id,
              fieldName: original.name,
            },
          },
        });
      }
      return { count: fields.length };
    });
  } catch (error) {
    // Duas cópias simultâneas não passam juntas (projeto travado); sobra só o caso improvável de corrida
    // com a criação manual, que também trava o projeto. Trata como nome repetido.
    if (isUniqueViolation(error)) throw duplicateField();
    throw error;
  }
}

type StoredValue = {
  textValue: string | null;
  numberValue: Prisma.Decimal | null;
  dateValue: Date | null;
  booleanValue: boolean | null;
  optionIds: string[];
};

/** Linha gravada → a mesma forma de `parseFieldValue`, para comparar e auditar. */
export function storedFieldValue(row: StoredValue): FieldValueData | null {
  if (row.textValue !== null) return { textValue: row.textValue };
  if (row.numberValue !== null)
    return { numberValue: row.numberValue.toString() };
  if (row.dateValue !== null)
    return { dateValue: dateToDateOnly(row.dateValue) as string };
  if (row.booleanValue) return { booleanValue: true };
  if (row.optionIds.length > 0) return { optionIds: row.optionIds };
  return null;
}

/** Valor como texto, com o rótulo do momento das opções (D33), para a linha do tempo. */
function auditValue(
  value: FieldValueData | null,
  labels: Map<string, string>,
): string | null {
  if (!value) return null;
  if ("textValue" in value) return value.textValue;
  if ("numberValue" in value) return value.numberValue;
  if ("dateValue" in value) return value.dateValue;
  if ("booleanValue" in value) return "true";
  return value.optionIds.map((id) => labels.get(id) ?? id).join(", ");
}

function columns(value: FieldValueData) {
  return {
    textValue: "textValue" in value ? value.textValue : null,
    numberValue: "numberValue" in value ? value.numberValue : null,
    dateValue: "dateValue" in value ? dateOnlyToDate(value.dateValue) : null,
    booleanValue: "booleanValue" in value ? true : null,
    optionIds: "optionIds" in value ? value.optionIds : [],
  };
}

/**
 * Grava (ou apaga, se vazio) o valor de um campo na tarefa (D27). Campo ativo do projeto da tarefa,
 * conferido com a tarefa travada (D35); opção arquivada só fica se já estava gravada. Sobe a `version`
 * da tarefa e audita com o nome do campo e os rótulos do momento.
 */
export async function setTaskFieldValue(
  actor: Actor,
  input: TaskFieldValueInput,
): Promise<TaskRef> {
  const { task } = await writableTask(
    actor,
    input.taskId,
    "task.fields",
    input.version,
  );
  await db.$transaction(async (tx) => {
    await lockTask(tx, task.id);
    const field = await tx.customField.findFirst({
      where: { id: input.fieldId, projectId: task.projectId },
      include: { fieldOptions: true },
    });
    if (!field)
      throw new DomainError("INVALID_STATE", FIELD_UNAVAILABLE, {
        field: "value",
      });
    if (!field.active)
      throw new DomainError("INVALID_STATE", FIELD_INACTIVE, {
        field: "value",
      });
    const row = await tx.taskFieldValue.findUnique({
      where: { taskId_fieldId: { taskId: task.id, fieldId: field.id } },
    });
    const current = row ? storedFieldValue(row) : null;
    const kept = new Set(
      current && "optionIds" in current ? current.optionIds : [],
    );
    const allowed = field.fieldOptions
      .filter((option) => !option.archivedAt || kept.has(option.id))
      .map((option) => option.id);
    const parsed = parseFieldValue(field.type, input.value, allowed);
    if (!parsed.ok)
      throw new DomainError("INVALID_STATE", parsed.error, { field: "value" });
    // Seleção múltipla gravada na ordem das opções: a mesma escolha em outra ordem não é mudança.
    const position = new Map(
      field.fieldOptions.map((option) => [option.id, option.position]),
    );
    // O gravado também é comparado na ordem atual: as opções podem ter sido reordenadas depois.
    const inOrder = (value: FieldValueData | null) =>
      value && "optionIds" in value
        ? {
            optionIds: [...value.optionIds].sort(
              (a, b) => (position.get(a) ?? 0) - (position.get(b) ?? 0),
            ),
          }
        : value;
    const next = inOrder(parsed.value);
    if (JSON.stringify(next) === JSON.stringify(inOrder(current))) return;

    const result = await tx.task.updateMany({
      where: { id: task.id, version: input.version, archivedAt: null },
      data: { version: { increment: 1 } },
    });
    if (result.count === 0) throw await conflictError(tx, "task", task.id);
    if (next)
      await tx.taskFieldValue.upsert({
        where: { taskId_fieldId: { taskId: task.id, fieldId: field.id } },
        create: {
          organizationId: task.organizationId,
          taskId: task.id,
          fieldId: field.id,
          updatedById: actor.id,
          ...columns(next),
        },
        update: { updatedById: actor.id, ...columns(next) },
      });
    else
      await tx.taskFieldValue.deleteMany({
        where: { taskId: task.id, fieldId: field.id },
      });
    const labels = new Map(
      field.fieldOptions.map((option) => [option.id, option.label]),
    );
    const base = { fieldId: field.id, fieldName: field.name, type: field.type };
    await recordAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.id,
      action: "task.fieldValue",
      entityType: "task",
      entityId: task.id,
      before: { ...base, value: auditValue(current, labels) },
      after: { ...base, value: auditValue(next, labels) },
    });
  });
  return refOf(task);
}
