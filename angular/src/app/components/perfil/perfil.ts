import {Component, inject, signal} from '@angular/core';
import {FormBuilder, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {Router, RouterLink} from '@angular/router';
import {DatePipe} from '@angular/common';
import {MatCard, MatCardContent, MatCardTitle} from '@angular/material/card';
import {MatFormField, MatInput, MatLabel, MatError, MatHint} from '@angular/material/input';
import {MatButton} from '@angular/material/button';
import {MatSnackBar} from '@angular/material/snack-bar';
import {AuthService} from '../../servicios/auth.service';
import {PerfilService} from '../../servicios/perfil.service';
import {PerfilUsuario} from '../../models/perfil-usuario';
import {ProgresoUsuario} from '../../models/progreso-usuario';
import {CambiarContrasena} from '../../models/cambiar-contrasena';
import {Logro, calcularLogros} from '../compartido/logros';

@Component({
  selector: 'app-perfil',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, MatCard, MatCardTitle, MatCardContent,
    MatFormField, MatLabel, MatInput, MatError, MatHint, MatButton],
  templateUrl: './perfil.html',
  styleUrl: './perfil.css',
})
export class Perfil {
  perfilForm: FormGroup;
  fb: FormBuilder = inject(FormBuilder);
  perfilService: PerfilService = inject(PerfilService);
  authService: AuthService = inject(AuthService);
  router: Router = inject(Router);
  snackBar: MatSnackBar = inject(MatSnackBar);
  // Lo que llega de la API va en signal para que la vista se actualice
  perfil = signal<PerfilUsuario | null>(null);

  // Rol del perfil cargado (o null mientras llega del backend)
  rolActual(): string | null {
    const perfil = this.perfil();
    return perfil ? perfil.nombreRol : null;
  }
  progreso = signal<ProgresoUsuario | null>(null);
  editando = signal(false);
  guardando = signal(false);
  validados = signal(0);
  contrasenaForm: FormGroup;
  cambiandoContrasena = signal(false);
  mostrarContrasena = signal(false);

  constructor() {
    this.perfilForm = this.fb.group({
      nombre: ['', [Validators.required, Validators.maxLength(100)]],
      apellido: ['', [Validators.required, Validators.maxLength(100)]],
      ubicacion: [''],
      biografia: [''],
    });
    this.contrasenaForm = this.fb.group({
      contrasenaActual: ['', Validators.required],
      contrasenaNueva: ['', [Validators.required, Validators.minLength(8)]],
      confirmar: ['', Validators.required],
    });
  }

  ngOnInit() {
    this.cargarPerfil();
    this.cargarProgreso();
    this.cargarValidados();
  }

  private cargarValidados() {
    this.perfilService.contribucion(this.authService.idUsuario()).subscribe({
      next: data => this.validados.set(data.avistamientosValidados)
    });
  }

  private cargarPerfil() {
    this.perfilService.obtener().subscribe({
      next: data => {
        console.log('Perfil traído por API:', data);
        this.perfil.set(data);
        this.perfilForm.patchValue(data);
      }
    });
  }

  private cargarProgreso() {
    this.perfilService.progreso(this.authService.idUsuario()).subscribe({
      next: data => {
        console.log('Progreso traído por API:', data);
        this.progreso.set(data);
      }
    });
  }

  editar() {
    this.editando.set(true);
  }

  cancelar() {
    this.perfilForm.patchValue(this.perfil()!);
    this.editando.set(false);
  }

  onSubmit() {
    if (this.perfilForm.invalid) {
      this.perfilForm.markAllAsTouched();
      return;
    }
    let perfil = new PerfilUsuario();
    perfil = this.perfilForm.value;
    this.guardando.set(true);
    this.perfilService.update(perfil).subscribe({
      next: data => {
        console.log('Perfil actualizado:', data);
        this.perfil.set(data);
        this.guardando.set(false);
        this.editando.set(false);
        this.snackBar.open('Perfil actualizado', 'Cerrar', {duration: 3000});
      },
      error: err => {
        console.log('Error al actualizar el perfil:', err.status);
        this.guardando.set(false);
        this.snackBar.open('No se pudo guardar el perfil. Revisa los datos.', 'Cerrar', {duration: 4000});
      }
    });
  }

  // HU-03: cambiar la contraseña con PUT /usuarios/perfil/contrasena
  cambiarContrasena() {
    if (this.contrasenaForm.invalid) {
      this.contrasenaForm.markAllAsTouched();
      return;
    }
    if (this.contrasenaForm.value.contrasenaNueva !== this.contrasenaForm.value.confirmar) {
      this.snackBar.open('La contraseña nueva y su confirmación no coinciden.', 'Cerrar', {duration: 4000});
      return;
    }
    const datos = new CambiarContrasena();
    datos.contrasenaActual = this.contrasenaForm.value.contrasenaActual;
    datos.contrasenaNueva = this.contrasenaForm.value.contrasenaNueva;
    this.cambiandoContrasena.set(true);
    this.perfilService.cambiarContrasena(datos).subscribe({
      next: data => {
        this.cambiandoContrasena.set(false);
        this.contrasenaForm.reset({contrasenaActual: '', contrasenaNueva: '', confirmar: ''});
        this.mostrarContrasena.set(false);
        this.snackBar.open(data.mensaje, 'Cerrar', {duration: 3000});
      },
      error: err => {
        this.cambiandoContrasena.set(false);
        this.snackBar.open(err.status === 400 ? 'La contraseña actual no es correcta.' : 'No se pudo cambiar la contraseña.',
          'Cerrar', {duration: 4000});
      }
    });
  }

  cerrarSesion() {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  esInvestigador(): boolean {
    return this.rolActual() === 'ROLE_INVESTIGADOR';
  }

  nombreRol(): string {
    const rol = this.rolActual();
    if (rol === 'ROLE_INVESTIGADOR') {
      return 'Investigador';
    }
    if (rol === 'ROLE_ADMIN') {
      return 'Administrador';
    }
    return 'Voluntario';
  }

  iniciales(): string {
    const usuario = this.perfil();
    if (!usuario) {
      return '?';
    }
    return (usuario.nombre.charAt(0) + usuario.apellido.charAt(0)).toUpperCase();
  }

  esAdmin(): boolean {
    return this.rolActual() === 'ROLE_ADMIN';
  }

  esVoluntario(): boolean {
    return this.rolActual() === 'ROLE_VOLUNTARIO';
  }

  // Las mismas insignias del panel del voluntario, calculadas con los totales del backend
  logros(): Logro[] {
    const datos = this.progreso();
    if (!datos) {
      return [];
    }
    return calcularLogros(datos, this.validados());
  }
}
