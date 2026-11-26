import { mkdir, writeFile } from "node:fs/promises";

interface Recurso {
  id: string;
  last_modified: string | null;
  name: string;
  package_id: string;
  url: string;
}

interface RespostaResourceShow {
  help: string;
  success: boolean;
  result: Recurso;
}

interface Colecao {
  id: string;
  name: string;
  title: string;
  num_resources: number;
  resources: Recurso[];
}

interface RespostaPackageShow {
  help: string;
  success: boolean;
  result: Colecao;
}

const URL_API = "https://dadosabertos.aneel.gov.br/api/3/action";
const TRES_HORAS_EM_MS = 3 * 60 * 60 * 1000;
const FONTE = "aneel-dados-abertos";

function paraBrasilia(dataUTC: Date): Date {
  return new Date(dataUTC.getTime() - TRES_HORAS_EM_MS);
}

function doisDigitos(numero: number): string {
  return String(numero).padStart(2, "0");
}

async function chamarApi(acao: string, id: string): Promise<string> {
  const urlCompleta = `${URL_API}/${acao}?id=${id}`;
  console.log(urlCompleta);

  const resposta = await fetch(urlCompleta);

  if (!resposta.ok) {
    throw new Error(`${acao} do id ${id} falhou com status ${resposta.status}`);
  }

  return await resposta.text();
}

function limparNome(name: string): string {
  const nameSemAcento = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return nameSemAcento.replace(/[^a-zA-Z0-9]+/g, "_");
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

const idColecao = "bandeiras-tarifarias";
const textoColecao = await chamarApi("package_show", idColecao);
const dadosPackage: RespostaPackageShow = JSON.parse(textoColecao);

console.log(`id: ${dadosPackage.result.id}`);
console.log(`name: ${dadosPackage.result.name}`);
console.log(`num_resources: ${dadosPackage.result.num_resources}`);
console.log(`title: ${dadosPackage.result.title}`);

const pastaColecao = `bruto/fonte=${FONTE}/colecao=${dadosPackage.result.name}`;

await mkdir(pastaColecao, { recursive: true });

await writeFile(
  `${pastaColecao}/metadata.json`,
  JSON.stringify(dadosPackage, null, 2),
);



async function salvarRecurso(
  idRecurso: string,
  pastaColecao: string,
): Promise<void> {
  const textoRecurso = await chamarApi("resource_show", idRecurso);
  const dados: RespostaResourceShow = JSON.parse(textoRecurso);

  console.log(`id: ${dados.result.id}`);
  console.log(`last_modified: ${dados.result.last_modified}`);
  console.log(`name: ${dados.result.name}`);
  console.log(`package_id: ${dados.result.package_id}`);
  console.log(`url: ${dados.result.url}`);

  const ultimaModificacao = dados.result.last_modified;

  if (ultimaModificacao === null) {
    throw new Error(
      `A data da modificação do id ${dados.result.id} está vazia`,
    );
  }

  const ultimaModificacaoUtc = ultimaModificacao + "Z";
  const data = new Date(ultimaModificacaoUtc);
  const dataBrasilia = paraBrasilia(data);
  const mes = doisDigitos(dataBrasilia.getUTCMonth() + 1);
  const ano = dataBrasilia.getUTCFullYear();
  const pastaAnoMes = `ano=${ano}/mes=${mes}`;
  console.log(pastaAnoMes);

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
let fichasSalvas =0
for (const item of dadosPackage.result.resources) {
  await   salvarRecurso(item.id,pastaColecao)
  fichasSalvas +=1
}   

console.log(`O número de recursos que a Api diz ter é de ${dadosPackage.result.num_resources}, quantos de fato vieram na lista ${dadosPackage.result.resources.length} e o número de recursos que extraimos foi de ${fichasSalvas}`)
