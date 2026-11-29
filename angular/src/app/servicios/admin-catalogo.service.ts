import {inject, Service} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {environment} from '../../environments/environment';
import {Especie} from '../models/especie';
import {Familia} from '../models/familia';
import {CategoriaConservacion} from '../models/categoria-conservacion';

// Catálogo del administrador: especies, familias y categorías de conservación.
// Listar es público para cualquier usuario con sesión; crear, editar y eliminar es solo ROLE_ADMIN.
@Service()
export class AdminCatalogoService {
  private url = environment.apiUrl;
  private httpClient: HttpClient = inject(HttpClient);

  listEspecies(): Observable<Especie[]> {
    return this.httpClient.get<Especie[]>(this.url + '/especies');
  }

  // Sin idEspecie: lo genera la base de datos (si se manda 0, Hibernate busca una especie con id 0)
  insertEspecie(especie: Especie): Observable<Especie> {
    const nueva = {
      idFamilia: especie.idFamilia,
      idCategoria: especie.idCategoria,
      nombreComun: especie.nombreComun,
      nombreCientifico: especie.nombreCientifico,
      imagenReferencia: especie.imagenReferencia,
      pistasIdentificacion: especie.pistasIdentificacion,
    };
    return this.httpClient.post<Especie>(this.url + '/especies', nueva);
  }

  updateEspecie(especie: Especie): Observable<Especie> {
    return this.httpClient.put<Especie>(this.url + '/especies/' + especie.idEspecie, especie);
  }

  deleteEspecie(id: number) {
    return this.httpClient.delete(this.url + '/especies/' + id);
  }

  listFamilias(): Observable<Familia[]> {
    return this.httpClient.get<Familia[]>(this.url + '/familias');
  }

  insertFamilia(familia: Familia): Observable<Familia> {
    return this.httpClient.post<Familia>(this.url + '/familias', {nombre: familia.nombre, descripcion: familia.descripcion});
  }

  updateFamilia(familia: Familia): Observable<Familia> {
    return this.httpClient.put<Familia>(this.url + '/familias/' + familia.idFamilia, familia);
  }

  deleteFamilia(id: number) {
    return this.httpClient.delete(this.url + '/familias/' + id);
  }

  listCategorias(): Observable<CategoriaConservacion[]> {
    return this.httpClient.get<CategoriaConservacion[]>(this.url + '/categorias-conservacion');
  }

  insertCategoria(categoria: CategoriaConservacion): Observable<CategoriaConservacion> {
    return this.httpClient.post<CategoriaConservacion>(this.url + '/categorias-conservacion',
      {nombre: categoria.nombre, descripcion: categoria.descripcion});
  }

  updateCategoria(categoria: CategoriaConservacion): Observable<CategoriaConservacion> {
    return this.httpClient.put<CategoriaConservacion>(this.url + '/categorias-conservacion/' + categoria.idCategoria, categoria);
  }

  deleteCategoria(id: number) {
    return this.httpClient.delete(this.url + '/categorias-conservacion/' + id);
  }
}
