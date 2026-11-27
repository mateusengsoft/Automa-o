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

interface ResultadoBusca{
    count: number
    results: Colecao[]
}

interface RespostaPackageSearch{
    help: string;
  success: boolean;
  result: ResultadoBusca;

}

const URL_API = "https://dadosabertos.aneel.gov.br/api/3/action";
const TRES_HORAS_EM_MS = 3 * 60 * 60 * 1000;
const FONTE = "aneel-dados-abertos";
const GRUPO= 'tarifas'

function paraBrasilia(dataUTC: Date): Date {
  return new Date(dataUTC.getTime() - TRES_HORAS_EM_MS);
}

function doisDigitos(numero: number): string {
  return String(numero).padStart(2, "0");
}

async function chamarApi(acao: string, parametros: string): Promise<string> {
  const urlCompleta = `${URL_API}/${acao}?${parametros}`;
  console.log(urlCompleta);

  const resposta = await fetch(urlCompleta);

  if (!resposta.ok) {
    throw new Error(`${acao} falhou com status ${resposta.status}`);
  }

  return await resposta.text();
}


function limparNome(name: string): string {
  const nameSemAcento = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return nameSemAcento.replace(/[^a-zA-Z0-9]+/g, "_");
}

async function salvarRecurso(
  idRecurso: string,
  pastaColecao: string,
): Promise<void> {
   const textoRecurso = await chamarApi("resource_show", `id=${idRecurso}`);
  const dados: RespostaResourceShow = JSON.parse(textoRecurso);

  console.log(`id: ${dados.result.id}`);
  console.log(`last_modified: ${dados.result.last_modified}`);
  console.log(`name: ${dados.result.name}`);
  console.log(`package_id: ${dados.result.package_id}`);
  console.log(`url: ${dados.result.url}`);

 let ultimaModificacao = dados.result.last_modified;
if (idRecurso === 'e6cb4eb6-3ddb-4fc7-8780-29645f9b35cf') ultimaModificacao = null

  let dataBrasilia: Date

  if (ultimaModificacao === null) {
   dataBrasilia = agoraBrasilia
   console.log("O recurso não tinha data de modificação portanto usamos a data de extração")
  }else{
     const ultimaModificacaoUtc = ultimaModificacao + "Z";
     const data = new Date(ultimaModificacaoUtc);
    dataBrasilia = paraBrasilia(data);

  }

 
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

async function salvarColecao(idColecao: string): Promise <void>{
    const textoColecao = await chamarApi("package_show", `id=${idColecao}`);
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

let fichasSalvas =0
for (const item of dadosPackage.result.resources) {
 try{ await   salvarRecurso(item.id,pastaColecao)
  fichasSalvas +=1
}catch(error){
    console.log(`ERRO no recurso ${item.id}: ${error}`)
}   
}

console.log(`O número de recursos que a Api diz ter é de ${dadosPackage.result.num_resources}, quantos de fato vieram na lista ${dadosPackage.result.resources.length} e o número de recursos que extraimos foi de ${fichasSalvas}`)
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

const textoRespostaBusca = await chamarApi('package_search',`rows=1000&fq=groups:${GRUPO}`)
const dadosRespostaBusca: RespostaPackageSearch = JSON.parse(textoRespostaBusca)

console.log(dadosRespostaBusca.result.count)
for (const colecao of dadosRespostaBusca.result.results){
   await salvarColecao(colecao.name)


}
