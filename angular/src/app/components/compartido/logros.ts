import {ProgresoUsuario} from '../../models/progreso-usuario';

// Insignias de los paneles y de mi contribución, calculadas con los totales que devuelve el backend
export interface Logro {
  icono: string; // ruta de la imagen en assets/images/iconos
  titulo: string;
  detalle: string;
  alcanzado: boolean;
}

export function calcularLogros(progreso: ProgresoUsuario, validados: number): Logro[] {
  const total = progreso.totalAvistamientos;
  return [
    {icono: 'assets/images/iconos/logro-primer-avistamiento.png', titulo: 'Primer avistamiento', detalle: 'Registraste tu primer animal', alcanzado: total >= 1},
    {icono: 'assets/images/iconos/logro-observador.png', titulo: 'Observador constante', detalle: '5 avistamientos registrados', alcanzado: total >= 5},
    {icono: 'assets/images/iconos/logro-explorador-especies.png', titulo: 'Explorador de especies', detalle: '3 especies distintas', alcanzado: progreso.especiesRegistradas >= 3},
    {icono: 'assets/images/iconos/logro-recorre-pais.png', titulo: 'Recorre el país', detalle: '3 zonas visitadas', alcanzado: progreso.zonasVisitadas >= 3},
    {icono: 'assets/images/iconos/logro-dato-confiable.png', titulo: 'Dato confiable', detalle: '3 registros validados por un investigador', alcanzado: validados >= 3},
    {icono: 'assets/images/iconos/logro-centinela.png', titulo: 'Centinela', detalle: '10 avistamientos registrados', alcanzado: total >= 10},
  ];
}

// Próxima meta de avistamientos, para la barra de progreso
export function siguienteMeta(total: number): number {
  const metas = [1, 5, 10, 25, 50, 100];
  const meta = metas.find(m => total < m);
  return meta !== undefined ? meta : total;
}
