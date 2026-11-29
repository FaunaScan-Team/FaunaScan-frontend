import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

// Pestañas comunes de la sección Reportes (HU-18, HU-19, HU-49, HU-57):
// así desde "Reportes" del menú se llega también a Tendencias, Resumen mensual y Mis reportes.
@Component({
  selector: 'app-reportes-pestanas',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './reportes-pestanas.html',
  styleUrl: './reportes-pestanas.css',
})
export class ReportesPestanas {}
