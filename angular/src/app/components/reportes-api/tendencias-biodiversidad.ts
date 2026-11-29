import { Component, ElementRef, OnDestroy, OnInit, ViewChild, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ReportesPestanas } from './reportes-pestanas';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { Chart, registerables } from 'chart.js';
import { ReportesApiService, TendenciasApi, TendenciaEspecieApi } from '../../servicios/reportes-api.service';
import { CambioEspecie, ResumenTendencia } from '../../models/tendencia-resumen';

Chart.register(...registerables);

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];

@Component({
  selector: 'app-tendencias-biodiversidad',
  imports: [RouterLink, ReportesPestanas, MatFormFieldModule, MatSelectModule],
  templateUrl: './tendencias-biodiversidad.html',
  styleUrl: './reportes-api.css',
})
export class TendenciasBiodiversidad implements OnInit, OnDestroy {
  private readonly api = inject(ReportesApiService);
  @ViewChild('lienzoMeses', { static: true }) private meses!: ElementRef<HTMLCanvasElement>;
  @ViewChild('lienzoZonas', { static: true }) private zonas!: ElementRef<HTMLCanvasElement>;
  private graficoMensual: Chart<'line'> | null = null;
  private graficoZonas: Chart<'bar'> | null = null;
  private datos: TendenciasApi | null = null;

  readonly especies = signal<string[]>([]);
  readonly especie = signal('');
  readonly resumen = signal<ResumenTendencia>(new ResumenTendencia());
  readonly cambios = signal<CambioEspecie[]>([]);
  readonly mesCambioAnterior = signal('');
  readonly mesCambioActual = signal('');
  readonly hayMeses = signal(false);
  readonly hayZonas = signal(false);
  readonly cargando = signal(false);
  readonly error = signal('');

  ngOnInit(): void {
    this.actualizar();
  }

  actualizar(): void {
    this.cargando.set(true);
    this.error.set('');
    this.api.tendencias().subscribe({
      next: data => {
        this.datos = data;
        const nombres: string[] = [];
        for (const fila of this.filas()) {
          if (!nombres.includes(fila.nombreComun)) nombres.push(fila.nombreComun);
        }
        this.especies.set(nombres.sort());
        this.cargando.set(false);
        this.calcular();
      },
      error: (err: { status: number }) => {
        this.cargando.set(false);
        this.datos = null;
        this.destruirGraficos();
        this.error.set(err.status === 403 ? 'No tienes autorización para consultar tendencias.' :
          'No se pudieron consultar las tendencias. Inténtalo de nuevo.');
      },
    });
  }

  seleccionarEspecie(valor: string): void {
    this.especie.set(valor);
    this.calcular();
  }

  // Texto de la variación entre el mes anterior y el último mes
  variacion(): string {
    const r = this.resumen();
    if (r.totalMesAnterior === 0) return 'Sin datos del mes anterior';
    const porcentaje = Math.round((r.totalMesActual - r.totalMesAnterior) * 100 / r.totalMesAnterior);
    return (porcentaje > 0 ? '+' : '') + porcentaje + '% frente a ' + r.mesAnterior;
  }

  tendencia(cambio: CambioEspecie): string {
    if (cambio.actual > cambio.anterior) return 'Aumenta';
    if (cambio.actual < cambio.anterior) return 'Disminuye';
    return 'Se mantiene';
  }

  claseTendencia(cambio: CambioEspecie): string {
    if (cambio.actual > cambio.anterior) return 'fs-tendencia fs-tendencia--sube';
    if (cambio.actual < cambio.anterior) return 'fs-tendencia fs-tendencia--baja';
    return 'fs-tendencia';
  }

  private filas(): TendenciaEspecieApi[] {
    return this.datos && this.datos.porEspecie ? this.datos.porEspecie : [];
  }

  private clave(fila: TendenciaEspecieApi): string {
    return fila.anio + '-' + String(fila.mes).padStart(2, '0');
  }

  private nombreMes(clave: string): string {
    const partes = clave.split('-');
    return MESES[Number(partes[1]) - 1] + ' ' + partes[0];
  }

