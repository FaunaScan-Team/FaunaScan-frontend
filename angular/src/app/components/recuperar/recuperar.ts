import {Component, inject, signal} from '@angular/core';
import {FormBuilder, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {RouterLink} from '@angular/router';
import {MatFormField, MatInput, MatLabel, MatError} from '@angular/material/input';
import {MatButton} from '@angular/material/button';
import {MatSnackBar} from '@angular/material/snack-bar';
import {AuthService} from '../../servicios/auth.service';
import {RecuperarContrasena} from '../../models/recuperar-contrasena';

@Component({
  selector: 'app-recuperar',
  imports: [ReactiveFormsModule, RouterLink, MatFormField, MatLabel, MatInput, MatError, MatButton],
  templateUrl: './recuperar.html',
  styleUrl: './recuperar.css',
})
export class Recuperar {
  recuperarForm: FormGroup;
  fb: FormBuilder = inject(FormBuilder);
  authService: AuthService = inject(AuthService);
  snackBar: MatSnackBar = inject(MatSnackBar);
  cargando = signal(false);
  // Mensaje de la API cuando la solicitud se envió
  enviado = signal('');

  constructor() {
    this.recuperarForm = this.fb.group({
      correo: ['', [Validators.required, Validators.email]],
    });
  }

  onSubmit() {
    if (this.recuperarForm.invalid) {
      this.recuperarForm.markAllAsTouched();
      return;
    }
    let datos = new RecuperarContrasena();
    datos = this.recuperarForm.value;
    this.cargando.set(true);
    this.authService.recuperarContrasena(datos).subscribe({
      next: data => {
        console.log('Solicitud de restablecimiento enviada');
        this.cargando.set(false);
        this.enviado.set(data.mensaje);
      },
      error: err => {
        console.log('Error al recuperar la contraseña:', err.status);
        this.cargando.set(false);
        this.snackBar.open('No se pudo enviar la solicitud. Intenta de nuevo.', 'Cerrar', {duration: 4000});
      }
    });
  }
}
