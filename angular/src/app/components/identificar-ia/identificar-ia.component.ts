import {Component, inject, signal} from '@angular/core';
import {Router} from '@angular/router';
import {ResultadoIdentificacion, SugerenciaEspecie} from '../../models/resultado-identificacion';
import {IaService} from '../../servicios/ia.service';

@Component({
    selector: 'app-identificar-ia',
    imports: [],
    templateUrl: './identificar-ia.component.html',
    styleUrl: './identificar-ia.component.css'
})
export class IdentificarIaComponent {
    imagen = signal<string>('');
    resultado = signal<ResultadoIdentificacion | null>(null);
    cargando = signal<boolean>(false);
    mensaje = signal<string>('');
    nombreArchivo = signal<string>('');
    iaService: IaService = inject(IaService);
    router: Router = inject(Router);

    seleccionarImagen(evento: Event) {
        const input = evento.target as HTMLInputElement;
        if (!input.files || input.files.length === 0) {
            return;
        }
        const archivo = input.files[0];
        this.nombreArchivo.set(archivo.name);
        const lector = new FileReader();
        lector.onload = () => {
            this.imagen.set(String(lector.result));
            this.resultado.set(null);
            this.mensaje.set('');
        };
        lector.readAsDataURL(archivo);
    }

    analizar() {
        if (!this.imagen()) {
            this.mensaje.set('Selecciona una imagen primero.');
            return;
        }
        this.cargando.set(true);
        this.iaService.identificar(this.imagen()).subscribe({
            next: data => {
                console.log('Resultado de la IA:', data);
                this.resultado.set(data);
                this.cargando.set(false);
            },
            error: err => {
                console.log('Error en la IA:', err.status);
                this.cargando.set(false);
                this.mensaje.set('No se pudo analizar la imagen. Intenta más tarde.');
            }
        });
    }

    // Lleva la especie sugerida al registro de avistamiento
    // HU-29: si la sugerencia no coincide, el usuario elige la especie a mano
    elegirManualmente() {
        this.router.navigate(['/seleccionar-especie']);
    }

    usarEspecie(sugerencia: SugerenciaEspecie) {
        this.router.navigate(['/registrar'], {queryParams: {idEspecie: sugerencia.idEspecie}});
    }
}