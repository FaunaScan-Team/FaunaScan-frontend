import { Routes } from '@angular/router';
import { authGuard, investigadorGuard } from './guards/auth.guard';
import { DetalleAvistamiento } from './components/detalle-avistamiento/detalle-avistamiento';
import { Historial } from './components/historial/historial';
import { MiContribucion } from './components/mi-contribucion/mi-contribucion';
import { PanelInvestigador } from './components/paneles/panel-investigador';
import { PanelVoluntario } from './components/paneles/panel-voluntario';
import { ResumenMensual } from './components/resumen-mensual/resumen-mensual';
import { ReportesBiodiversidad } from './components/reportes-api/reportes-biodiversidad';
import { TendenciasBiodiversidad } from './components/reportes-api/tendencias-biodiversidad';
import { MisReportes } from './components/mis-reportes-api/mis-reportes';
import { ReporteCompartido } from './components/mis-reportes-api/reporte-compartido';

// Rutas de historial, paneles y reportes
export const rutasPaneles: Routes = [
  { path: 'historial', component: Historial, canActivate: [authGuard], title: 'Historial | FaunaScan Perú' },
  { path: 'avistamientos/:id', component: DetalleAvistamiento, canActivate: [authGuard], title: 'Detalle de avistamiento | FaunaScan Perú' },
  { path: 'panel/voluntario', component: PanelVoluntario, canActivate: [authGuard], title: 'Panel del voluntario | FaunaScan Perú' },
  { path: 'panel/investigador', component: PanelInvestigador, canActivate: [investigadorGuard], title: 'Panel del investigador | FaunaScan Perú' },
  { path: 'resumen', component: ResumenMensual, canActivate: [investigadorGuard], title: 'Resumen mensual | FaunaScan Perú' },
  { path: 'reportes', component: ReportesBiodiversidad, canActivate: [investigadorGuard], title: 'Reportes | FaunaScan Perú' },
{ path: 'tendencias', component: TendenciasBiodiversidad, canActivate: [investigadorGuard], title: 'Tendencias | FaunaScan Perú' },
  { path: 'mis-reportes', component: MisReportes, canActivate: [investigadorGuard], title: 'Mis reportes | FaunaScan Perú' },
  { path: 'mis-reportes/:id', component: ReporteCompartido, canActivate: [investigadorGuard], title: 'Reporte guardado | FaunaScan Perú' },
  { path: 'reportes/compartido/:token', component: ReporteCompartido, canActivate: [authGuard], title: 'Reporte compartido | FaunaScan Perú' },
  { path: 'mi-contribucion', component: MiContribucion, canActivate: [authGuard], title: 'Mi contribución | FaunaScan Perú' },
];
