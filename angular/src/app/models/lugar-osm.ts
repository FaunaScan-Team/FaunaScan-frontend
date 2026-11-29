// Parte de la respuesta de Nominatim (OpenStreetMap) que usamos para nombrar el lugar
export class DireccionOsm {
  village: string = '';
  town: string = '';
  city: string = '';
  municipality: string = '';
  county: string = '';
  state: string = '';
}

export class LugarOsm {
  display_name: string = '';
  address: DireccionOsm = new DireccionOsm();
}
