/** Textos e rotas das entidades da organização administradas pelo master e pelo adm. */
export type OrgKind = "team" | "space";

export type OrgEntity = {
  id: string;
  name: string;
  description: string | null;
  version: number;
  /** Equipe desativada ou espaço arquivado. */
  inactive: boolean;
};

type ToggleCopy = { menu: string; title: string; description: string };

export const ORG_KINDS: Record<
  OrgKind,
  {
    basePath: string;
    idField: "teamId" | "spaceId";
    createLabel: string;
    createDescription: string;
    changedBy: string;
    stateLabels: { active: string; inactive: string };
    countLabel: (count: number) => string;
    deactivate: ToggleCopy;
    reactivate: ToggleCopy;
  }
> = {
  team: {
    basePath: "/admin/equipes",
    idField: "teamId",
    createLabel: "Nova equipe",
    createDescription:
      "Agrupe pessoas para compartilhar projetos com todas de uma vez.",
    changedBy: "Esta equipe foi alterada",
    stateLabels: { active: "Ativa", inactive: "Desativada" },
    countLabel: (count) =>
      count === 1 ? "1 integrante" : `${count} integrantes`,
    deactivate: {
      menu: "Desativar",
      title: "Desativar a equipe {name}?",
      description:
        "Os compartilhamentos com esta equipe continuam guardados, mas deixam de dar acesso aos integrantes até você reativá-la. Integrantes e histórico são mantidos.",
    },
    reactivate: {
      menu: "Reativar",
      title: "Reativar a equipe {name}?",
      description:
        "Os compartilhamentos com esta equipe voltam a dar acesso aos integrantes.",
    },
  },
  space: {
    basePath: "/admin/espacos",
    idField: "spaceId",
    createLabel: "Novo espaço",
    createDescription:
      "Espaços organizam os projetos por área. Eles não dão acesso: o acesso é dado em cada projeto.",
    changedBy: "Este espaço foi alterado",
    stateLabels: { active: "Ativo", inactive: "Arquivado" },
    countLabel: (count) => (count === 1 ? "1 pasta" : `${count} pastas`),
    deactivate: {
      menu: "Arquivar",
      title: "Arquivar o espaço {name}?",
      description:
        "O espaço deixa de aparecer na criação de projetos e não aceita pastas novas. Os projetos dele continuam acessíveis e editáveis. Você pode restaurar depois.",
    },
    reactivate: {
      menu: "Restaurar",
      title: "Restaurar o espaço {name}?",
      description: "O espaço volta a aceitar projetos e pastas novas.",
    },
  },
};
