import {inject, Service} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {LugarOsm} from '../models/lugar-osm';

// HU-42: OpenStreetMap (Nominatim, gratis y sin clave) convierte latitud y longitud en el nombre del lugar.
// No es nuestra API, por eso el interceptor no le agrega el token.
@Service()
export class LugarService {
  private url = 'https://nominatim.openstreetmap.org/reverse';
  private httpClient: HttpClient = inject(HttpClient);

  buscarNombre(latitud: number, longitud: number): Observable<LugarOsm> {
    return this.httpClient.get<LugarOsm>(this.url, {
      params: {format: 'jsonv2', lat: latitud, lon: longitud, zoom: 12, 'accept-language': 'es'}
    });
  }
}
