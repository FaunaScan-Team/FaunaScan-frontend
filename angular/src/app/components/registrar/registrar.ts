import { AfterViewInit, Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatFormField, MatInput, MatLabel } from '@angular/material/input';
import { MatSelect, MatOption } from '@angular/material/select';
import * as L from 'leaflet';
import { AvistamientoService } from '../../servicios/avistamiento.service';
import { EspecieService } from '../../servicios/especie.service';
import { CloudinaryService } from '../../servicios/cloudinary.service';
import { ImagenAvistamientoService } from '../../servicios/imagen-avistamiento.service';
import { AvistamientoDTO } from '../../models/avistamiento-dto';
import { Especie, NO_IDENTIFICADA } from '../../models/especie';
import { Ubicacion } from '../../models/ubicacion';
import { ColaOfflineService } from '../../servicios/cola-offline.service';
import { RegistroOffline } from '../../models/registro-offline';
import { IaService } from '../../servicios/ia.service';
import { LugarService } from '../../servicios/lugar.service';
import { ResultadoIdentificacion } from '../../models/resultado-identificacion';

// Copia de las especies para poder registrar sin conexión (HU-35)
const CLAVE_ESPECIES = 'faunascan-especies';
const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp'];
const TAMANO_MAXIMO_MB = 5;

/** Valida que la fecha elegida no sea posterior al momento actual. */
function fechaNoFutura(control: AbstractControl<string>): ValidationErrors | null {
  if (!control.value) return null;
  return new Date(control.value).getTime() > Date.now() ? { fechaFutura: true } : null;
}

/** Fecha y hora local en el formato que usa <input type="datetime-local">. */
function ahoraLocal(): string {
  const ahora = new Date();
  ahora.setMinutes(ahora.getMinutes() - ahora.getTimezoneOffset());
  return ahora.toISOString().slice(0, 16);
}

@Component({
  selector: 'app-registrar',
  imports: [ReactiveFormsModule, RouterLink, MatFormField, MatLabel, MatInput, MatSelect, MatOption],
  templateUrl: './registrar.html',
  styleUrl: './registrar.css',
})
export class Registrar implements OnInit, AfterViewInit, OnDestroy {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  protected readonly ruta = inject(ActivatedRoute);
  private readonly avistamientoService = inject(AvistamientoService);
  private readonly especieService = inject(EspecieService);
  private readonly cloudinaryService = inject(CloudinaryService);
  private readonly imagenService = inject(ImagenAvistamientoService);
  protected readonly colaOffline = inject(ColaOfflineService);
  private readonly iaService = inject(IaService);
  private readonly lugarService = inject(LugarService);

  protected readonly especies = signal<Especie[]>([]);
  protected readonly textoEspecie = signal('');
  protected readonly guardado = signal(false);
  protected readonly guardadoOffline = signal(false);
  protected readonly guardando = signal(false);
  protected readonly errorApi = signal('');
  protected readonly ubicando = signal(false);
  // HU-42: el nombre del lugar lo sugiere OpenStreetMap al marcar el punto (el usuario puede editarlo)
  protected readonly lugarSugerido = signal('');
  protected readonly errorUbicacion = signal('');
  protected readonly maxFecha = ahoraLocal();

  // HU-06: foto obligatoria en un registro nuevo
  protected readonly nombreFoto = signal('');
  // Vista previa de la foto (la misma imagen que se envía a la IA)
  protected readonly vistaPrevia = signal('');
  // HU-27/28/30: resultado de Gemini con las especies sugeridas
  protected readonly identificando = signal(false);
  protected readonly resultadoIa = signal<ResultadoIdentificacion | null>(null);
  protected readonly errorFoto = signal('');

  // Modo edición: /registrar/:id (HU-48)
  protected readonly edicion = signal(false);
  private avistamiento: AvistamientoDTO = new AvistamientoDTO();
  private idUbicacion = 0;
  private temporizador?: ReturnType<typeof setTimeout>;

  // HU-42: mapa para marcar el punto del avistamiento (Leaflet + OpenStreetMap)
  private mapa!: L.Map;
  private marcador: L.CircleMarker | null = null;

