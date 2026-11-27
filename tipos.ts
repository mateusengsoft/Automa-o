
export interface Recurso {
  id: string;
  last_modified: string | null;
  name: string;
  package_id: string;
  url: string;
}

export interface RespostaResourceShow {
  help: string;
  success: boolean;
  result: Recurso;
}

export interface Colecao {
  id: string;
  name: string;
  title: string;
  num_resources: number;
  resources: Recurso[];
}

export interface RespostaPackageShow {
  help: string;
  success: boolean;
  result: Colecao;
}

export interface ResultadoBusca {
  count: number;
  results: Colecao[];
}

export interface RespostaPackageSearch {
  help: string;
  success: boolean;
  result: ResultadoBusca;
}

export interface ResumoColecao {
  colecao: string;
  noCatalogo: number;
  naLista: number;
  salvas: number;
  semData: number
}

export interface Portal{
  urlApi: string;
  fonte: string;
  buscas: string[];
  colecoesAvulsas: string [];
}