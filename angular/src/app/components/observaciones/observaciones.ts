import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Clima } from '../../models/avistamiento';
import { AvistamientoDTO } from '../../models/avistamiento-dto';
import { AvistamientoService } from '../../servicios/avistamiento.service';
import { AdjuntarFoto } from '../adjuntar-foto/adjuntar-foto';

interface OpcionClima {
  valor: Clima;
  icono: string;
}

@Component({
  selector: 'app-observaciones',
  imports: [ReactiveFormsModule, RouterLink, AdjuntarFoto],
  templateUrl: './observaciones.html',
  styleUrl: './observaciones.css',
})
export class Observaciones implements OnInit, OnDestroy {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);
  private readonly avistamientoService = inject(AvistamientoService);

  protected readonly climas: readonly OpcionClima[] = [
    { valor: 'Soleado', icono: 'assets/images/iconos/clima-soleado.png' },
    { valor: 'Parcial nublado', icono: 'assets/images/iconos/clima-parcial.png' },
    { valor: 'Lluvioso', icono: 'assets/images/iconos/clima-lluvioso.png' },
    { valor: 'Nublado', icono: 'assets/images/iconos/clima-nublado.png' },
    { valor: 'Ventoso', icono: 'assets/images/iconos/clima-ventoso.png' },
    { valor: 'Tormenta', icono: 'assets/images/iconos/clima-tormenta.png' },
    { valor: 'Frío intenso', icono: 'assets/images/iconos/clima-frio.png' },
    { valor: 'Caluroso', icono: 'assets/images/iconos/clima-caluroso.png' },
  ];

  protected readonly formulario = this.fb.group({
    clima: this.fb.control<Clima | null>(null),
    temperatura: this.fb.control<number | null>(null, [Validators.min(-30), Validators.max(50)]),
    humedad: this.fb.control<number | null>(null, [Validators.min(0), Validators.max(100)]),
    individuos: this.fb.control<number | null>(null, [Validators.min(1), Validators.max(1000), Validators.pattern(/^\d+$/)]),
    notas: ['', Validators.maxLength(500)],
  });

  protected readonly etiquetas = signal<string[]>([]);
  // Valores actuales del formulario (para el resumen de la derecha)
  protected valores() {
    return this.formulario.getRawValue();
  }

  protected iconoClima(): string {
    const opcion = this.climas.find((clima) => clima.valor === this.valores().clima);
    return opcion ? opcion.icono : '';
  }

  // Avistamiento al que pertenecen las observaciones: /observaciones?id=ID
  protected readonly idAvistamiento = signal(0);
  protected readonly avistamiento = signal<AvistamientoDTO | null>(null);

  protected readonly errorApi = signal('');
  protected readonly guardando = signal(false);
  protected readonly guardado = signal(false);

  // HU-55: dictado por voz con el reconocimiento de voz del navegador (Chrome y Edge)
  private reconocimiento: any = null;
  protected readonly dictadoDisponible = signal(false);
  protected readonly escuchando = signal(false);
  protected readonly mensajeDictado = signal('');
  private temporizador?: ReturnType<typeof setTimeout>;
  // Notas que había antes de empezar a dictar; lo dictado se pone a continuación
  private notasAntesDeDictar = '';
  // true cuando en esta sesión de dictado ya llegó algún texto
  private recibioTexto = false;

  ngOnInit(): void {
    // El navegador trae el reconocimiento de voz como SpeechRecognition (o webkitSpeechRecognition en Chrome)
    const ventana = window as any;
    const Reconocimiento = ventana.SpeechRecognition || ventana.webkitSpeechRecognition;
    if (Reconocimiento) {
      this.reconocimiento = new Reconocimiento();
      this.reconocimiento.lang = 'es-PE';
      this.reconocimiento.interimResults = false;
      this.reconocimiento.continuous = false;
      // Chrome puede enviar varias veces la misma frase mientras la completa ("y", "y en", "y en general"...).
      // Por eso se reemplaza lo dictado en esta sesión en lugar de sumarlo cada vez.
      this.reconocimiento.onresult = (evento: any) => this.mostrarDictado(evento.results);
      this.reconocimiento.onend = () => this.escuchando.set(false);
      this.reconocimiento.onerror = (evento: any) => {
        this.escuchando.set(false);
        // 'aborted': se detuvo a propósito. 'no-speech' después de recibir texto: Chrome siguió escuchando y ya no oyó nada.
        // En los dos casos el dictado salió bien, así que no se muestra error.
        if (evento.error === 'aborted' || (evento.error === 'no-speech' && this.recibioTexto)) {
          return;
        }
        // 'not-allowed': el navegador bloquea el micrófono (página sin HTTPS o sin permiso del usuario)
        if (evento.error === 'not-allowed') {
          this.mensajeDictado.set('El micrófono está bloqueado: el navegador solo lo permite en HTTPS y con tu permiso. Escribe las notas a mano.');
        } else if (evento.error === 'network') {
          // 'network': el navegador no tiene el servicio de voz (por ejemplo, Brave lo bloquea)
          this.mensajeDictado.set('Este navegador no tiene el servicio de dictado. Usa Chrome o Edge, o escribe las notas a mano.');
        } else {
          this.mensajeDictado.set('No se pudo reconocer la voz. Inténtalo de nuevo o escribe las notas a mano.');
        }
      };
      this.dictadoDisponible.set(true);
    }

    const id = Number(this.ruta.snapshot.queryParamMap.get('id'));
    if (id > 0) {
      this.idAvistamiento.set(id);
      this.cargarAvistamiento(id);
    }
  }

  ngOnDestroy(): void {
    clearTimeout(this.temporizador);
    if (this.reconocimiento) {
      this.reconocimiento.abort();
    }
  }

  private cargarAvistamiento(id: number): void {
    this.avistamientoService.listId(id).subscribe({
      next: (data) => {
        this.avistamiento.set(data);
        this.formulario.patchValue({ notas: data.observaciones ? data.observaciones : '' });
        this.leerCondiciones(data.condicionesEntorno ? data.condicionesEntorno : '');
      },
      error: () => this.errorApi.set('No se encontró el avistamiento o no tienes permiso para verlo.'),
    });
  }

  /**
   * El backend guarda las condiciones como un solo texto (condicionesEntorno).
   * Formato: "Clima: Soleado · Temperatura: 18 °C · Humedad: 60 % · Individuos: 2 · Etiquetas: a, b"
   */
  private armarCondiciones(): string {
    const v = this.formulario.getRawValue();
    const partes: string[] = [];
    if (v.clima) partes.push('Clima: ' + v.clima);
    if (v.temperatura != null) partes.push('Temperatura: ' + v.temperatura + ' °C');
    if (v.humedad != null) partes.push('Humedad: ' + v.humedad + ' %');
    if (v.individuos != null) partes.push('Individuos: ' + v.individuos);
    if (this.etiquetas().length) partes.push('Etiquetas: ' + this.etiquetas().join(', '));
    return partes.join(' · ');
  }

  private leerCondiciones(texto: string): void {
    // El texto guardado es "Clima: Soleado · Temperatura: 18 · ..."; se busca cada clave
    const valor = (clave: string): string | null => {
      const encontrado = texto.match(new RegExp(clave + ':\\s*([^·]+)'));
      return encontrado ? encontrado[1].trim() : null;
    };
    const clima = valor('Clima');
    const numero = (clave: string) => {
      const texto = valor(clave);
      const n = parseFloat(texto ? texto : '');
      return isNaN(n) ? null : n;
    };
    this.formulario.patchValue({
      clima: this.climas.some((c) => c.valor === clima) ? (clima as Clima) : null,
      temperatura: numero('Temperatura'),
      humedad: numero('Humedad'),
      individuos: numero('Individuos'),
    });
    const etiquetas = valor('Etiquetas');
    this.etiquetas.set(etiquetas ? etiquetas.split(',').map((e) => e.trim()).filter((e) => e) : []);
  }

  // HU-55: botón "Dictar por voz" (si ya está escuchando, lo detiene)
  protected alternarDictado(): void {
    if (!this.reconocimiento) return;
    if (this.escuchando()) {
      this.reconocimiento.stop();
      return;
    }
    this.mensajeDictado.set('');
    const notasActuales = this.formulario.controls.notas.value;
    this.notasAntesDeDictar = notasActuales ? notasActuales.trimEnd() : '';
    this.recibioTexto = false;
    this.escuchando.set(true);
    this.reconocimiento.start();
  }

  private mostrarDictado(resultados: any): void {
    let texto = '';
    for (let i = 0; i < resultados.length; i++) {
      texto = texto + resultados[i][0].transcript;
    }
    this.recibioTexto = true;
    const notas = this.formulario.controls.notas;
    const inicio = this.notasAntesDeDictar ? this.notasAntesDeDictar + ' ' : '';
    notas.setValue((inicio + texto.trim()).slice(0, 500));
    notas.markAsDirty();
  }

  protected elegirClima(clima: Clima): void {
    const actual = this.formulario.controls.clima.value;
    this.formulario.controls.clima.setValue(actual === clima ? null : clima);
  }

  protected tieneError(campo: keyof typeof this.formulario.controls): boolean {
    const control = this.formulario.controls[campo];
    return control.invalid && (control.touched || control.dirty);
  }

  protected agregarEtiqueta(evento: Event): void {
    evento.preventDefault();
    const input = evento.target as HTMLInputElement;
    const texto = input.value.trim().replace(/[·,]/g, ' ');
    if (texto && texto.length <= 30 && !this.etiquetas().includes(texto) && this.etiquetas().length < 10) {
      this.etiquetas.update((lista) => [...lista, texto]);
    }
    input.value = '';
  }

  protected quitarEtiqueta(etiqueta: string): void {
    this.etiquetas.update((lista) => lista.filter((item) => item !== etiqueta));
  }

  protected guardar(): void {
    if (this.formulario.invalid || !this.idAvistamiento() || this.guardando()) {
      this.formulario.markAllAsTouched();
      return;
    }
    this.guardando.set(true);
    this.errorApi.set('');
    const notas = this.formulario.controls.notas.value.trim();
    this.avistamientoService.actualizarObservaciones(this.idAvistamiento(), notas, this.armarCondiciones()).subscribe({
      next: () => {
        this.guardando.set(false);
        this.guardado.set(true);
        this.temporizador = setTimeout(() => this.router.navigate(['/historial']), 1200);
      },
      error: () => {
        this.guardando.set(false);
        this.errorApi.set('No se pudieron guardar las observaciones. Intenta de nuevo.');
      },
    });
  }
}
