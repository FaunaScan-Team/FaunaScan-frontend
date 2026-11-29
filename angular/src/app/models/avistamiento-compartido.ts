// Mismos campos que AvistamientoCompartidoDTO del backend
export class AvistamientoCompartido {
  idCompartido: number = 0;
  idAvistamiento: number = 0;
  idInvestigadorOrigen: number = 0;
  idInvestigadorDestino: number = 0;
  mensaje: string = '';
  fechaCompartido: string = '';
  // Solo lectura: los llena el backend para mostrar nombres en lugar de ids
  nombreInvestigadorOrigen: string = '';
  nombreInvestigadorDestino: string = '';
  nombreEspecie: string = '';
}
