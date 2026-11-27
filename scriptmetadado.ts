import { mkdir, writeFile } from "node:fs/promises";
import type {
  RespostaPackageSearch,
  RespostaPackageShow,
  RespostaResourceShow,
  ResumoColecao,
  Portal,
} from "./tipos.ts";
import { doisDigitos, limparNome, paraBrasilia } from "./formatar.ts";
import { setTimeout as esperar } from "node:timers/promises";

const falhas: string[] = [];

const PORTAIS: Record<string, Portal> = {
  aneel: {
    urlApi: "https://dadosabertos.aneel.gov.br/api/3/action",
    fonte: "aneel-dados-abertos",
    buscas: [
      "fq=groups:distribuicao",
      "fq=groups:tarifas",
      "fq=groups:fiscalizacao",
      "fq=groups:geracao",
      "fq=groups:geracao-distribuida",
      "fq=groups:transmissao",
      "fq=groups:mercado",
      "fq=groups:leiloes",
      "fq=groups:outros-assuntos",
    ],
    colecoesAvulsas: [],
  },
  ons: {
    urlApi: "https://dados.ons.org.br/api/3/action",
    fonte: "ons-dados-abertos",
    buscas: [""],
    colecoesAvulsas: [],
  },

  'ons-teste': {
  urlApi: 'https://dados.ons.org.br/api/3/action',
  fonte: 'ons-dados-abertos',
  buscas: [],
  colecoesAvulsas: ['res_cotaareavolume', 'capacidade-geracao'],
},

 
  ccee: {
    urlApi: "https://dadosabertos.ccee.org.br/api/3/action",
    fonte: "ccee-dados-abertos",
    buscas: [""],
    colecoesAvulsas: [],
  },

  
  "ccee-teste": {
    urlApi: "https://dadosabertos.ccee.org.br/api/3/action",
    fonte: "ccee-dados-abertos",
    buscas: [],
    colecoesAvulsas: ["pld_media_diaria"],
  },
};

const portal = PORTAIS[process.argv[2]];

if (portal === undefined) {
  throw new Error("Use: node scriptmetadado.ts aneel | ons | ons-teste | ccee | ccee-teste");
}

const MARCA_BLOQUEIO = "BLOQUEADO";
const PAUSA_MS = 500;

async function chamarApi(acao: string, parametros: string): Promise<string> {
  const urlCompleta = `${portal.urlApi}/${acao}?${parametros}`;

  await esperar(PAUSA_MS);
  const resposta = await fetch(urlCompleta, {
    signal: AbortSignal.timeout(30000),
  });

  if (resposta.status === 403) {
    throw new Error(
      `${MARCA_BLOQUEIO}: O portal respondeu com 403 ${urlCompleta}`,
    );
  }

  if (!resposta.ok) {
    throw new Error(`${acao} falhou com status ${resposta.status}`);
  }

  return await resposta.text();
}

async function salvarRecurso(
  idRecurso: string,
  pastaColecao: string,
): Promise<boolean> {
  const textoRecurso = await chamarApi("resource_show", `id=${idRecurso}`);
  const dados: RespostaResourceShow = JSON.parse(textoRecurso);
  const ultimaModificacao = dados.result.last_modified;

  let dataBrasilia: Date;
  let semData: boolean = false;
  if (ultimaModificacao === null) {
    dataBrasilia = agoraBrasilia;
    semData = true;
  } else {
    const ultimaModificacaoUtc = ultimaModificacao + "Z";
    const data = new Date(ultimaModificacaoUtc);
    dataBrasilia = paraBrasilia(data);
  }

  const mes = doisDigitos(dataBrasilia.getUTCMonth() + 1);
  const ano = dataBrasilia.getUTCFullYear();
  const pastaAnoMes = `ano=${ano}/mes=${mes}`;

  const pastaItem = `${pastaColecao}/item=${dados.result.id}/${pastaAnoMes}`;
  await mkdir(pastaItem, { recursive: true });

  const nomeArquivo = `${carimbo}_${limparNome(dados.result.name)}.metadata.json`;

  await writeFile(
    `${pastaItem}/${nomeArquivo}`,
    JSON.stringify(dados, null, 2),
    {
      flag: "wx",
    },
  );

  return semData;
}

