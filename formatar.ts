const TRES_HORAS_EM_MS = 3 * 60 * 60 * 1000;
export function limparNome(name: string): string {
  const nameSemAcento = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return nameSemAcento.replace(/[^a-zA-Z0-9]+/g, "_");
}
export function paraBrasilia(dataUTC: Date): Date {
  
  return new Date(dataUTC.getTime() - TRES_HORAS_EM_MS);
}

export function doisDigitos(numero: number): string {
    
  return String(numero).padStart(2, "0");
}
