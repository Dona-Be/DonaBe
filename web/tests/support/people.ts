import type { Institution } from "../../src/api/institutions";
import type { Profile } from "../../src/types/user";
import type { Routes } from "./fakeApi";

export const MARIA: Profile = {
  email: "maria@exemplo.com",
  name: "Maria Silva",
  picture_url: "https://lh3.googleusercontent.com/a/maria",
  phone: "11999990000",
  role: "donor",
  postal_code: "01310200",
  preferred_causes: ["animals", "health"],
};

export const ANA: Profile = {
  email: "ana@exemplo.com",
  name: "Ana Souza",
  picture_url: null,
  phone: "11999990000",
  role: "manager",
  postal_code: null,
  preferred_causes: null,
};

export const JOANA: Profile = {
  email: "joana@exemplo.com",
  name: "Joana Pereira",
  picture_url: null,
  phone: null,
  role: null,
  postal_code: null,
  preferred_causes: null,
};

export const INSTITUTION: Institution = {
  id: 1,
  type: "association",
  cnpj: "60979457000111",
  legal_name: "ASSOCIACAO DE ASSISTENCIA A CRIANCA DEFICIENTE",
  trade_name: "Aacd Ibirapuera",
  street: "Avenida Prof Ascendino Reis",
  number: "724",
  complement: null,
  neighborhood: "VL Clementino",
  city: "São Paulo",
  state: "SP",
  postal_code: "04027000",
  verdict: "nonprofit",
  reasons: [
    "OK - Situação cadastral: Ativa",
    "OK - Natureza jurídica: 3999 - Associação Privada",
    "NÃO - Atividade principal: 8630501 - Atividade médica ambulatorial",
  ],
  description: "Reabilitação de crianças com deficiência.",
  causes: ["health", "people_with_disabilities"],
  phone: "1120000000",
  contact_email: "contato@exemplo.org",
  website: "https://exemplo.org",
  instagram: "https://instagram.com/exemplo",
  facebook: "https://facebook.com/exemplo",
  twitter: null,
};

const ME = "GET /api/profiles/me";
const UNREAD_COUNT = "GET /api/notifications/unread-count";

export function asVisitor(): Routes {
  return {
    [ME]: {
      status: 401,
      body: { detail: "Nenhum cadastro pendente. Entre com o Google novamente." },
    },
  };
}

export function asNewcomer(): Routes {
  return { [ME]: { status: 200, body: JOANA } };
}

export function asDonor(profile: Profile = MARIA): Routes {
  return {
    [ME]: { status: 200, body: profile },
    [UNREAD_COUNT]: { status: 200, body: { count: 0 } },
  };
}

export function asManager(profile: Profile = ANA): Routes {
  return {
    [ME]: { status: 200, body: profile },
    [UNREAD_COUNT]: { status: 200, body: { count: 0 } },
  };
}
