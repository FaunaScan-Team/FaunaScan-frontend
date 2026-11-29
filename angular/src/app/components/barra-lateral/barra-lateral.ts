import {Component, inject, input, output} from '@angular/core';
import {Router, RouterLink, RouterLinkActive} from '@angular/router';
import {AuthService} from '../../servicios/auth.service';

interface EnlaceLateral {
    ruta: string;
    texto: string;
    icono: string;
}

// Menú lateral de la aplicación, igual al prototipo (FaunaScan/FaunaScan, dashboard.html)
@Component({
    selector: 'app-barra-lateral',
    imports: [RouterLink, RouterLinkActive],
    templateUrl: './barra-lateral.html',
    styleUrl: './barra-lateral.css',
})
export class BarraLateral {
    abierta = input<boolean>(false);
    cerrar = output<void>();
    authService: AuthService = inject(AuthService);
    private router: Router = inject(Router);

    // Los enlaces cambian según el rol:
    // voluntario: registra y ve su contribución; investigador: además valida y hace reportes;
    // administrador: gestiona usuarios y catálogo (no registra ni valida avistamientos)
    enlaces(): EnlaceLateral[] {
        if (this.authService.rol() === 'ROLE_ADMIN') {
            return [
                {ruta: '/panel/admin', texto: 'Principal', icono: 'Principal.png'},
                {ruta: '/admin/usuarios', texto: 'Usuarios', icono: 'PerfilBlanco.png'},
                {ruta: '/admin/catalogo', texto: 'Gestionar catálogo', icono: 'AvistamientoBlanco.png'},
                {ruta: '/mapa', texto: 'Mapa', icono: 'Mapa.png'},
                {ruta: '/catalogo', texto: 'Catálogo', icono: 'CatalogoBlanco.png'},
                {ruta: '/reportes', texto: 'Reportes', icono: 'Reportes.png'},
                {ruta: '/actividades', texto: 'Comunidad', icono: 'ComunidadBlanco.png'},
            ];
        }
        const investigador = this.authService.rol() === 'ROLE_INVESTIGADOR';
        const lista: EnlaceLateral[] = [
            {ruta: this.authService.panelSegunRol(), texto: 'Principal', icono: 'Principal.png'},
            {ruta: '/registrar', texto: 'Registrar', icono: 'Registrar.png'},
            {ruta: '/mapa', texto: 'Mapa', icono: 'Mapa.png'},
            {ruta: '/catalogo', texto: 'Catálogo', icono: 'CatalogoBlanco.png'},
        ];
        if (investigador) {
            lista.push({ruta: '/reportes', texto: 'Reportes', icono: 'Reportes.png'});
            lista.push({ruta: '/verificar', texto: 'Verificar', icono: 'VerificarBlanco.png'});
        } else {
            lista.push({ruta: '/mi-contribucion', texto: 'Mi contribución', icono: 'Reportes.png'});
        }
        // HU-21: la actividad de la comunidad la ven todos los roles
        lista.push({ruta: '/actividades', texto: 'Comunidad', icono: 'ComunidadBlanco.png'});
        lista.push({ruta: '/historial', texto: 'Historial', icono: 'Historial.png'});
        return lista;
    }

    // Con sesión el logo lleva al panel del rol; sin sesión, a la página de inicio
    inicio(): string {
        return this.authService.estaLogueado() ? this.authService.panelSegunRol() : '/';
    }

    // HU-08: borra el token y vuelve al inicio
    cerrarSesion() {
        this.authService.logout();
        this.cerrar.emit();
        this.router.navigate(['/']);
    }
}
