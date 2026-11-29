import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  ActividadesApiService,
  ActividadRecienteApi
} from '../../servicios/actividades-api.service';

// HU-21: actividad de la comunidad como un feed de publicaciones
@Component({
  selector: 'app-actividades-recientes',
  imports: [RouterLink],
  templateUrl: './actividades-recientes.html',
  styleUrl: './actividades-recientes.css',
})
export class ActividadesRecientes implements OnInit {

  private readonly actividadesApi = inject(ActividadesApiService);
  private readonly cdr = inject(ChangeDetectorRef);

  registros: ActividadRecienteApi[] = [];
  estados: string[] = [];
  estadoFiltro = '';

  cargando = false;
  error = '';

  ngOnInit(): void {
    this.cargarActividades();
  }

  cargarActividades(): void {
    this.cargando = true;
    this.error = '';

    this.actividadesApi.obtenerRecientes().subscribe({
      next: (datos) => {
        this.registros = [...datos].sort(
          (a, b) =>
            new Date(b.fechaAvistamiento).getTime() -
            new Date(a.fechaAvistamiento).getTime()
        );
        // Los filtros salen de los estados que trae la propia lista
        this.estados = [...new Set(this.registros.map(r => r.estadoConservacion || 'Sin categoría'))];
        this.cargando = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.registros = [];
        this.cargando = false;
        this.error = 'No se pudieron cargar las actividades desde la API.';
        this.cdr.markForCheck();
      }
    });
  }

  // Filtro por estado de conservación, sobre la lista que ya llegó
  filtrar(estado: string): void {
    this.estadoFiltro = estado;
  }

  visibles(): ActividadRecienteApi[] {
    if (!this.estadoFiltro) {
      return this.registros;
    }
    return this.registros.filter(r => (r.estadoConservacion || 'Sin categoría') === this.estadoFiltro);
  }

  nombreCompleto(actividad: ActividadRecienteApi): string {
    const nombre = [actividad.nombreUsuario, actividad.apellidoUsuario]
      .filter(Boolean).join(' ').trim();
    return nombre || 'Usuario no identificado';
  }

  iniciales(actividad: ActividadRecienteApi): string {
    const nombre = (actividad.nombreUsuario || '').charAt(0);
    const apellido = (actividad.apellidoUsuario || '').charAt(0);
    return (nombre + apellido).toUpperCase() || '?';
  }

  textoRol(rol: string | null): string {
    if (rol === 'ROLE_INVESTIGADOR') return 'Investigador';
    if (rol === 'ROLE_ADMIN') return 'Administrador';
    return 'Voluntario';
  }

  // "hace X días" a partir de la fecha del avistamiento
  haceCuanto(fecha: string): string {
    if (!fecha) return 'Sin fecha';
    const minutos = Math.floor((Date.now() - new Date(fecha).getTime()) / 60000);
    if (minutos < 60) return 'Hace ' + Math.max(minutos, 1) + ' min';
    const horas = Math.floor(minutos / 60);
    if (horas < 24) return 'Hace ' + horas + (horas === 1 ? ' hora' : ' horas');
    const dias = Math.floor(horas / 24);
    return 'Hace ' + dias + (dias === 1 ? ' día' : ' días');
  }

  // Clase de color de la etiqueta según el estado de conservación
  claseEstado(estado: string): string {
    const texto = (estado || '').toLowerCase();
    if (texto.startsWith('en peligro')) return 'estado--rojo';
    if (texto === 'vulnerable') return 'estado--naranja';
    if (texto === 'casi amenazado') return 'estado--amarillo';
    if (texto === 'preocupación menor') return 'estado--verde';
    return 'estado--gris';
  }
}
