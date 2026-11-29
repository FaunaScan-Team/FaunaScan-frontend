
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDialog } from '@angular/material/dialog';
import { DialogoConfirmar } from '../admin/dialogo-confirmar';

import {
  AvistamientoApi,
  DecisionValidacion,
  ValidacionService
} from '../../servicios/validacion.service';
import { ImagenAvistamientoService } from '../../servicios/imagen-avistamiento.service';
import { AvistamientoService } from '../../servicios/avistamiento.service';
import { EspecieService } from '../../servicios/especie.service';
import { Especie, NO_IDENTIFICADA } from '../../models/especie';

@Component({
  selector: 'app-detalle-verificacion',
  imports: [DatePipe, RouterLink, MatSnackBarModule],
  templateUrl: './detalle-verificacion.html',
  styleUrl: './detalle-verificacion.css',
})
export class DetalleVerificacion implements OnInit {
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly validacionService = inject(ValidacionService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly imagenService = inject(ImagenAvistamientoService);
  private readonly avistamientoService = inject(AvistamientoService);
  private readonly especieService = inject(EspecieService);

  registro: AvistamientoApi | null = null;
  // Evidencia para decidir: la foto principal y el lugar del avistamiento
  fotoPrincipal = '';
  lugar = '';
  cargando = false;
  procesando = false;
  error = '';
  // Catálogo para corregir la especie y la especie elegida en la lista
  especies: Especie[] = [];
  especieNueva = 0;

  ngOnInit(): void {
    const parametro = this.ruta.snapshot.paramMap.get('id');
    const id = Number(parametro);

    if (parametro === null || !Number.isInteger(id) || id <= 0) {
      this.error = 'El identificador del avistamiento no es válido.';
      return;
    }

    this.cargarDetalle(id);
    this.cargarEspecies();
  }

  // Lista del catálogo (sin la opción "Especie no identificada")
  cargarEspecies(): void {
    this.especieService.list().subscribe({
      next: (data) => {
        this.especies = data.filter(e => e.nombreCientifico !== NO_IDENTIFICADA);
        this.cdr.markForCheck();
      }
    });
  }

  // true si el voluntario registró el animal como "Especie no identificada"
  esNoIdentificada(): boolean {
    return this.registro !== null && this.registro.nombreCientifico === NO_IDENTIFICADA;
  }

  elegirEspecie(evento: Event): void {
    this.especieNueva = Number((evento.target as HTMLSelectElement).value);
  }

  // HU-29/HU-50: asigna la especie correcta al avistamiento
  cambiarEspecie(): void {
    const avistamiento = this.registro;
    if (!avistamiento || this.especieNueva === 0 || this.procesando) {
      return;
    }
    this.procesando = true;
    this.validacionService.cambiarEspecie(avistamiento.idAvistamiento, this.especieNueva).subscribe({
      next: (actualizado) => {
        this.registro = actualizado;
        this.especieNueva = 0;
        this.procesando = false;
        this.snackBar.open('Especie actualizada: ' + actualizado.nombreEspecie, 'Cerrar', { duration: 3000 });
        this.cdr.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.procesando = false;
        this.error = this.obtenerMensajeError(error);
        this.cdr.markForCheck();
      }
    });
  }

  cargarDetalle(id: number): void {
    this.cargando = true;
    this.error = '';

    this.validacionService.obtenerDetalle(id).subscribe({
      next: (avistamiento) => {
        this.registro = avistamiento;
        this.cargando = false;
        this.cdr.markForCheck();
        this.cargarFoto(id);
        this.cargarLugar(avistamiento.idUbicacion);
      },
      error: (error: HttpErrorResponse) => {
        this.registro = null;
        this.cargando = false;
        this.error = this.obtenerMensajeError(error);
        this.cdr.markForCheck();
      }
    });
  }

  // GET /avistamientos/{id}/imagenes: se muestra la principal (o la primera)
  cargarFoto(id: number): void {
    this.imagenService.list(id).subscribe({
      next: (imagenes) => {
        const principal = imagenes.find(imagen => imagen.esPrincipal);
        if (principal) {
          this.fotoPrincipal = principal.rutaImagen;
        } else if (imagenes.length > 0) {
          this.fotoPrincipal = imagenes[0].rutaImagen;
        }
        this.cdr.markForCheck();
      }
    });
  }

  // GET /ubicaciones/{id}: nombre del lugar y coordenadas
  cargarLugar(idUbicacion: number): void {
    this.avistamientoService.listUbicacion(idUbicacion).subscribe({
      next: (ubicacion) => {
        this.lugar = ubicacion.direccion + ' (' + ubicacion.latitud + ', ' + ubicacion.longitud + ')';
        this.cdr.markForCheck();
      }
    });
  }

  // HU-50: antes de validar o rechazar se pide confirmación
  resolver(estado: DecisionValidacion): void {
    const avistamiento = this.registro;

    if (!avistamiento || this.procesando) {
      return;
    }

    if ((avistamiento.estadoValidacion || '').toLowerCase() !== 'pendiente') {
      this.error = 'Este avistamiento ya no está pendiente.';
      return;
    }

    const validar = estado === 'validado';
    const dialogo = this.dialog.open(DialogoConfirmar, {
      data: {
        titulo: validar ? 'Confirmar validación' : 'Confirmar rechazo',
        mensaje: (validar ? '¿Confirmas la validación del registro #' : '¿Confirmas el rechazo del registro #')
          + avistamiento.idAvistamiento + '? Se notificará al autor del avistamiento.',
        boton: validar ? 'Validar' : 'Rechazar'
      }
    });
    dialogo.afterClosed().subscribe(acepto => {
      if (acepto) {
        this.enviarDecision(avistamiento, estado);
      }
    });
  }

  private enviarDecision(avistamiento: AvistamientoApi, estado: DecisionValidacion): void {
    this.procesando = true;
    this.error = '';

    this.validacionService
      .resolver(avistamiento.idAvistamiento, estado)
      .subscribe({
        next: () => {
          this.procesando = false;

          const mensaje = estado === 'validado'
            ? 'Avistamiento validado correctamente.'
            : 'Avistamiento rechazado correctamente.';

          this.snackBar.open(mensaje, 'Cerrar', {
            duration: 4000
          });

          void this.router.navigate(['/verificar']);
        },
        error: (error: HttpErrorResponse) => {
          this.procesando = false;
          this.error = this.obtenerMensajeError(error);
          this.cdr.markForCheck();

          this.snackBar.open(this.error, 'Cerrar', {
            duration: 5000
          });
        }
      });
  }

  private obtenerMensajeError(error: HttpErrorResponse): string {
    if (error.status === 0) {
      return 'No hay conexión con el backend de FaunaScan.';
    }

    if (error.status === 401) {
      return 'Tu sesión ha vencido. Inicia sesión nuevamente.';
    }

    if (error.status === 403) {
      return 'No tienes permiso para validar este avistamiento.';
    }

    if (error.status === 404) {
      return 'El avistamiento solicitado no existe.';
    }

    if (error.status === 409) {
      return 'Este avistamiento ya fue procesado.';
    }

    return 'No fue posible completar la operación.';
  }
}
