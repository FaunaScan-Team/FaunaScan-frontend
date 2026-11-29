// Mismos campos que MapaAvistamientoDTO del backend (GET /avistamientos/mapa)
export class MapaAvistamiento {
    idAvistamiento: number = 0;
    nombreComun: string = '';
    estadoConservacion: string = '';
    latitud: number = 0;
    longitud: number = 0;
    nombreCientifico: string = '';
    fechaAvistamiento: string = '';
    nombreUsuario: string = '';
    rutaImagen: string = '';
}
