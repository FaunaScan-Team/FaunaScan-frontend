import {AfterViewInit, Component, OnInit, ViewChild, inject, signal} from '@angular/core';
import {FormBuilder, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {RouterLink} from '@angular/router';
import {MatTableDataSource, MatTableModule} from '@angular/material/table';
import {MatPaginator, MatPaginatorModule} from '@angular/material/paginator';
import {MatSort, MatSortModule} from '@angular/material/sort';
import {MatDialog} from '@angular/material/dialog';
import {MatSnackBar} from '@angular/material/snack-bar';
import {AdminCatalogoService} from '../../servicios/admin-catalogo.service';
import {CloudinaryService} from '../../servicios/cloudinary.service';
import {Especie} from '../../models/especie';
import {Familia} from '../../models/familia';
import {CategoriaConservacion} from '../../models/categoria-conservacion';
import {DialogoConfirmar} from './dialogo-confirmar';

const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp'];
const TAMANO_MAXIMO_MB = 5;

// Gestión del catálogo (/admin/catalogo): especies, familias y categorías de conservación
@Component({
  selector: 'app-admin-catalogo',
  imports: [ReactiveFormsModule, RouterLink, MatTableModule, MatPaginatorModule, MatSortModule],
  templateUrl: './admin-catalogo.html',
  styleUrl: './admin.css',
})
export class AdminCatalogo implements OnInit, AfterViewInit {
  catalogoService: AdminCatalogoService = inject(AdminCatalogoService);
  cloudinaryService: CloudinaryService = inject(CloudinaryService);
  dialog: MatDialog = inject(MatDialog);
  snackBar: MatSnackBar = inject(MatSnackBar);
  fb: FormBuilder = inject(FormBuilder);

  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;

  // Pestaña visible: 'especies', 'familias' o 'categorias'
  pestana = signal('especies');
  // Formulario abierto: '' (ninguno), 'especies', 'familias' o 'categorias'
  formularioAbierto = signal('');
  error = signal('');
  guardando = signal(false);

  // Foto de la especie: la que ya tiene (al editar) y el archivo nuevo elegido
  fotoActual = signal('');
  nombreFoto = signal('');
  errorFoto = signal('');
  archivoFoto: File | null = null;

  columnasEspecies: string[] = ['imagenReferencia', 'nombreComun', 'nombreCientifico', 'nombreFamilia', 'nombreCategoria', 'acciones'];
  columnasSimples: string[] = ['nombre', 'descripcion', 'acciones'];
  especies = new MatTableDataSource<Especie>([]);
  familias = new MatTableDataSource<Familia>([]);
  categorias = new MatTableDataSource<CategoriaConservacion>([]);

  especieForm: FormGroup;
  simpleForm: FormGroup;

  constructor() {
    this.especieForm = this.fb.group({
      idEspecie: [0],
      nombreComun: ['', [Validators.required, Validators.maxLength(100)]],
      nombreCientifico: ['', [Validators.required, Validators.maxLength(150)]],
      idFamilia: [null, Validators.required],
      idCategoria: [null, Validators.required],
      pistasIdentificacion: ['', Validators.maxLength(500)],
    });
    this.simpleForm = this.fb.group({
      id: [0],
      nombre: ['', [Validators.required, Validators.maxLength(100)]],
      descripcion: ['', Validators.maxLength(255)],
    });
  }

  ngOnInit(): void {
    this.cargarEspecies();
    this.cargarFamilias();
    this.cargarCategorias();
  }

  ngAfterViewInit(): void {
    this.especies.paginator = this.paginator;
    this.especies.sort = this.sort;
  }

  cargarEspecies(): void {
    this.catalogoService.listEspecies().subscribe({
      next: data => this.especies.data = data,
      error: () => this.error.set('No se pudieron cargar las especies.'),
    });
  }

  cargarFamilias(): void {
    this.catalogoService.listFamilias().subscribe({
      next: data => this.familias.data = data,
      error: () => this.error.set('No se pudieron cargar las familias.'),
    });
  }

  cargarCategorias(): void {
    this.catalogoService.listCategorias().subscribe({
      next: data => this.categorias.data = data,
      error: () => this.error.set('No se pudieron cargar las categorías de conservación.'),
    });
  }

  cambiarPestana(pestana: string): void {
    this.pestana.set(pestana);
    this.cerrarFormulario();
  }

  cerrarFormulario(): void {
    this.formularioAbierto.set('');
  }

  // ---------- Especies ----------
  nuevaEspecie(): void {
    this.especieForm.reset({idEspecie: 0, nombreComun: '', nombreCientifico: '', idFamilia: null,
      idCategoria: null, pistasIdentificacion: ''});
    this.quitarFoto();
    this.fotoActual.set('');
    this.formularioAbierto.set('especies');
  }

  editarEspecie(especie: Especie): void {
    this.especieForm.reset({
      idEspecie: especie.idEspecie,
      nombreComun: especie.nombreComun,
      nombreCientifico: especie.nombreCientifico,
      idFamilia: especie.idFamilia,
      idCategoria: especie.idCategoria,
      pistasIdentificacion: especie.pistasIdentificacion,
    });
    this.quitarFoto();
    this.fotoActual.set(especie.imagenReferencia);
    this.formularioAbierto.set('especies');
  }

  elegirFoto(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    this.errorFoto.set('');
    if (!input.files || input.files.length === 0) return;
    const archivo = input.files[0];
    if (!TIPOS_FOTO.includes(archivo.type)) {
      this.errorFoto.set('Solo se permiten imágenes JPG, PNG o WEBP.');
      input.value = '';
      return;
    }
    if (archivo.size > TAMANO_MAXIMO_MB * 1024 * 1024) {
      this.errorFoto.set('La imagen pesa más de ' + TAMANO_MAXIMO_MB + ' MB.');
      input.value = '';
      return;
    }
    this.archivoFoto = archivo;
    this.nombreFoto.set(archivo.name);
  }

  quitarFoto(): void {
    this.archivoFoto = null;
    this.nombreFoto.set('');
    this.errorFoto.set('');
  }

  guardarEspecie(): void {
    if (this.especieForm.invalid || this.guardando()) {
      this.especieForm.markAllAsTouched();
      return;
    }
    const valores = this.especieForm.value;
    const especie = new Especie();
    especie.idEspecie = valores.idEspecie;
    especie.nombreComun = valores.nombreComun.trim();
    especie.nombreCientifico = valores.nombreCientifico.trim();
    especie.idFamilia = valores.idFamilia;
    especie.idCategoria = valores.idCategoria;
    especie.imagenReferencia = this.fotoActual();
    especie.pistasIdentificacion = valores.pistasIdentificacion;
    this.guardando.set(true);

    // Si eligió una foto nueva, primero se sube a Cloudinary y la especie se guarda con esa URL
    if (this.archivoFoto) {
      this.cloudinaryService.subir(this.archivoFoto).subscribe({
        next: url => {
          especie.imagenReferencia = url;
          this.enviarEspecie(especie);
        },
        error: () => {
          this.guardando.set(false);
          this.snackBar.open('No se pudo subir la foto a Cloudinary.', 'Cerrar', {duration: 4000});
        },
      });
    } else {
      this.enviarEspecie(especie);
    }
  }

  enviarEspecie(especie: Especie): void {
    const peticion = especie.idEspecie
      ? this.catalogoService.updateEspecie(especie)
      : this.catalogoService.insertEspecie(especie);
    peticion.subscribe({
      next: () => {
        this.guardadoCorrecto();
        this.quitarFoto();
        this.cargarEspecies();
      },
      error: err => this.errorAlGuardar(err.status),
    });
  }

  eliminarEspecie(especie: Especie): void {
    const dialogo = this.dialog.open(DialogoConfirmar, {
      data: {titulo: 'Eliminar especie', mensaje: 'Se eliminará "' + especie.nombreComun + '" del catálogo.', boton: 'Eliminar'},
    });
    dialogo.afterClosed().subscribe(acepto => {
      if (!acepto) return;
      this.catalogoService.deleteEspecie(especie.idEspecie).subscribe({
        next: () => {
          this.snackBar.open('Especie eliminada', 'Cerrar', {duration: 3000});
          this.cargarEspecies();
        },
        error: err => this.errorAlEliminar(err.status),
      });
    });
  }

  // ---------- Familias y categorías (mismo formulario: nombre y descripción) ----------
  nuevoSimple(): void {
    this.simpleForm.reset({id: 0, nombre: '', descripcion: ''});
    this.formularioAbierto.set(this.pestana());
  }

  editarFamilia(familia: Familia): void {
    this.simpleForm.reset({id: familia.idFamilia, nombre: familia.nombre, descripcion: familia.descripcion});
    this.formularioAbierto.set('familias');
  }

  editarCategoria(categoria: CategoriaConservacion): void {
    this.simpleForm.reset({id: categoria.idCategoria, nombre: categoria.nombre, descripcion: categoria.descripcion});
    this.formularioAbierto.set('categorias');
  }

  guardarSimple(): void {
    if (this.simpleForm.invalid || this.guardando()) {
      this.simpleForm.markAllAsTouched();
      return;
    }
    if (this.formularioAbierto() === 'familias') {
      this.guardarFamilia();
    } else {
      this.guardarCategoria();
    }
  }

  guardarFamilia(): void {
    const familia = new Familia();
    familia.idFamilia = this.simpleForm.value.id;
    familia.nombre = this.simpleForm.value.nombre.trim();
    familia.descripcion = this.simpleForm.value.descripcion;
    const peticion = familia.idFamilia
      ? this.catalogoService.updateFamilia(familia)
      : this.catalogoService.insertFamilia(familia);
    this.guardando.set(true);
    peticion.subscribe({
      next: () => {
        this.guardadoCorrecto();
        this.cargarFamilias();
      },
      error: err => this.errorAlGuardar(err.status),
    });
  }

  guardarCategoria(): void {
    const categoria = new CategoriaConservacion();
    categoria.idCategoria = this.simpleForm.value.id;
    categoria.nombre = this.simpleForm.value.nombre.trim();
    categoria.descripcion = this.simpleForm.value.descripcion;
    const peticion = categoria.idCategoria
      ? this.catalogoService.updateCategoria(categoria)
      : this.catalogoService.insertCategoria(categoria);
    this.guardando.set(true);
    peticion.subscribe({
      next: () => {
        this.guardadoCorrecto();
        this.cargarCategorias();
      },
      error: err => this.errorAlGuardar(err.status),
    });
  }

  eliminarFamilia(familia: Familia): void {
    const dialogo = this.dialog.open(DialogoConfirmar, {
      data: {titulo: 'Eliminar familia', mensaje: 'Se eliminará la familia "' + familia.nombre + '".', boton: 'Eliminar'},
    });
    dialogo.afterClosed().subscribe(acepto => {
      if (!acepto) return;
      this.catalogoService.deleteFamilia(familia.idFamilia).subscribe({
        next: () => {
          this.snackBar.open('Familia eliminada', 'Cerrar', {duration: 3000});
          this.cargarFamilias();
        },
        error: err => this.errorAlEliminar(err.status),
      });
    });
  }

  eliminarCategoria(categoria: CategoriaConservacion): void {
    const dialogo = this.dialog.open(DialogoConfirmar, {
      data: {titulo: 'Eliminar categoría', mensaje: 'Se eliminará la categoría "' + categoria.nombre + '".', boton: 'Eliminar'},
    });
    dialogo.afterClosed().subscribe(acepto => {
      if (!acepto) return;
      this.catalogoService.deleteCategoria(categoria.idCategoria).subscribe({
        next: () => {
          this.snackBar.open('Categoría eliminada', 'Cerrar', {duration: 3000});
          this.cargarCategorias();
        },
        error: err => this.errorAlEliminar(err.status),
      });
    });
  }

  // ---------- Mensajes ----------
  guardadoCorrecto(): void {
    this.guardando.set(false);
    this.cerrarFormulario();
    this.snackBar.open('Cambios guardados', 'Cerrar', {duration: 3000});
  }

  // 409: el backend no permite duplicados
  errorAlGuardar(status: number): void {
    this.guardando.set(false);
    this.snackBar.open(status === 409 ? 'Ya existe un registro con ese nombre.' : 'No se pudo guardar. Revisa los datos.',
      'Cerrar', {duration: 4000});
  }

  // 409: hay especies o avistamientos que lo usan
  errorAlEliminar(status: number): void {
    this.snackBar.open(status === 409 ? 'No se puede eliminar: hay registros que lo usan.' : 'No se pudo eliminar.',
      'Cerrar', {duration: 5000});
  }
}
