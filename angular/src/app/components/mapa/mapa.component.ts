import {Component, inject, signal} from '@angular/core';
import {FormBuilder, FormGroup, ReactiveFormsModule} from '@angular/forms';
import {Router} from '@angular/router';
import {MatSlideToggle} from '@angular/material/slide-toggle';
import * as L from 'leaflet';
import {MapaAvistamiento} from '../../models/mapa-avistamiento';
import {Coordenada} from '../../models/coordenada';
import {ConteoEstado} from '../../models/conteo-estado';
import {MapaService} from '../../servicios/mapa.service';

// Tamaño de cada celda de la capa de calor, en grados (0.1 grados son unos 11 km)
const TAMANO_CELDA = 0.1;

// Colores de los marcadores según el estado de conservación (HU-17)
const ROJO = '#c62828';
const NARANJA = '#ef8f00';
const AMARILLO = '#d4a300';
const VERDE = '#2e7d32';
const GRIS = '#6b7c72';

@Component({
    selector: 'app-mapa',
    imports: [ReactiveFormsModule, MatSlideToggle],
    templateUrl: './mapa.component.html',
    styleUrl: './mapa.component.css'
})
export class MapaComponent {
    // Marcadores que se ven ahora (con el filtro aplicado en el backend)
    lista = signal<MapaAvistamiento[]>([]);
    // Todos los marcadores validados: sirven para contar por estado y armar la leyenda
    todos = signal<MapaAvistamiento[]>([]);
    estados = signal<ConteoEstado[]>([]);
    leyenda = signal<ConteoEstado[]>([]);
    error = signal<string>('');
    mapa!: L.Map;
    marcadores: L.LayerGroup = L.layerGroup();
    capaCalor: L.LayerGroup = L.layerGroup();
    capaUbicacion: L.LayerGroup = L.layerGroup();
    calorActivo = signal<boolean>(false);
    buscandoUbicacion = signal<boolean>(false);
    filtroForm: FormGroup;
    fb: FormBuilder = inject(FormBuilder);
    mapaService: MapaService = inject(MapaService);
    router: Router = inject(Router);

    constructor() {
        this.filtroForm = this.fb.group({
            estado: [''],
        });
    }

