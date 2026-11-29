import {Component, inject, signal} from '@angular/core';
import {ActivatedRoute, RouterLink} from '@angular/router';
import {Especie} from '../../models/especie';
import {GuiaIdentificacion} from '../../models/guia-identificacion';
import {EspecieService} from '../../servicios/especie.service';

@Component({
    selector: 'app-detalle-especie',
    imports: [RouterLink],
    templateUrl: './detalle-especie.html',
    styleUrl: './detalle-especie.css',
})
export class DetalleEspecie {
    especie = signal<Especie | null>(null);
    guia = signal<GuiaIdentificacion | null>(null);
    noEncontrada = signal<boolean>(false);
    id: number = 0;
    route: ActivatedRoute = inject(ActivatedRoute);
    especieService: EspecieService = inject(EspecieService);

    ngOnInit() {
        this.route.params.subscribe(params => {
            this.id = +params['id'];
            console.log('ID recibido:', this.id);
            this.cargarEspecie();
        });
    }

    private cargarEspecie() {
        this.especieService.listId(this.id).subscribe({
            next: data => {
                console.log('Especie traída por API:', data);
                this.especie.set(data);
                this.noEncontrada.set(false);
                this.cargarGuia();
            },
            error: err => {
                console.log('Especie no encontrada:', err.status);
                this.especie.set(null);
                this.noEncontrada.set(true);
            }
        });
    }


    private cargarGuia() {
        this.especieService.guia(this.id).subscribe({
            next: data => this.guia.set(data),
            error: () => this.guia.set(null)
        });
    }

    imagen(): string {
        const especie = this.especie();
        return especie && especie.imagenReferencia ? especie.imagenReferencia : 'assets/images/LogoFaunaScan.png';
    }
}