  // Calcula las cifras, la tabla de cambios y vuelve a dibujar los gráficos
  private calcular(): void {
    const todas = this.filas();
    const elegidas = todas.filter(f => this.especie() === '' || f.nombreComun === this.especie());

    const porMes = new Map<string, number>();
    const especiesVistas: string[] = [];
    let total = 0;
    for (const fila of elegidas) {
      const clave = this.clave(fila);
      porMes.set(clave, (porMes.has(clave) ? porMes.get(clave)! : 0) + fila.totalAvistamientos);
      total += fila.totalAvistamientos;
      if (!especiesVistas.includes(fila.nombreComun)) especiesVistas.push(fila.nombreComun);
    }
    const meses = [...porMes.keys()].sort();

    const resumen = new ResumenTendencia();
    resumen.totalAvistamientos = total;
    resumen.totalEspecies = especiesVistas.length;
    for (const mes of meses) {
      if (porMes.get(mes)! > resumen.totalMesPico) {
        resumen.totalMesPico = porMes.get(mes)!;
        resumen.mesPico = this.nombreMes(mes);
      }
    }
    if (meses.length > 0) {
      const ultimo = meses[meses.length - 1];
      resumen.mesActual = this.nombreMes(ultimo);
      resumen.totalMesActual = porMes.get(ultimo)!;
    }
    if (meses.length > 1) {
      const penultimo = meses[meses.length - 2];
      resumen.mesAnterior = this.nombreMes(penultimo);
      resumen.totalMesAnterior = porMes.get(penultimo)!;
    }
    this.resumen.set(resumen);
    this.cambios.set(this.calcularCambios(todas));
    this.dibujar(meses, porMes);
  }

  // Especies del último mes comparadas con el mes anterior (las que más cambiaron primero)
  private calcularCambios(todas: TendenciaEspecieApi[]): CambioEspecie[] {
    const meses = [...new Set(todas.map(f => this.clave(f)))].sort();
    if (meses.length < 2) return [];
    const actual = meses[meses.length - 1];
    const anterior = meses[meses.length - 2];
    this.mesCambioActual.set(this.nombreMes(actual));
    this.mesCambioAnterior.set(this.nombreMes(anterior));
    const lista: CambioEspecie[] = [];
    for (const fila of todas) {
      const clave = this.clave(fila);
      if (clave !== actual && clave !== anterior) continue;
      let cambio = lista.find(c => c.nombreComun === fila.nombreComun);
      if (!cambio) {
        cambio = new CambioEspecie();
        cambio.nombreComun = fila.nombreComun;
        lista.push(cambio);
      }
      if (clave === actual) cambio.actual += fila.totalAvistamientos;
      else cambio.anterior += fila.totalAvistamientos;
    }
    return lista
      .sort((a, b) => Math.abs(b.actual - b.anterior) - Math.abs(a.actual - a.anterior))
      .slice(0, 8);
  }

  private dibujar(meses: string[], porMes: Map<string, number>): void {
    this.destruirGraficos();
    this.hayMeses.set(meses.length > 0);
    if (meses.length > 0) {
      this.graficoMensual = new Chart(this.meses.nativeElement, {
        type: 'line',
        data: {
          labels: meses.map(m => this.nombreMes(m)),
          datasets: [{
            label: this.especie() === '' ? 'Todas las especies' : this.especie(),
            data: meses.map(m => porMes.get(m)!), borderColor: '#002D1C', backgroundColor: '#d4edda',
            borderWidth: 3, tension: 0.25, pointRadius: 4, fill: true,
          }]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
        },
      });
    }

    const zonas = this.datos && this.datos.zonasMasActivas ? this.datos.zonasMasActivas.slice(0, 10) : [];
    this.hayZonas.set(zonas.length > 0);
    if (zonas.length > 0) {
      this.graficoZonas = new Chart(this.zonas.nativeElement, {
        type: 'bar',
        data: {
          // Solo el nombre del lugar (antes de la coma) para que la etiqueta no se corte
          labels: zonas.map(z => z.direccion.split(',')[0]),
          datasets: [{ label: 'Avistamientos validados', data: zonas.map(z => z.totalAvistamientos), backgroundColor: '#2f7d55' }]
        },
        options: {
          indexAxis: 'y', responsive: true, maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: { x: { beginAtZero: true, ticks: { precision: 0 } } },
        },
      });
    }
  }

  private destruirGraficos(): void {
    if (this.graficoMensual) this.graficoMensual.destroy();
    if (this.graficoZonas) this.graficoZonas.destroy();
    this.graficoMensual = null;
    this.graficoZonas = null;
  }

  ngOnDestroy(): void {
    this.destruirGraficos();
  }
}