async function salvarColecao(idColecao: string): Promise<ResumoColecao> {
  const textoColecao = await chamarApi("package_show", `id=${idColecao}`);
  const dadosPackage: RespostaPackageShow = JSON.parse(textoColecao);

  const pastaColecao = `bruto/fonte=${portal.fonte}/colecao=${dadosPackage.result.name}`;

  await mkdir(pastaColecao, { recursive: true });

  await writeFile(
    `${pastaColecao}/metadata.json`,
    JSON.stringify(dadosPackage, null, 2),
  );

  let fichasSalvas = 0;
  let fichasSemData = 0;
  for (const item of dadosPackage.result.resources) {
    try {
      const semData = await salvarRecurso(item.id, pastaColecao);
      fichasSalvas += 1;
      if (fichasSalvas % 100 === 0) {
        console.log(`${fichasSalvas /100}00 de ${dadosPackage.result.num_resources}recursos`)
      }
      if (semData) fichasSemData += 1;
    } catch (error) {
      if (error instanceof Error && error.message.startsWith(MARCA_BLOQUEIO)) {
        throw error;
      }
      console.log(`ERRO no recurso ${item.id}: ${error}`);
      falhas.push(
        `Um recurso ${item.id} da coleção ${idColecao} falhou ${error}`,
      );
    }
  }

  return {
    colecao: dadosPackage.result.name,
    noCatalogo: dadosPackage.result.num_resources,
    naLista: dadosPackage.result.resources.length,
    salvas: fichasSalvas,
    semData: fichasSemData,
  };
}

const agoraBrasilia = paraBrasilia(new Date());
const agrBrasiliaAno = agoraBrasilia.getUTCFullYear();
const agrBrasiliaMes = doisDigitos(agoraBrasilia.getUTCMonth() + 1);
const agrBrasiliaDia = doisDigitos(agoraBrasilia.getUTCDate());
const agrBrasiliaHora = doisDigitos(agoraBrasilia.getUTCHours());
const agrBrasiliaMinuto = doisDigitos(agoraBrasilia.getUTCMinutes());
const agrBrasiliaSegundo = doisDigitos(agoraBrasilia.getUTCSeconds());
const carimbo = `${agrBrasiliaAno}${agrBrasiliaMes}${agrBrasiliaDia}T${agrBrasiliaHora}${agrBrasiliaMinuto}${agrBrasiliaSegundo}`;
console.log(carimbo);

const resumos: ResumoColecao[] = [];
const colecoesVistas = new Set<string>();

async function processarColecao(nome: string): Promise<void> {
  if (colecoesVistas.has(nome)) {
    console.log(`Coleção ${nome} já processada em outro grupo, pulando`);
    return;
  }
  colecoesVistas.add(nome);

  try {
    const resumo = await salvarColecao(nome);
    resumos.push(resumo);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith(MARCA_BLOQUEIO)) {
      throw error;
    }
    console.log(`ERRO na Colecao ${nome}: ${error}`);
    falhas.push(`Uma coleção ${nome} falhou ${error}`);
  }
}

for (const busca of portal.buscas) {
  const textoRespostaBusca = await chamarApi(
    "package_search",
    `rows=1000&${busca}`,
  );

  const dadosRespostaBusca: RespostaPackageSearch =
    JSON.parse(textoRespostaBusca);

  console.log(dadosRespostaBusca.result.count);

  if (
    dadosRespostaBusca.result.count > dadosRespostaBusca.result.results.length
  ) {
    falhas.push(
      `${busca} tem  ${dadosRespostaBusca.result.count} mas só vieram ${dadosRespostaBusca.result.results.length}`,
    );
  }

  if (dadosRespostaBusca.result.count === 0) {
    falhas.push(`O ${busca} veio vazio talvez devido a um erro de digitação`);
  }
  let contador = 0;
  for (const colecao of dadosRespostaBusca.result.results) {
    contador += 1;
    console.log(
      `[${contador}/${dadosRespostaBusca.result.results.length}] ${colecao.name}`,
    );
    await processarColecao(colecao.name);
  }
}

for (const nome of portal.colecoesAvulsas) {
  await processarColecao(nome);
}

console.table(resumos);
console.log(
  `${colecoesVistas.size} encontradas , ${resumos.length} processados`,
);

let total = 0;
for (const ficha of resumos) {
  total += ficha.salvas;
}
console.log(`Tivemos um total ${total} de fichas salvas`);
console.log(`Falhas: ${falhas.length}`);
if (falhas.length > 0) {
  for (const falha of falhas) {
    console.log(falha);
  }
}


const relatorio = {
  portal: process.argv[2],
  carimbo: carimbo,
  colecoesEncontradas: colecoesVistas.size,
  colecoesProcessadas: resumos.length,
  totalFichas: total,
  resumos: resumos,
  falhas: falhas,
};

await mkdir('relatorios', {recursive:true})

await writeFile(`relatorios/${carimbo}_${process.argv[2]}.json`,JSON.stringify(relatorio, null, 2))
