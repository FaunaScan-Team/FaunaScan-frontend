import { Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { Menu } from './components/menu/menu';
import { PiePagina } from './components/pie-pagina/pie-pagina';
import { IndicadorConexion } from './components/indicador-conexion/indicador-conexion';
import { BarraLateral } from './components/barra-lateral/barra-lateral';
import { AuthService } from './servicios/auth.service';
import { PerfilService } from './servicios/perfil.service';
import { NotificacionesApiService } from './servicios/notificaciones-api.service';

// Pantallas sin menú ni pie de página (login, registro...)
const RUTAS_PANTALLA_COMPLETA = ['/login', '/registro', '/recuperar', '/verificacion-investigador', '/bienvenida'];
// Pantallas públicas que conservan el menú superior aunque haya sesión
const RUTAS_PUBLICAS = ['/', '/terminos'];

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, Menu, PiePagina, IndicadorConexion, BarraLateral],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private router = inject(Router);
  private authService = inject(AuthService);
  private perfilService = inject(PerfilService);
  private notificacionesApi = inject(NotificacionesApiService);
  protected readonly pantallaCompleta = signal(false);
  // Con sesión iniciada la app usa la barra lateral del prototipo (FaunaScan/FaunaScan, dashboard.html)
  protected readonly conBarraLateral = signal(false);
  protected readonly barraAbierta = signal(false);
  // Barra superior: nombre, rol y notificaciones sin leer, todo desde el backend
  protected readonly nombreUsuario = signal('');
  protected readonly rolUsuario = signal('');
  protected readonly noLeidas = signal(0);

  constructor() {
    this.router.events.pipe(filter(evento => evento instanceof NavigationEnd)).subscribe(() => {
      const ruta = this.router.url.split('?')[0].split('#')[0];
      const completa = RUTAS_PANTALLA_COMPLETA.includes(ruta);
      this.pantallaCompleta.set(completa);
      this.conBarraLateral.set(!completa && !RUTAS_PUBLICAS.includes(ruta) && this.authService.estaLogueado());
      this.barraAbierta.set(false);
      if (this.conBarraLateral()) {
        this.cargarBarraSuperior();
      } else {
        // Al cerrar sesión se olvida el usuario anterior
        this.nombreUsuario.set('');
        this.rolUsuario.set('');
      }
    });
  }

  // GET /usuarios/perfil y GET /usuarios/{id}/notificaciones/no-leidas
  private cargarBarraSuperior() {
    if (!this.nombreUsuario()) {
      this.perfilService.obtener().subscribe({
        next: perfil => {
          this.nombreUsuario.set((perfil.nombre + ' ' + perfil.apellido).trim());
          this.rolUsuario.set(perfil.nombreRol);
        },
        error: err => console.log('Error al cargar el perfil de la barra:', err.status)
      });
    }
    this.notificacionesApi.obtenerNoLeidas(this.authService.idUsuario()).subscribe({
      next: lista => this.noLeidas.set(lista.length),
      error: err => console.log('Error al cargar las notificaciones sin leer:', err.status)
    });
  }

  protected iniciales(): string {
    return this.nombreUsuario().split(' ').filter(parte => parte).slice(0, 2)
      .map(parte => parte.charAt(0).toUpperCase()).join('');
  }

  protected textoRol(): string {
    const rol = this.rolUsuario();
    if (rol === 'ROLE_ADMIN') return 'Administrador';
    if (rol === 'ROLE_INVESTIGADOR') return 'Investigador';
    if (rol === 'ROLE_VOLUNTARIO') return 'Voluntario';
    return '';
  }
}
