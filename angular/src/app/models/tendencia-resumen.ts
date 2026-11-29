// HU-57: cifras del panel de tendencias, calculadas con los datos que devuelve /reportes/tendencias
export class ResumenTendencia {
  totalAvistamientos: number = 0;
  totalEspecies: number = 0;
  mesPico: string = '';
  totalMesPico: number = 0;
  mesActual: string = '';
  totalMesActual: number = 0;
  mesAnterior: string = '';
  totalMesAnterior: number = 0;
}

// HU-57: cuántos avistamientos tuvo una especie el mes anterior y el último mes
export class CambioEspecie {
  nombreComun: string = '';
  anterior: number = 0;
  actual: number = 0;
}
