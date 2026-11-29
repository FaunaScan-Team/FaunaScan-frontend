import {Component, inject} from '@angular/core';
import {MAT_DIALOG_DATA, MatDialogActions, MatDialogClose, MatDialogContent, MatDialogTitle} from '@angular/material/dialog';
import {MatButton} from '@angular/material/button';

// Lo que recibe la ventana: título, mensaje y texto del botón
export class DatosConfirmacion {
  titulo: string = '';
  mensaje: string = '';
  boton: string = '';
  soloAviso: boolean = false; // true: solo muestra el mensaje, sin botón Cancelar
}

// Ventana de confirmación antes de desactivar o eliminar. Devuelve true si el usuario acepta.
@Component({
  selector: 'app-dialogo-confirmar',
  imports: [MatDialogTitle, MatDialogContent, MatDialogActions, MatDialogClose, MatButton],
  templateUrl: './dialogo-confirmar.html',
})
export class DialogoConfirmar {
  datos: DatosConfirmacion = inject(MAT_DIALOG_DATA);
}
