
import { DatePipe, formatDate } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  AfterViewInit,
  Component,
  OnInit,
  ViewChild,
  inject
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { DialogoConfirmar } from '../admin/dialogo-confirmar';

import {
  MatTableDataSource,
  MatTableModule
} from '@angular/material/table';
import {
  MatPaginator,
  MatPaginatorModule
} from '@angular/material/paginator';
import {
  MatSort,
  MatSortModule
} from '@angular/material/sort';
import {
  MatSnackBar,
  MatSnackBarModule
} from '@angular/material/snack-bar';

import {
  AvistamientoApi,
  DecisionValidacion,
  ValidacionService
} from '../../servicios/validacion.service';

@Component({
  selector: 'app-verificar-avistamientos',
  imports: [
    DatePipe,
    RouterLink,
    ReactiveFormsModule,
    MatTableModule,
    MatPaginatorModule,
    MatSortModule,
    MatSnackBarModule
  ],
  templateUrl: './verificar-avistamientos.html',
  styleUrl: './verificar-avistamientos.css',
})
export class VerificarAvistamientos
  implements OnInit, AfterViewInit {

  private readonly validacionService = inject(ValidacionService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog);
  private readonly fb = inject(FormBuilder);
  // Fecha de hoy (AAAA-MM-DD) para que los filtros no acepten fechas futuras
  readonly hoy = formatDate(new Date(), 'yyyy-MM-dd', 'en-US');

  @ViewChild(MatPaginator)
  paginator!: MatPaginator;

  @ViewChild(MatSort)
  sort!: MatSort;

  columnas: string[] = [
    'evidencia',
    'idAvistamiento',
    'nombreEspecie',
    'nombreUsuario',
    'direccion',
    'fechaAvistamiento',
    'estadoValidacion',
    'acciones'
  ];

  dataSource = new MatTableDataSource<AvistamientoApi>([]);

  // HU-50: todos los pendientes que trajo la API; los filtros se aplican sobre esta lista
  todos: AvistamientoApi[] = [];
  filtrosForm: FormGroup = this.fb.group({
    usuario: [''],
    desde: [''],
    hasta: [''],
    foto: ['todos'],
    orden: ['reciente']
  });

  cargando = false;
  procesandoId: number | null = null;
  error = '';

  ngOnInit(): void {
    this.cargarPendientes();
    this.filtrosForm.valueChanges.subscribe(() => this.aplicarFiltros());
  }

  ngAfterViewInit(): void {
    this.dataSource.paginator = this.paginator;
    this.dataSource.sort = this.sort;
  }

  cargarPendientes(): void {
    this.cargando = true;
    this.error = '';

    this.validacionService.obtenerPendientes().subscribe({
      next: (registros: AvistamientoApi[]) => {
        this.todos = registros;
        this.aplicarFiltros();
        this.cargando = false;
      },
      error: (error: HttpErrorResponse) => {
        this.cargando = false;
        this.error = this.obtenerMensajeError(error);
      }
    });
  }

  // Filtros de la bandeja: quién registró, rango de fechas, con o sin foto y orden
  aplicarFiltros(): void {
    const f = this.filtrosForm.value;
    const texto = (f.usuario || '').trim().toLowerCase();
    const lista = this.todos.filter(av => {
      const fecha = (av.fechaAvistamiento || '').substring(0, 10);
      if (texto && !(av.nombreUsuario || '').toLowerCase().includes(texto)) return false;
      if (f.desde && fecha < f.desde) return false;
      if (f.hasta && fecha > f.hasta) return false;
      if (f.foto === 'con' && !av.rutaImagen) return false;
      if (f.foto === 'sin' && av.rutaImagen) return false;
      return true;
    });
    if (f.orden === 'especie') {
      lista.sort((a, b) => (a.nombreEspecie || '').localeCompare(b.nombreEspecie || '', 'es'));
    } else if (f.orden === 'antiguo') {
      lista.sort((a, b) => (a.fechaAvistamiento || '').localeCompare(b.fechaAvistamiento || ''));
    } else {
      lista.sort((a, b) => (b.fechaAvistamiento || '').localeCompare(a.fechaAvistamiento || ''));
    }
    this.dataSource.data = lista;
  }

  limpiarFiltros(): void {
    this.filtrosForm.reset({usuario: '', desde: '', hasta: '', foto: 'todos', orden: 'reciente'});
  }

  // HU-50: confirmar antes de validar o rechazar
  resolver(id: number, estado: DecisionValidacion): void {
    if (this.procesandoId !== null) {
      return;
    }
    const validar = estado === 'validado';
    const dialogo = this.dialog.open(DialogoConfirmar, {
      data: {
        titulo: validar ? 'Confirmar validación' : 'Confirmar rechazo',
        mensaje: (validar ? '¿Confirmas la validación del registro #' : '¿Confirmas el rechazo del registro #')
          + id + '? Se notificará al autor del avistamiento.',
        boton: validar ? 'Validar' : 'Rechazar'
      }
    });
    dialogo.afterClosed().subscribe(acepto => {
      if (acepto) {
        this.enviarDecision(id, estado);
      }
    });
  }

  private enviarDecision(id: number, estado: DecisionValidacion): void {
    this.procesandoId = id;
    this.error = '';

    this.validacionService.resolver(id, estado).subscribe({
      next: () => {
        this.procesandoId = null;

        const mensaje = estado === 'validado'
          ? 'Avistamiento validado correctamente.'
          : 'Avistamiento rechazado correctamente.';

        this.snackBar.open(mensaje, 'Cerrar', {
          duration: 4000
        });

        this.cargarPendientes();
      },
      error: (error: HttpErrorResponse) => {
        this.procesandoId = null;
        this.error = this.obtenerMensajeError(error);

        this.snackBar.open(this.error, 'Cerrar', {
          duration: 5000
        });
      }
    });
  }

  private obtenerMensajeError(error: HttpErrorResponse): string {
    if (error.status === 0) {
      return 'No se pudo conectar con el backend. Verifica que Spring Boot esté ejecutándose.';
    }

    if (error.status === 401) {
      return 'Tu sesión ha vencido. Inicia sesión nuevamente.';
    }

    if (error.status === 403) {
      return 'No tienes permisos para validar avistamientos.';
    }

    if (error.status === 404) {
      return 'El avistamiento solicitado no existe.';
    }

    if (error.status === 409) {
      return 'El avistamiento ya fue validado o rechazado.';
    }

    return 'Ocurrió un error al consultar o validar el avistamiento.';
  }
}
