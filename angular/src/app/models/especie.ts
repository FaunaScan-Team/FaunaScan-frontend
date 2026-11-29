// Nombre científico de la opción "Especie no identificada" (para animales que no están en el catálogo)
export const NO_IDENTIFICADA = 'No identificada';

export class Especie {
    idEspecie: number = 0;
    idFamilia: number = 0;
    nombreFamilia: string = '';
    idCategoria: number = 0;
    nombreCategoria: string = '';
    nombreComun: string = '';
    nombreCientifico: string = '';
    imagenReferencia: string = '';
    pistasIdentificacion: string = '';
}