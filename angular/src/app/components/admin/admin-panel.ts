import {Component, OnInit, inject, signal} from '@angular/core';
import {DatePipe} from '@angular/common';
import {FormBuilder, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {RouterLink} from '@angular/router';
import {MatSnackBar} from '@angular/material/snack-bar';
import {AuthService} from '../../servicios/auth.service';
import {AdminUsuariosService} from '../../servicios/admin-usuarios.service';
import {UsuarioDTO} from '../../models/usuario-dto';

// Panel del administrador (/panel/admin). Los totales se calculan con GET /usuarios.
@Component({
  selector: 'app-admin-panel',
  imports: [DatePipe, ReactiveFormsModule, RouterLink],
  templateUrl: './admin-panel.html',
  styleUrl: './admin.css',
})
export class AdminPanel implements OnInit {
  authService: AuthService = inject(AuthService);
  adminUsuariosService: AdminUsuariosService = inject(AdminUsuariosService);
  snackBar: MatSnackBar = inject(MatSnackBar);
  fb: FormBuilder = inject(FormBuilder);

  usuarios = signal<UsuarioDTO[]>([]);
  error = signal('');
  enviando = signal(false);
  hoy = new Date();
  avisoForm: FormGroup;

  // Totales que se muestran en las tarjetas (se calculan con la lista de usuarios)
  nombreAdmin(): string {
    const yo = this.usuarios().find(u => u.idUsuario === this.authService.idUsuario());
    return yo ? yo.nombre : 'administrador';
  }

  investigadores(): UsuarioDTO[] {
    return this.usuarios().filter(u => u.nombreRol === 'ROLE_INVESTIGADOR');
  }

  voluntarios(): number {
    return this.usuarios().filter(u => u.nombreRol === 'ROLE_VOLUNTARIO').length;
  }

  desactivadas(): number {
    return this.usuarios().filter(u => !u.estado).length;
  }

  // Solicitudes que atiende el admin: voluntarios que subieron su credencial (HU-31)
  // y usuarios que pidieron restablecer su contraseña (HU-03)
  pideSerInvestigador(usuario: UsuarioDTO): boolean {
    return usuario.nombreRol === 'ROLE_VOLUNTARIO' && usuario.urlCredencial != null && usuario.urlCredencial !== '';
  }

  solicitudes(): UsuarioDTO[] {
    return this.usuarios().filter(u => u.solicitudRestablecimiento || this.pideSerInvestigador(u));
  }

  constructor() {
    this.avisoForm = this.fb.group({
      mensaje: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(255)]],
    });
  }

  ngOnInit(): void {
    this.adminUsuariosService.list().subscribe({
      next: data => this.usuarios.set(data),
      error: () => this.error.set('No se pudieron cargar los usuarios desde la API.'),
    });
  }

  enviarAviso(): void {
    if (this.avisoForm.invalid || this.enviando()) {
      this.avisoForm.markAllAsTouched();
      return;
    }
    this.enviando.set(true);
    this.adminUsuariosService.enviarAviso(this.avisoForm.value.mensaje.trim()).subscribe({
      next: data => {
        this.enviando.set(false);
        this.avisoForm.reset({mensaje: ''});
        this.snackBar.open('Aviso enviado a ' + data.notificacionesEnviadas + ' usuarios', 'Cerrar', {duration: 4000});
      },
      error: () => {
        this.enviando.set(false);
        this.snackBar.open('No se pudo enviar el aviso. Intenta de nuevo.', 'Cerrar', {duration: 4000});
      },
    });
  }
}
