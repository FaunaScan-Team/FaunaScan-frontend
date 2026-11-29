import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../servicios/auth.service';

// Se llega aquí cuando un guard o la API (403) no deja entrar a una pantalla según el rol
@Component({
  selector: 'app-acceso-restringido',
  imports: [RouterLink],
  templateUrl: './acceso-restringido.html',
  styleUrl: './acceso-restringido.css',
})
export class AccesoRestringido {
  authService: AuthService = inject(AuthService);

  // Con sesión vuelve al panel de su rol; sin sesión, a la página de inicio
  inicio(): string {
    return this.authService.estaLogueado() ? this.authService.panelSegunRol() : '/';
  }

  esVoluntario(): boolean {
    return this.authService.rol() === 'ROLE_VOLUNTARIO';
  }
}