  protected readonly formulario = this.fb.group({
    especieId: this.fb.control<number | null>(null, Validators.required),
    fecha: [ahoraLocal(), [Validators.required, fechaNoFutura]],
    area: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(100)]],
    latitud: this.fb.control<number | null>(null, [Validators.required, Validators.min(-90), Validators.max(90)]),
    longitud: this.fb.control<number | null>(null, [Validators.required, Validators.min(-180), Validators.max(180)]),
    descripcion: ['', Validators.maxLength(500)],
    foto: this.fb.control<File | null>(null, Validators.required),
  });

  ngOnInit(): void {
    this.especieService.list().subscribe({
      next: (data) => {
        this.especies.set(data);
        localStorage.setItem(CLAVE_ESPECIES, JSON.stringify(data));
      },
      error: () => {
        // Sin conexión se usa la última lista descargada
        const copia = localStorage.getItem(CLAVE_ESPECIES);
        if (copia) {
          this.especies.set(JSON.parse(copia));
        } else {
          this.errorApi.set('No se pudo cargar la lista de especies.');
        }
      },
    });

    // Contrato con la selección de especie: /registrar?idEspecie=ID
    const idEspecie = Number(this.ruta.snapshot.queryParamMap.get('idEspecie'));
    if (idEspecie > 0) {
      this.formulario.controls.especieId.setValue(idEspecie);
    }

    const id = Number(this.ruta.snapshot.paramMap.get('id'));
    if (id > 0) {
      this.edicion.set(true);
      // Al editar, las fotos se administran en Observaciones: aquí no se pide otra
      this.formulario.controls.foto.clearValidators();
      this.formulario.controls.foto.updateValueAndValidity();
      this.cargarAvistamiento(id);
    }
  }

  ngAfterViewInit(): void {
    this.mapa = L.map('mapa-registro').setView([-9.19, -75.01], 5);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(this.mapa);
    this.mapa.on('click', (e: L.LeafletMouseEvent) => {
      this.formulario.patchValue({
        latitud: Number(e.latlng.lat.toFixed(6)),
        longitud: Number(e.latlng.lng.toFixed(6)),
      });
      this.formulario.controls.latitud.markAsTouched();
      this.formulario.controls.longitud.markAsTouched();
      this.moverMarcador(false);
      this.completarLugar(e.latlng.lat, e.latlng.lng);
    });
    this.moverMarcador(true);
  }

  // Pide a OpenStreetMap el nombre del lugar y llena "Área o lugar" (ej. "San Martín de Pangoa, Junín").
  // Solo lo llena si está vacío o si lo había llenado el mapa antes: no borra lo que escribió el usuario.
  private completarLugar(latitud: number, longitud: number): void {
    const area = this.formulario.controls.area;
    if (area.value.trim() !== '' && area.value !== this.lugarSugerido()) return;
    this.lugarService.buscarNombre(latitud, longitud).subscribe({
      next: (lugar) => {
        const d = lugar.address;
        if (!d) return;
        const localidad = d.village || d.town || d.city || d.municipality || d.county || '';
        const nombre = localidad && d.state ? localidad + ', ' + d.state : localidad || d.state || '';
        if (nombre) {
          this.lugarSugerido.set(nombre);
          area.setValue(nombre);
          area.markAsTouched();
        }
      },
      error: () => console.log('No se pudo obtener el nombre del lugar; se escribe a mano'),
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.temporizador);
    if (this.mapa) {
      this.mapa.remove();
    }
  }

  private cargarAvistamiento(id: number): void {
    this.avistamientoService.listId(id).subscribe({
      next: (data) => {
        this.avistamiento = data;
        this.idUbicacion = data.idUbicacion;
        this.formulario.patchValue({
          especieId: data.idEspecie,
          fecha: data.fechaAvistamiento ? data.fechaAvistamiento.slice(0, 16) : ahoraLocal(),
          descripcion: data.observaciones ? data.observaciones : '',
        });
        if (data.idUbicacion) {
          this.avistamientoService.listUbicacion(data.idUbicacion).subscribe({
            next: (u) => {
              this.formulario.patchValue({
                area: u.direccion ? u.direccion : '',
                latitud: u.latitud,
                longitud: u.longitud,
              });
              this.moverMarcador(true);
            },
          });
        }
      },
      error: () => this.errorApi.set('No se encontró el avistamiento o no tienes permiso para editarlo.'),
    });
  }

  /** Pone el punto en el mapa según la latitud y longitud del formulario. */
  protected moverMarcador(centrar: boolean): void {
    const { latitud, longitud } = this.formulario.getRawValue();
    if (!this.mapa || latitud == null || longitud == null
      || this.formulario.controls.latitud.invalid || this.formulario.controls.longitud.invalid) {
      return;
    }
    const punto = L.latLng(latitud, longitud);
    if (this.marcador) {
      this.marcador.setLatLng(punto);
    } else {
      this.marcador = L.circleMarker(punto, { radius: 9, color: '#ffffff', weight: 2, fillColor: '#2d6a4f', fillOpacity: 1 })
        .addTo(this.mapa);
    }
    if (centrar) {
      this.mapa.setView(punto, 13);
    }
  }

  protected seleccionarEspecie(id: number): void {
    this.formulario.controls.especieId.setValue(id);
    this.formulario.controls.especieId.markAsTouched();
    this.textoEspecie.set('');
  }

  // Buscador de especies: filtra por nombre común o científico, sin importar tildes ni mayúsculas
  protected escribirEspecie(evento: Event): void {
    this.textoEspecie.set((evento.target as HTMLInputElement).value);
  }

  // Opciones de la lista: las que coinciden con el buscador y, siempre, la especie ya elegida
  protected especiesFiltradas(): Especie[] {
    const texto = this.normalizar(this.textoEspecie());
    const elegida = this.formulario.controls.especieId.value;
    return this.especies().filter(e =>
      e.idEspecie === elegida ||
      (e.nombreCientifico !== NO_IDENTIFICADA &&
        this.normalizar(e.nombreComun + ' ' + e.nombreCientifico).includes(texto)));
  }

  protected especieElegida(): Especie | null {
    const id = this.formulario.controls.especieId.value;
    const especie = this.especies().find(e => e.idEspecie === id);
    return especie ? especie : null;
  }

  // Opción para un animal que no está en el catálogo o que no se reconoce
  protected noIdentificada(): Especie | null {
    const especie = this.especies().find(e => e.nombreCientifico === NO_IDENTIFICADA);
    return especie ? especie : null;
  }

  protected eligioNoIdentificada(): boolean {
    const especie = this.especieElegida();
    return especie !== null && especie.nombreCientifico === NO_IDENTIFICADA;
  }

  protected elegirNoIdentificada(): void {
    const especie = this.noIdentificada();
    if (especie) {
      this.seleccionarEspecie(especie.idEspecie);
    }
  }

  private normalizar(texto: string): string {
    return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  protected tieneError(campo: keyof typeof this.formulario.controls, error?: string): boolean {
    const control = this.formulario.controls[campo];
    if (!control.invalid || !control.touched) return false;
    return error ? control.hasError(error) : true;
  }

  protected elegirFoto(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const archivo = input.files ? input.files[0] : null;
    this.errorFoto.set('');
    this.formulario.controls.foto.markAsTouched();
    if (!archivo) return;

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
    this.formulario.controls.foto.setValue(archivo);
    this.nombreFoto.set(archivo.name);
    this.resultadoIa.set(null);
    // FileReader convierte la foto en texto (data URL) para verla y para enviarla a la IA
    const lector = new FileReader();
    lector.onload = () => this.vistaPrevia.set(String(lector.result));
    lector.readAsDataURL(archivo);
  }

  // HU-27/28/30: envía la foto a nuestra API (POST /ia/identificar-especie) y Gemini sugiere la especie
  protected identificarConIa(): void {
    if (!this.vistaPrevia() || this.identificando()) return;
    this.identificando.set(true);
    this.resultadoIa.set(null);
    this.iaService.identificar(this.vistaPrevia()).subscribe({
      next: (data) => {
        this.resultadoIa.set(data);
        this.identificando.set(false);
        // Si la confianza supera el umbral, se elige la especie sugerida; el usuario puede cambiarla (HU-29)
        if (data.estado === 'identificada' && data.especieSugerida) {
          this.seleccionarEspecie(data.especieSugerida.idEspecie);
        }
      },
      error: () => {
        this.identificando.set(false);
        this.errorFoto.set('No se pudo analizar la foto con la IA. Elige la especie de la lista.');
      },
    });
  }

  protected quitarFoto(): void {
    this.nombreFoto.set('');
    this.vistaPrevia.set('');
    this.resultadoIa.set(null);
    this.formulario.controls.foto.setValue(null);
    this.formulario.controls.foto.markAsTouched();
  }

  protected usarUbicacion(): void {
    if (!navigator.geolocation) {
      this.errorUbicacion.set('Tu navegador no permite obtener la ubicación. Marca el punto en el mapa o escribe las coordenadas.');
      return;
    }
    this.ubicando.set(true);
    this.errorUbicacion.set('');
    navigator.geolocation.getCurrentPosition(
      (posicion) => {
        this.formulario.patchValue({
          latitud: Number(posicion.coords.latitude.toFixed(6)),
          longitud: Number(posicion.coords.longitude.toFixed(6)),
        });
        this.moverMarcador(true);
        this.ubicando.set(false);
        this.completarLugar(posicion.coords.latitude, posicion.coords.longitude);
      },
      () => {
        // El navegador solo da la ubicación en páginas HTTPS (o localhost) y si el usuario da permiso
        this.errorUbicacion.set('No se pudo obtener la ubicación (el GPS solo funciona con HTTPS y con permiso). Marca el punto en el mapa o escribe las coordenadas.');
        this.ubicando.set(false);
      },
    );
  }

  protected guardar(): void {
    if (this.formulario.invalid || this.guardando()) {
      this.formulario.markAllAsTouched();
      return;
    }
    this.errorApi.set('');
    const valores = this.formulario.getRawValue();

    // HU-35: sin conexión, un registro nuevo se guarda en la cola local y se sincroniza después
    if (!navigator.onLine && !this.edicion()) {
      this.guardarSinConexion();
      return;
    }
    this.guardando.set(true);

    // Registro nuevo: primero la foto a Cloudinary. Si falla, no se guarda nada en la API.
    if (!this.edicion() && valores.foto) {
      this.cloudinaryService.subir(valores.foto).subscribe({
        next: (url) => this.guardarAvistamiento(url),
        error: (err) => {
          this.guardando.set(false);
          if (err.status === 0) {
            this.guardarSinConexion();
            return;
          }
          this.errorApi.set(this.cloudinaryService.mensajeError(err));
        },
      });
    } else {
      this.guardarAvistamiento('');
    }
  }

  // Guarda la ubicación, luego el avistamiento y, si hay foto, su URL en nuestra API
  private guardarAvistamiento(rutaFoto: string): void {
    const valores = this.formulario.getRawValue();
    const ubicacion = new Ubicacion();
    ubicacion.idUbicacion = this.idUbicacion;
    ubicacion.latitud = valores.latitud!;
    ubicacion.longitud = valores.longitud!;
    ubicacion.direccion = valores.area.trim();
    const peticionUbicacion = this.edicion() && this.idUbicacion
      ? this.avistamientoService.updateUbicacion(ubicacion)
      : this.avistamientoService.insertUbicacion(ubicacion);

    // 1) Se guarda la ubicación; 2) con el idUbicacion que devuelve, se guarda el avistamiento
    peticionUbicacion.subscribe({
      next: (u) => {
        const av = this.avistamiento;
        av.idEspecie = valores.especieId!;
        av.idUbicacion = u.idUbicacion;
        // El backend usa LocalDateTime: "2026-11-19T10:30:00", sin zona horaria
        av.fechaAvistamiento = valores.fecha + ':00';
        av.observaciones = valores.descripcion.trim();
        const peticionAvistamiento = this.edicion()
          ? this.avistamientoService.update(av)
          : this.avistamientoService.insert(av);
        peticionAvistamiento.subscribe({
          next: (guardado) => this.avistamientoGuardado(guardado.idAvistamiento, rutaFoto),
          error: (err) => this.errorAlGuardar(err.status),
        });
      },
      error: (err) => this.errorAlGuardar(err.status),
    });
  }

  // Después de guardar: la foto (si hay) y el paso siguiente
  private avistamientoGuardado(idAvistamiento: number, rutaFoto: string): void {
    if (rutaFoto) {
      // La foto queda como principal del avistamiento (POST /avistamientos/{id}/imagenes)
      this.imagenService.insert(idAvistamiento, rutaFoto, true).subscribe({
        error: () => this.errorApi.set('El avistamiento se guardó, pero no su foto. Agrégala en Observaciones.'),
      });
    }
    this.guardado.set(true);
    this.guardando.set(false);
    // Nuevo registro: sigue con las observaciones (clima y notas). Edición: vuelve al historial.
    this.temporizador = setTimeout(() => this.edicion()
      ? this.router.navigate(['/historial'])
      : this.router.navigate(['/observaciones'], { queryParams: { id: idAvistamiento } }), 1200);
  }

  private errorAlGuardar(status: number): void {
    this.guardando.set(false);
    // status 0: no hubo respuesta (se cortó la red). Un registro nuevo pasa a la cola local.
    if (status === 0 && !this.edicion()) {
      this.guardarSinConexion();
      return;
    }
    this.errorApi.set(status === 400
      ? 'Revisa los datos: la API rechazó el registro.'
      : 'No se pudo guardar el avistamiento. Intenta de nuevo.');
  }

  private guardarSinConexion(): void {
    const valores = this.formulario.getRawValue();
    const registro = new RegistroOffline();
    registro.latitud = valores.latitud!;
    registro.longitud = valores.longitud!;
    registro.direccion = valores.area.trim();
    registro.idEspecie = valores.especieId!;
    registro.fechaAvistamiento = valores.fecha + ':00';
    registro.observaciones = valores.descripcion.trim();
    this.colaOffline.agregar(registro);

    this.guardado.set(true);
    this.guardadoOffline.set(true);
    // Sin conexión no se puede ir a observaciones (necesita el id que da la API): vuelve al formulario limpio
    this.temporizador = setTimeout(() => {
      this.guardado.set(false);
      this.guardadoOffline.set(false);
      this.quitarFoto();
      this.formulario.reset({ especieId: null, fecha: ahoraLocal(), area: '', latitud: null, longitud: null, descripcion: '', foto: null });
    }, 2500);
  }
}
