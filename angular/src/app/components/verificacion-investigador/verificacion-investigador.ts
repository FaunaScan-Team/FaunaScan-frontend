import {Component, inject, signal} from '@angular/core';
import {FormBuilder, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {Router, RouterLink} from '@angular/router';
import {MatButton} from '@angular/material/button';
import {MatSnackBar} from '@angular/material/snack-bar';
import {AuthService} from '../../servicios/auth.service';
import {PerfilService} from '../../servicios/perfil.service';
import {CloudinaryService} from '../../servicios/cloudinary.service';
import {Credencial} from '../../models/credencial';

const TIPOS_PERMITIDOS = ['application/pdf', 'image/jpeg', 'image/png'];
const TAMANO_MAXIMO_MB = 5;

// HU-31: el investigador sube su credencial (PDF o imagen). El archivo va a Cloudinary
// y la URL que devuelve se guarda con POST /usuarios/{id}/credencial.
@Component({
  selector: 'app-verificacion-investigador',
  imports: [ReactiveFormsModule, RouterLink, MatButton],
  templateUrl: './verificacion-investigador.html',
  styleUrl: './verificacion-investigador.css',
})
export class VerificacionInvestigador {
  credencialForm: FormGroup;
  fb: FormBuilder = inject(FormBuilder);
  perfilService: PerfilService = inject(PerfilService);
  cloudinaryService: CloudinaryService = inject(CloudinaryService);
  authService: AuthService = inject(AuthService);
  router: Router = inject(Router);
  snackBar: MatSnackBar = inject(MatSnackBar);
  credencialActual = signal('');
  nombreArchivo = signal('');
  errorArchivo = signal('');
  guardando = signal(false);

  constructor() {
    this.credencialForm = this.fb.group({
      archivo: [null as File | null, Validators.required],
    });
  }

  ngOnInit() {
    this.perfilService.listId(this.authService.idUsuario()).subscribe({
      next: data => {
        console.log('Usuario traído por API:', data);
        if (data.urlCredencial) {
          this.credencialActual.set(data.urlCredencial);
        }
      }
    });
  }

  elegirArchivo(evento: Event) {
    const input = evento.target as HTMLInputElement;
    this.errorArchivo.set('');
    this.credencialForm.controls['archivo'].markAsTouched();
    if (!input.files || input.files.length === 0) return;
    const archivo = input.files[0];
    if (!TIPOS_PERMITIDOS.includes(archivo.type)) {
      this.errorArchivo.set('Solo se permiten archivos PDF, JPG o PNG.');
      input.value = '';
      return;
    }
    if (archivo.size > TAMANO_MAXIMO_MB * 1024 * 1024) {
      this.errorArchivo.set('El archivo pesa más de ' + TAMANO_MAXIMO_MB + ' MB.');
      input.value = '';
      return;
    }
    this.credencialForm.patchValue({archivo: archivo});
    this.nombreArchivo.set(archivo.name);
  }

  onSubmit() {
    if (this.credencialForm.invalid || this.guardando()) {
      this.credencialForm.markAllAsTouched();
      return;
    }
    this.guardando.set(true);
    // 1) El archivo se sube a Cloudinary  2) La URL que devuelve se guarda en nuestra API
    this.cloudinaryService.subir(this.credencialForm.value.archivo).subscribe({
      next: url => {
        const credencial = new Credencial();
        credencial.urlCredencial = url;
        this.perfilService.registrarCredencial(this.authService.idUsuario(), credencial).subscribe({
          next: data => {
            console.log('Credencial registrada:', data);
            this.guardando.set(false);
            this.credencialActual.set(data.urlCredencial);
            this.snackBar.open(this.esVoluntario() ? 'Solicitud enviada: el administrador revisará tu credencial'
              : 'Credencial registrada', 'Cerrar', {duration: 4000});
            this.router.navigate([this.authService.panelSegunRol()]);
          },
          error: err => {
            console.log('Error al registrar la credencial:', err.status);
            this.guardando.set(false);
            this.snackBar.open('No se pudo guardar la credencial. Inténtalo de nuevo.', 'Cerrar', {duration: 4000});
          }
        });
      },
      error: err => {
        console.log('Error al subir el archivo:', err.status);
        this.guardando.set(false);
        this.snackBar.open('No se pudo subir el archivo. Inténtalo de nuevo.', 'Cerrar', {duration: 4000});
      }
    });
  }

  // El voluntario sube su credencial para pedir ser investigador (lo aprueba el administrador)
  esVoluntario(): boolean {
    return this.authService.rol() === 'ROLE_VOLUNTARIO';
  }

  cerrarSesion() {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
