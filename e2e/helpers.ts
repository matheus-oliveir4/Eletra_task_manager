import {
  expect,
  type Browser,
  type Locator,
  type Page,
} from "@playwright/test";
import { matriculaForRetry, personOption } from "./identity";

export const MASTER = {
  matricula: "E2E0001",
  name: "Marta Master",
  password: "senha-master-e2e-1",
};
export const MASTER_STATE = "e2e/.auth/master.json";

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrador",
  MEMBER: "Integrante",
  GUEST: "Convidado",
};

const LEVEL_LABELS = {
  VIEW: "Ver",
  COMMENT: "Comentar",
  EDIT: "Editar",
  ADMIN: "Administrar",
} as const;

/**
 * Abre um campo de seleção do design system (SelectField ou PersonField) e escolhe a opção pelo nome:
 * texto exato ou RegExp. A lista abre num portal, por isso a opção é procurada na página.
 */
export async function chooseOption(
  page: Page,
  field: Locator,
  option: string | RegExp,
) {
  await field.click();
  await page
    .getByRole("option", {
      name: option,
      exact: typeof option === "string" ? true : undefined,
    })
    .click();
}

export type TestUser = {
  matricula: string;
  name: string;
  password: string;
};

export async function login(page: Page, matricula: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Matrícula").fill(matricula);
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/inicio$/);
}

export async function setPasswordViaLink(
  page: Page,
  url: string,
  password: string,
) {
  await page.goto(url);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.getByLabel("Nova senha", { exact: true }).fill(password);
  await page.getByLabel("Confirme a senha").fill(password);
  await page
    .getByRole("button", { name: /Definir senha|Salvar nova senha/ })
    .click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: 20_000 });
}

