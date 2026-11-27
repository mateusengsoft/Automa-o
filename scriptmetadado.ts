import { mkdir, writeFile } from "node:fs/promises";
import type {
  RespostaPackageSearch,
  RespostaPackageShow,
  RespostaResourceShow,
  ResumoColecao,
} from "./tipos.ts";
import { doisDigitos, limparNome, paraBrasilia } from "./formatar.ts";
import { setTimeout as esperar } from 'node:timers/promises'

const URL_API = "https://dadosabertos.aneel.gov.br/api/3/action";

const FONTE = "aneel-dados-abertos";
const GRUPOS =['distribuicao', 'tarifas', 'fiscalizacao', 'geracao', 'geracao-distribuida', 'transmissao', 'mercado', 'leiloes'];
const falhas: string[] = [];
const MARCA_BLOQUEIO = "BLOQUEADO";
const PAUSA_MS = 500


async function chamarApi(acao: string, parametros: string): Promise<string> {
  const urlCompleta = `${URL_API}/${acao}?${parametros}`;
  console.log(urlCompleta);

  await esperar(PAUSA_MS)
  const resposta = await fetch(urlCompleta,{ signal: AbortSignal.timeout(30000) });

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
): Promise<void> {
  const textoRecurso = await chamarApi("resource_show", `id=${idRecurso}`);
  const dados: RespostaResourceShow = JSON.parse(textoRecurso);
  const ultimaModificacao = dados.result.last_modified;

  let dataBrasilia: Date;

  if (ultimaModificacao === null) {
    dataBrasilia = agoraBrasilia;
    console.log(
      `O recurso ${dados.result.id} não tinha data de modificação portanto usamos a data de extração`,
    );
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
}


async function salvarColecao(idColecao: string): Promise<ResumoColecao> {
  const textoColecao = await chamarApi("package_show", `id=${idColecao}`);
  const dadosPackage: RespostaPackageShow = JSON.parse(textoColecao);

  const pastaColecao = `bruto/fonte=${FONTE}/colecao=${dadosPackage.result.name}`;

  await mkdir(pastaColecao, { recursive: true });

  await writeFile(
    `${pastaColecao}/metadata.json`,
    JSON.stringify(dadosPackage, null, 2),
  );

  let fichasSalvas = 0;
  for (const item of dadosPackage.result.resources) {
    try {
      await salvarRecurso(item.id, pastaColecao);
      fichasSalvas += 1;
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

for(const grupo of GRUPOS){
const textoRespostaBusca = await chamarApi(
  "package_search",
  `rows=1000&fq=groups:${grupo}`,
);

const dadosRespostaBusca: RespostaPackageSearch =
  JSON.parse(textoRespostaBusca);

  console.log(dadosRespostaBusca.result.count);

  if(dadosRespostaBusca.result.count > dadosRespostaBusca.result.results.length){
    falhas.push(`${grupo} tem  ${dadosRespostaBusca.result.count} mas só vieram ${dadosRespostaBusca.result.results.length}`)
  }

  if(dadosRespostaBusca.result.count === 0){
    falhas.push(`O ${grupo} veio vazio talvez devido a um erro de digitação`)
  }

for (const colecao of dadosRespostaBusca.result.results) {
  if (colecoesVistas.has(colecao.name)) {
  console.log(`Coleção ${colecao.name} já processada em outro grupo, pulando`);
  continue;
}
colecoesVistas.add(colecao.name);
  try {
    const resumo = await salvarColecao(colecao.name);
    resumos.push(resumo);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith(MARCA_BLOQUEIO)) {
      throw error;
    }
    console.log(`ERRO na Colecao ${colecao.name}: ${error}`);
    falhas.push(`Uma coleção ${colecao.name} falhou ${error}`);
  }
}
}



console.table(resumos);
console.log(`${colecoesVistas.size} encontradas , ${resumos.length} processados`)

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


