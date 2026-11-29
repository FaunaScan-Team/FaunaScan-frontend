import {Component, inject, signal} from '@angular/core';
import {FormBuilder, FormGroup, ReactiveFormsModule} from '@angular/forms';
import {Router} from '@angular/router';
import {MatFormField, MatInput, MatLabel} from '@angular/material/input';
import {debounceTime} from 'rxjs';
import {Especie, NO_IDENTIFICADA} from '../../models/especie';
import {EspecieService} from '../../servicios/especie.service';

@Component({
    selector: 'app-seleccionar-especie',
    imports: [ReactiveFormsModule, MatFormField, MatLabel, MatInput],
    templateUrl: './seleccionar-especie.component.html',
    styleUrl: './seleccionar-especie.component.css',
})
export class SeleccionarEspecieComponent {
    especies = signal<Especie[]>([]);
    seleccionada = signal<Especie | null>(null);
    busquedaForm: FormGroup;
    fb: FormBuilder = inject(FormBuilder);
    especieService: EspecieService = inject(EspecieService);
    router: Router = inject(Router);

    constructor() {
        this.busquedaForm = this.fb.group({
            texto: [''],
        });
    }

    ngOnInit() {
        this.cargarTodas();
        // HU-07: busca en el backend mientras el usuario escribe
        this.busquedaForm.controls['texto'].valueChanges.pipe(debounceTime(300)).subscribe(texto => {
            if (texto && texto.trim().length >= 2) {
                this.buscar(texto.trim());
            } else {
                this.cargarTodas();
            }
        });
    }

    private cargarTodas() {
        this.especieService.list().subscribe({
            next: data => this.especies.set(data.filter(e => e.nombreCientifico !== NO_IDENTIFICADA)),
            error: err => console.log('Error al cargar especies:', err.status)
        });
    }

    private buscar(texto: string) {
        this.especieService.buscar(texto).subscribe({
            next: data => {
                console.log('Resultados de búsqueda:', data);
                this.especies.set(data.filter(e => e.nombreCientifico !== NO_IDENTIFICADA));
            },
            error: err => console.log('Error en la búsqueda:', err.status)
        });
    }

    seleccionar(especie: Especie) {
        this.seleccionada.set(especie);
    }

    esSeleccionada(especie: Especie): boolean {
        const sel = this.seleccionada();
        return sel !== null && sel.idEspecie === especie.idEspecie;
    }

    // Lleva la especie al formulario de registro de avistamiento
    usarEspecie() {
        const especie = this.seleccionada();
        if (especie) {
            this.router.navigate(['/registrar'], {queryParams: {idEspecie: especie.idEspecie}});
        }
    }

    imagen(especie: Especie): string {
        return especie.imagenReferencia ? especie.imagenReferencia : 'assets/images/LogoFaunaScan.png';
    }
}