/** Cada teste cadastra sua própria pessoa; só o master do setup é compartilhado. */
export async function createViaMaster(
  browser: Browser,
  user: TestUser,
  role: string,
) {
  const context = await browser.newContext({ storageState: MASTER_STATE });
  try {
    const page = await context.newPage();
    await page.goto("/admin/usuarios");
    await page.getByRole("button", { name: "Novo usuário" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Matrícula").fill(user.matricula);
    await dialog.getByLabel("Nome", { exact: true }).fill(user.name);
    await chooseOption(page, dialog.getByLabel("Papel"), ROLE_LABELS[role]);
    await dialog
      .getByRole("button", { name: "Cadastrar e gerar convite" })
      .click();
    const linkField = dialog.getByLabel("Link de acesso");
    // Primeira compilação da rota no `next dev`: passava dos 5 s padrão.
    await expect(linkField).toHaveValue(/\/convite\//, { timeout: 20_000 });
    return await linkField.inputValue();
  } finally {
    await context.close();
  }
}

/** Cadastra a pessoa pelo master e devolve um contexto já logado como ela. */
export async function signedInUser(
  browser: Browser,
  user: TestUser,
  role: string,
) {
  const link = await createViaMaster(browser, user, role);
  const context = await browser.newContext();
  const page = await context.newPage();
  await setPasswordViaLink(page, link, user.password);
  return { context, page };
}

async function asMaster<T>(browser: Browser, run: (page: Page) => Promise<T>) {
  const context = await browser.newContext({ storageState: MASTER_STATE });
  try {
    return await run(await context.newPage());
  } finally {
    await context.close();
  }
}

/** Cria a equipe ou o espaço pelo diálogo da lista de administração. */
async function createOrgEntity(
  page: Page,
  path: string,
  createLabel: string,
  submitLabel: string,
  name: string,
) {
  await page.goto(path);
  await page.getByRole("button", { name: createLabel }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome").fill(name);
  await dialog.getByRole("button", { name: submitLabel }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("link", { name }).first()).toBeVisible();
}

export async function createSpaceViaMaster(browser: Browser, name: string) {
  await asMaster(browser, (page) =>
    createOrgEntity(
      page,
      "/admin/espacos",
      "Novo espaço",
      "Criar espaço",
      name,
    ),
  );
}

/** Cria a equipe e adiciona os integrantes pela tela da equipe. */
export async function createTeamViaMaster(
  browser: Browser,
  name: string,
  members: TestUser[],
) {
  await asMaster(browser, async (page) => {
    await createOrgEntity(
      page,
      "/admin/equipes",
      "Nova equipe",
      "Criar equipe",
      name,
    );
    await page.getByRole("link", { name }).first().click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    for (const member of members) {
      await chooseOption(
        page,
        page.getByLabel("Pessoa"),
        personOption(member.matricula),
      );
      await page.getByRole("button", { name: "Adicionar" }).click();
      await expect(
        page.getByRole("list", { name: "Integrantes" }).getByText(member.name),
      ).toBeVisible();
    }
  });
}

/** Cria o projeto pela tela /projetos/novo e devolve o id (da URL do redirect). */
export async function createProjectViaUi(
  page: Page,
  name: string,
  spaceName: string,
) {
  await page.goto("/projetos/novo");
  await page.getByLabel("Nome").fill(name);
  await chooseOption(page, page.getByLabel("Espaço"), spaceName);
  await page.getByRole("button", { name: "Criar projeto" }).click();
  await expect(page).toHaveURL(/\/projetos\/(?!novo$)[^/]+$/, {
    timeout: 20_000,
  });
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  return new URL(page.url()).pathname.split("/").at(-1) ?? "";
}

/** Pessoa de teste com matrícula própria por tentativa (a anterior já existe no banco). */
export function person(base: string, retry: number, name: string): TestUser {
  return {
    matricula: matriculaForRetry(base, retry),
    name,
    password: `senha-${base.toLowerCase()}-e2e`,
  };
}

/** Compartilha o projeto com a pessoa pelo painel das configurações. */
export async function shareWithPerson(
  page: Page,
  projectId: string,
  user: TestUser,
  level: "VIEW" | "COMMENT" | "EDIT" | "ADMIN" = "VIEW",
) {
  await page.goto(`/projetos/${projectId}/configuracoes`);
  await chooseOption(
    page,
    page.locator("#compartilhar-alvo"),
    personOption(user.matricula),
  );
  await chooseOption(
    page,
    page.locator("#compartilhar-nivel"),
    LEVEL_LABELS[level],
  );
  await page.getByRole("button", { name: "Compartilhar" }).click();
  await expect(
    page
      .getByRole("list", { name: "Com acesso" })
      .getByText(user.name, { exact: true }),
  ).toBeVisible();
}

export type NewTask = {
  title: string;
  /** Nome da pessoa responsável, como aparece no seletor. */
  assignee?: string;
  /** AAAA-MM-DD. */
  dueDate?: string;
  /** Número da principal, para criar subtarefa. */
  parentNumber?: number;
};

/** Cria a tarefa pela página Nova tarefa e devolve o número (da URL do detalhe). */
export async function createTaskViaUi(
  page: Page,
  projectId: string,
  task: NewTask,
) {
  const query = task.parentNumber ? `?pai=${task.parentNumber}` : "";
  await page.goto(`/projetos/${projectId}/tarefas/nova${query}`);
  await page.getByLabel("Título").fill(task.title);
  if (task.assignee)
    await chooseOption(
      page,
      page.getByLabel("Responsável (opcional)"),
      task.assignee,
    );
  if (task.dueDate)
    await page.getByLabel("Vencimento (opcional)").fill(task.dueDate);
  await page
    .getByRole("button", {
      name: task.parentNumber ? "Criar subtarefa" : "Criar tarefa",
    })
    .click();
  // Primeira visita ao detalhe compila a rota no `next dev` do CI (passava dos 5 s padrão).
  await expect(page).toHaveURL(/\/tarefas\/\d+$/, { timeout: 15_000 });
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    task.title,
  );
  return Number(new URL(page.url()).pathname.split("/").at(-1));
}

/** Abre uma aba da tarefa (L6) e espera ela ficar selecionada; não faz nada se já estiver. */
export async function openTab(
  page: Page,
  name: "Detalhes" | "Subtarefas" | "Checklist" | "Atividade",
) {
  const tab = page.getByRole("tab", { name: new RegExp(`^${name}`) });
  if ((await tab.getAttribute("aria-selected")) !== "true") await tab.click();
  await expect(tab).toHaveAttribute("aria-selected", "true");
}

/** Na aba Detalhes, expande os campos vazios (L6), se houver; o botão some quando todos têm valor. */
export async function showEmptyFields(page: Page) {
  const toggle = page.getByRole("button", {
    name: /^Mostrar \d+ campos? vazios?$/,
  });
  if (await toggle.count()) await toggle.click();
}

export async function openTask(page: Page, projectId: string, number: number) {
  await page.goto(`/projetos/${projectId}/tarefas/${number}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    `T-${number}`,
  );
}

/**
 * Tarefa com subtarefa, item de checklist e bloqueio, para auditar o detalhe completo
 * (axe e celular). Devolve o número da principal.
 */
export async function seedTaskDetailViaUi(page: Page, projectId: string) {
  const number = await createTaskViaUi(page, projectId, {
    title: "Instalar medidores do lote piloto",
    dueDate: "2026-01-15",
  });
  await createTaskViaUi(page, projectId, {
    title: "Conferir lacres",
    parentNumber: number,
  });
  await openTask(page, projectId, number);
  await openTab(page, "Checklist");
  const checklist = page.getByRole("form", {
    name: "Adicionar item à checklist",
  });
  await checklist.getByLabel("Novo item").fill("Separar ferramentas");
  await checklist.getByRole("button", { name: "Adicionar" }).click();
  await expect(
    page.getByRole("list", { name: "Itens da checklist" }),
  ).toContainText("Separar ferramentas");
  await openTab(page, "Detalhes");
  await page.getByRole("button", { name: "Bloquear", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Motivo").fill("Aguardando liberação do cliente");
  await dialog.getByRole("button", { name: "Bloquear" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByText("Aguardando liberação do cliente").first(),
  ).toBeVisible();
  return number;
}

/**
 * Liga pela tela, no detalhe já aberto: esta tarefa aguarda `other` (efeito padrão, Impede iniciar).
 * Devolve o diálogo, que fecha no sucesso e continua aberto com o erro na recusa.
 */
export async function addDependencyViaUi(
  page: Page,
  other: { number: number; title: string },
) {
  await openTab(page, "Subtarefas");
  await page
    .getByRole("region", { name: "Dependências" })
    .getByRole("button", { name: "Adicionar dependência" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Adicionar dependência" });
  await chooseOption(
    page,
    dialog.getByLabel("Tarefa"),
    `T-${other.number} · ${other.title}`,
  );
  await dialog.getByRole("button", { name: "Adicionar" }).click();
  return dialog;
}

/** Cria, nas configurações já abertas, um campo de seleção única com as opções dadas. */
export async function createSelectFieldViaUi(
  page: Page,
  name: string,
  options: string[],
) {
  await page.locator("#campo-novo-nome").fill(name);
  await chooseOption(page, page.locator("#campo-novo-tipo"), "Seleção única");
  await page.locator("#campo-novo-opcoes").fill(options.join("\n"));
  await page.getByRole("button", { name: "Criar campo" }).click();
  const fields = page.getByRole("list", { name: "Campos personalizados" });
  await expect(fields).toContainText(name);
  await expect(fields).toContainText(`${options.length} opções`);
  return fields;
}

/** Grava, no detalhe já aberto, o valor de um campo de seleção única. */
export async function setSelectValueViaUi(
  page: Page,
  field: string,
  option: string,
) {
  const fields = page.getByRole("region", { name: "Campos" });
  await fields.getByRole("button", { name: `Editar ${field}` }).click();
  await chooseOption(
    page,
    fields.getByRole("combobox", { name: field }),
    option,
  );
  await fields.getByRole("button", { name: `Salvar ${field}` }).click();
  await expect(
    fields.getByRole("button", { name: `Editar ${field}` }),
  ).toBeVisible();
  return fields;
}

/**
 * Elementos da 03b na tarefa auditada (axe e celular): etiqueta, campo de seleção com valor e uma
 * dependência pendente. Cria a etiqueta e o campo nas configurações do projeto.
 */
export async function seedTask03bViaUi(
  page: Page,
  projectId: string,
  number: number,
) {
  await page.goto(`/projetos/${projectId}/configuracoes`);
  await page.locator("#etiqueta-nova-nome").fill("Cliente prioritário");
  await page.getByRole("button", { name: "Criar etiqueta" }).click();
  await expect(page.getByRole("list", { name: "Etiquetas" })).toContainText(
    "Cliente prioritário",
  );
  await createSelectFieldViaUi(page, "Fase da obra", ["Projeto", "Execução"]);

  const predecessor = {
    title: "Aprovar o projeto executivo",
    number: await createTaskViaUi(page, projectId, {
      title: "Aprovar o projeto executivo",
    }),
  };
  // Sobra uma tarefa para ligar: sem ela, o botão "Adicionar dependência" some e o diálogo não é auditado.
  await createTaskViaUi(page, projectId, { title: "Emitir a ART da obra" });
  await openTask(page, projectId, number);
  await showEmptyFields(page);
  await page.getByRole("button", { name: "Editar etiquetas" }).click();
  await page.getByRole("checkbox", { name: /Cliente prioritário/ }).check();
  await page.getByRole("button", { name: "Aplicar etiquetas" }).click();
  await expect(
    page.getByRole("list", { name: "Etiquetas da tarefa" }),
  ).toContainText("Cliente prioritário");

  await setSelectValueViaUi(page, "Fase da obra", "Execução");

  const dialog = await addDependencyViaUi(page, predecessor);
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("region", { name: "Dependências" }),
  ).toContainText(predecessor.title);
}

export type NewSprint = {
  name: string;
  /** `AAAA-MM-DD` e `HH:mm`, no fuso da organização. */
  startDate?: string;
  startTime?: string;
  endDate?: string;
  endTime?: string;
};

/** Abre Sprints, cria a sprint pelo diálogo "Nova sprint" e espera ela aparecer na lista (responsável: a própria pessoa). */
export async function createSprintViaUi(
  page: Page,
  projectId: string,
  sprint: NewSprint,
) {
  await page.goto(`/projetos/${projectId}/sprints`);
  await page.getByRole("button", { name: "Nova sprint" }).click();
  const dialog = page.getByRole("dialog", { name: "Nova sprint" });
  await dialog.getByLabel("Nome").fill(sprint.name);
  await dialog
    .getByLabel("Data de início")
    .fill(sprint.startDate ?? "2027-01-04");
  await dialog.getByLabel("Hora de início").fill(sprint.startTime ?? "09:00");
  await dialog
    .getByLabel("Data de término")
    .fill(sprint.endDate ?? "2027-01-15");
  await dialog.getByLabel("Hora de término").fill(sprint.endTime ?? "18:00");
  await dialog.getByRole("button", { name: "Criar sprint" }).click();
  await expect(dialog).toBeHidden({ timeout: 15_000 });
  // O nome é um link, na tabela (desktop) ou no cartão (celular); só o visível entra na árvore de acessibilidade.
  await expect(
    page.getByRole("link", { name: sprint.name, exact: true }),
  ).toBeVisible();
}

/** Marca a tarefa no Backlog e a inclui na sprint pelo menu "Adicionar à sprint…". */
export async function addTaskToSprintViaUi(
  page: Page,
  projectId: string,
  taskTitle: string,
  sprintName: string,
) {
  await page.goto(`/projetos/${projectId}/backlog`);
  // Linha da tabela (desktop) ou cartão (celular): só o que está visível tem a caixa na árvore de acessibilidade.
  const row = page
    .locator("tr, li")
    .filter({ hasText: taskTitle })
    .filter({ has: page.getByRole("checkbox") });
  await row.getByRole("checkbox").click();
  await page.getByRole("button", { name: "Adicionar à sprint…" }).click();
  await page.getByRole("button", { name: new RegExp(sprintName) }).click();
  await expect(row).toHaveCount(0);
}

/** Abre a página da sprint pelo link da lista e devolve o id dela (da URL). */
export async function openSprintViaUi(
  page: Page,
  projectId: string,
  sprintName: string,
) {
  await page.goto(`/projetos/${projectId}/sprints`);
  await page.getByRole("link", { name: sprintName }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    sprintName,
  );
  return new URL(page.url()).pathname.split("/").at(-1)!;
}
