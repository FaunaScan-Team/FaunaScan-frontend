import {inject, Service} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {environment} from '../../environments/environment';
import {UsuarioDTO} from '../models/usuario-dto';
import {EnvioNotificaciones} from '../models/envio-notificaciones';
import {ContrasenaTemporal} from '../models/contrasena-temporal';

// Gestión de usuarios del administrador (UsuarioController y NotificacionController, solo ROLE_ADMIN)
@Service()
export class AdminUsuariosService {
  private url = environment.apiUrl;
  private httpClient: HttpClient = inject(HttpClient);

  list(): Observable<UsuarioDTO[]> {
    return this.httpClient.get<UsuarioDTO[]>(this.url + '/usuarios');
  }

  // PATCH /usuarios/{id}/estado?estado=true|false
  cambiarEstado(idUsuario: number, estado: boolean): Observable<UsuarioDTO> {
    return this.httpClient.patch<UsuarioDTO>(this.url + '/usuarios/' + idUsuario + '/estado', null,
      {params: {estado: estado}});
  }

  // HU-03: genera una contraseña temporal para quien pidió restablecerla (solo la ve el admin)
  restablecerContrasena(idUsuario: number): Observable<ContrasenaTemporal> {
    return this.httpClient.patch<ContrasenaTemporal>(this.url + '/usuarios/' + idUsuario + '/restablecer-contrasena', null);
  }

  // HU-31: el voluntario subió su credencial y el admin lo aprueba como investigador
  aprobarInvestigador(idUsuario: number): Observable<UsuarioDTO> {
    return this.httpClient.patch<UsuarioDTO>(this.url + '/usuarios/' + idUsuario + '/aprobar-investigador', null);
  }

  delete(idUsuario: number) {
    return this.httpClient.delete(this.url + '/usuarios/' + idUsuario);
  }

  // HU-12 y HU-40: aviso de sistema o mantenimiento para todos los usuarios activos
  enviarAviso(mensaje: string): Observable<EnvioNotificaciones> {
    return this.httpClient.post<EnvioNotificaciones>(this.url + '/notificaciones/mantenimiento', {mensaje: mensaje});
  }
}
