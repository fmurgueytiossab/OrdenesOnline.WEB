import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, Input, OnChanges, SimpleChanges, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { Observable, Subject, catchError, map, of, startWith, switchMap } from 'rxjs';
import { ClienteService, SaldosClienteBvl, TenenciaClienteBvl } from '../../../services/ClienteService';

type Estado<T> = { tipo: 'cargando' } | { tipo: 'error' } | { tipo: 'listo'; dato: T };

function estadoConsulta<T>(consulta: Observable<T>): Observable<Estado<T>> {
  return consulta.pipe(
    map((dato): Estado<T> => ({ tipo: 'listo', dato })),
    catchError(() => of<Estado<T>>({ tipo: 'error' })),
    startWith<Estado<T>>({ tipo: 'cargando' }),
  );
}

@Component({
  selector: 'app-saldo-cliente-bvl',
  standalone: true,
  imports: [DatePipe, DecimalPipe, MatButtonModule],
  template: `
    <div class="saldo-bvl">
      <div class="saldo-linea" aria-live="polite">
        @let saldo = estadoSaldos();
        <span>Saldo de cuenta corriente</span>
        @if (saldo.tipo === 'listo') {
          <strong>{{ saldo.dato.soles | number:'1.2-2' }} PEN</strong>
          <strong>{{ saldo.dato.dolares | number:'1.2-2' }} USD</strong>
          <small>Al {{ saldo.dato.fechaCorte | date:'dd/MM/yyyy' }}</small>
        } @else if (saldo.tipo === 'error') {
          <small>No se pudieron consultar los saldos.</small>
          <button mat-button type="button" (click)="consultarSaldos()">Reintentar saldos</button>
        } @else {
          <small>Consultando saldos…</small>
        }
      </div>

      @if (instrumentoVenta) {
        <div class="saldo-linea tenencia-bvl" aria-live="polite">
          @let tenencia = estadoTenencia();
          @if (tenencia && tenencia.tipo === 'listo') {
            <span>Tenencia estimada de {{ tenencia.dato.instrumento }}</span>
            <strong>{{ tenencia.dato.cantidad | number:'1.0-6' }}
              {{ tenencia.dato.esBono ? 'unidades de tenencia de bonos' : 'acciones' }}</strong>
            <button mat-button type="button" (click)="consultarTenencia()">Actualizar tenencia</button>
          } @else if (tenencia && tenencia.tipo === 'error') {
            <small>No se pudo consultar la tenencia.</small>
            <button mat-button type="button" (click)="consultarTenencia()">Reintentar tenencia</button>
          } @else {
            <small>Consultando tenencia…</small>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .saldo-bvl {
      padding: .5rem .875rem;
      border: 1px solid #dce3ee;
      border-radius: .65rem;
      background: #f8fafc;
      color: #344054;
    }
    .saldo-linea { display: flex; align-items: center; flex-wrap: wrap; gap: .25rem .85rem; }
    .saldo-linea + .saldo-linea { margin-top: .35rem; padding-top: .35rem; border-top: 1px solid #e4e7ec; }
    .saldo-linea strong { color: #172033; font-variant-numeric: tabular-nums; }
    .saldo-linea small { color: #475467; }
  `,
})
export class SaldoClienteBvlComponent implements OnChanges {
  @Input({ required: true }) cosabcli = '';
  @Input() instrumentoVenta = '';

  private readonly api = inject(ClienteService);
  private readonly solicitudesSaldos = new Subject<string>();
  private readonly solicitudesTenencia = new Subject<{ cosabcli: string; instrumento: string } | null>();

  readonly estadoSaldos = signal<Estado<SaldosClienteBvl>>({ tipo: 'cargando' });
  readonly estadoTenencia = signal<Estado<TenenciaClienteBvl> | null>(null);

  constructor() {
    this.solicitudesSaldos.pipe(
      switchMap(codigo => estadoConsulta(this.api.saldosBvl(codigo))),
      takeUntilDestroyed(),
    ).subscribe(estado => this.estadoSaldos.set(estado));

    this.solicitudesTenencia.pipe(
      switchMap(consulta => consulta
        ? estadoConsulta(this.api.tenenciaBvl(consulta.cosabcli, consulta.instrumento))
        : of(null)),
      takeUntilDestroyed(),
    ).subscribe(estado => this.estadoTenencia.set(estado));
  }

  ngOnChanges(cambios: SimpleChanges): void {
    if (cambios['cosabcli']) this.consultarSaldos();
    this.consultarTenencia();
  }

  consultarSaldos(): void {
    this.solicitudesSaldos.next(this.cosabcli);
  }

  consultarTenencia(): void {
    this.solicitudesTenencia.next(this.instrumentoVenta
      ? { cosabcli: this.cosabcli, instrumento: this.instrumentoVenta }
      : null);
  }
}