    ngAfterViewInit() {
        // Mapa de OpenStreetMap centrado en Perú. Leaflet ya trae los botones de acercar y alejar (HU-16)
        this.mapa = L.map('mapa').setView([-9.19, -75.01], 5);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; OpenStreetMap'
        }).addTo(this.mapa);
        L.control.scale({imperial: false}).addTo(this.mapa);
        this.marcadores.addTo(this.mapa);
        this.capaUbicacion.addTo(this.mapa);
        this.mapa.on('locationfound', (e: L.LocationEvent) => this.mostrarUbicacion(e));
        this.mapa.on('locationerror', () => {
            this.buscandoUbicacion.set(false);
            this.error.set('No se pudo obtener tu ubicación. Revisa el permiso de ubicación del navegador.');
        });
        this.cargarMapa('');
        this.filtroForm.controls['estado'].valueChanges.subscribe(estado => this.cargarMapa(estado));
    }

    ngOnDestroy() {
        // Si la pantalla se cierra antes de crear el mapa, no hay nada que quitar
        if (this.mapa) {
            this.mapa.remove();
        }
    }

    // HU-16: centra el mapa en la ubicación actual del usuario
    irAMiUbicacion() {
        this.error.set('');
        this.buscandoUbicacion.set(true);
        this.mapa.locate({setView: true, maxZoom: 15});
    }

    // Vuelve a mostrar todos los estados y quita el mapa de calor
    restablecer() {
        this.filtroForm.controls['estado'].setValue('');
        if (this.calorActivo()) {
            this.cambiarCalor(false);
        }
        this.mapa.setView([-9.19, -75.01], 5);
    }

    // HU-15: muestra u oculta la capa de calor
    cambiarCalor(activo: boolean) {
        this.calorActivo.set(activo);
        if (!activo) {
            this.capaCalor.remove();
            this.marcadores.addTo(this.mapa);
            return;
        }
        this.mapaService.densidad().subscribe({
            next: data => {
                this.dibujarCalor(data);
                // Con el calor activo se ocultan los puntos para que se vean las zonas
                this.marcadores.remove();
                this.capaCalor.addTo(this.mapa);
            },
            error: () => {
                this.calorActivo.set(false);
                this.error.set('No se pudo cargar el mapa de calor.');
            }
        });
    }

    // Color del marcador según el estado de conservación
    colorEstado(estado: string): string {
        const texto = (estado || '').toLowerCase();
        if (texto.startsWith('en peligro') || texto.includes('crítico')) return ROJO;
        if (texto === 'vulnerable') return NARANJA;
        if (texto === 'casi amenazado') return AMARILLO;
        if (texto === 'preocupación menor') return VERDE;
        return GRIS;
    }

    private cargarMapa(estado: string) {
        this.error.set('');
        this.mapaService.list(estado).subscribe({
            next: data => {
                this.lista.set(data);
                if (estado === '') {
                    this.todos.set(data);
                    this.contarPorEstado(data);
                }
                this.dibujar();
            },
            error: () => {
                this.error.set('No se pudo cargar el mapa. Intenta más tarde.');
            }
        });
    }

    // Conteo por estado y leyenda por color, calculados con la lista que devolvió la API
    private contarPorEstado(data: MapaAvistamiento[]) {
        const porEstado = new Map<string, number>();
        const porColor = new Map<string, number>();
        data.forEach(a => {
            const nombre = a.estadoConservacion || 'Sin categoría';
            porEstado.set(nombre, (porEstado.get(nombre) || 0) + 1);
            const color = this.colorEstado(a.estadoConservacion);
            porColor.set(color, (porColor.get(color) || 0) + 1);
        });

        const estados: ConteoEstado[] = [];
        porEstado.forEach((total, nombre) => {
            const conteo = new ConteoEstado();
            conteo.nombre = nombre;
            conteo.color = this.colorEstado(nombre);
            conteo.total = total;
            estados.push(conteo);
        });
        estados.sort((a, b) => b.total - a.total);
        this.estados.set(estados);

        const grupos = [
            {color: ROJO, nombre: 'En peligro o en peligro crítico'},
            {color: NARANJA, nombre: 'Vulnerable'},
            {color: AMARILLO, nombre: 'Casi amenazado'},
            {color: VERDE, nombre: 'Preocupación menor'},
            {color: GRIS, nombre: 'Sin categoría'},
        ];
        const leyenda: ConteoEstado[] = [];
        grupos.forEach(g => {
            const total = porColor.get(g.color) || 0;
            if (total > 0) {
                const conteo = new ConteoEstado();
                conteo.nombre = g.nombre;
                conteo.color = g.color;
                conteo.total = total;
                leyenda.push(conteo);
            }
        });
        this.leyenda.set(leyenda);
    }

    private dibujar() {
        this.marcadores.clearLayers();
        this.lista().forEach(a => {
            L.circleMarker([a.latitud, a.longitud], {
                radius: 9,
                color: '#ffffff',
                weight: 2,
                fillColor: this.colorEstado(a.estadoConservacion),
                fillOpacity: 0.95
            })
                .bindPopup(this.crearGlobo(a), {minWidth: 240, maxWidth: 260})
                .addTo(this.marcadores);
        });
    }

    // HU-14: globo con la foto, la especie, la fecha, quién lo registró y el enlace al detalle
    private crearGlobo(a: MapaAvistamiento): HTMLElement {
        const globo = document.createElement('div');
        globo.className = 'globo';

        if (a.rutaImagen) {
            const foto = document.createElement('img');
            foto.src = a.rutaImagen;
            foto.alt = 'Foto de ' + a.nombreComun;
            globo.appendChild(foto);
        }

        const estado = document.createElement('span');
        estado.className = 'globo__estado';
        estado.style.background = this.colorEstado(a.estadoConservacion);
        estado.textContent = a.estadoConservacion || 'Sin categoría';
        globo.appendChild(estado);

        const nombre = document.createElement('strong');
        nombre.textContent = a.nombreComun;
        globo.appendChild(nombre);

        const cientifico = document.createElement('em');
        cientifico.textContent = a.nombreCientifico;
        globo.appendChild(cientifico);

        const fecha = document.createElement('small');
        fecha.textContent = 'Fecha: ' + this.formatearFecha(a.fechaAvistamiento);
        globo.appendChild(fecha);

        const autor = document.createElement('small');
        autor.textContent = 'Registrado por: ' + (a.nombreUsuario || 'Sin nombre');
        globo.appendChild(autor);

        const enlace = document.createElement('a');
        enlace.textContent = 'Ver detalle del avistamiento →';
        enlace.href = '/avistamientos/' + a.idAvistamiento;
        enlace.addEventListener('click', evento => {
            // Se navega con el router de Angular para no recargar la página
            evento.preventDefault();
            this.router.navigate(['/avistamientos', a.idAvistamiento]);
        });
        globo.appendChild(enlace);
        return globo;
    }

    private formatearFecha(fecha: string): string {
        if (!fecha) return 'sin fecha';
        return new Date(fecha).toLocaleString('es-PE', {
            day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
        });
    }

    // Agrupa los puntos en celdas y pinta cada celda según cuántos avistamientos tiene
    private dibujarCalor(coordenadas: Coordenada[]) {
        this.capaCalor.clearLayers();
        const celdas = new Map<string, {latitud: number, longitud: number, total: number}>();
        coordenadas.forEach(c => {
            const latitud = Number(c.latitud);
            const longitud = Number(c.longitud);
            const clave = Math.round(latitud / TAMANO_CELDA) + ':' + Math.round(longitud / TAMANO_CELDA);
            const celda = celdas.get(clave);
            if (celda) {
                celda.latitud += latitud;
                celda.longitud += longitud;
                celda.total++;
            } else {
                celdas.set(clave, {latitud: latitud, longitud: longitud, total: 1});
            }
        });
        const maximo = Math.max(1, ...[...celdas.values()].map(c => c.total));
        celdas.forEach(c => {
            const intensidad = c.total / maximo;
            // circleMarker mide en píxeles: se ve igual con el mapa lejos o cerca
            L.circleMarker([c.latitud / c.total, c.longitud / c.total], {
                radius: 14 + 26 * intensidad,
                stroke: false,
                fillColor: this.colorCalor(intensidad),
                fillOpacity: 0.35 + 0.35 * intensidad
            }).bindTooltip(c.total + (c.total === 1 ? ' avistamiento en esta zona' : ' avistamientos en esta zona'))
              .addTo(this.capaCalor);
        });
    }

    // De amarillo (pocos avistamientos) a rojo (muchos)
    private colorCalor(intensidad: number): string {
        if (intensidad > 0.66) return '#d7301f';
        if (intensidad > 0.33) return '#fc8d59';
        return '#fdcc8a';
    }

    private mostrarUbicacion(e: L.LocationEvent) {
        this.buscandoUbicacion.set(false);
        this.capaUbicacion.clearLayers();
        L.circle(e.latlng, {radius: e.accuracy, color: '#05366A', weight: 1, fillOpacity: 0.1})
            .addTo(this.capaUbicacion);
        L.circleMarker(e.latlng, {radius: 7, color: '#ffffff', weight: 2, fillColor: '#05366A', fillOpacity: 1})
            .bindPopup('Estás aquí')
            .addTo(this.capaUbicacion)
            .openPopup();
    }
}
