import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatNativeDateModule } from '@angular/material/core';
import { MatRadioModule } from '@angular/material/radio';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import { Valor } from '../../../Model/Valor';
import { ValorService } from '../../../services/ValorService';
import { MarketOption, OrderFormValue } from '../../models/order-form-value';
import { MarketHoursService } from '../../services/market-hours.service';
import { SaldoClienteBvlComponent } from './saldo-cliente-bvl';

@Component({
  selector: 'app-order-form',
  standalone: true,
  templateUrl: './order-form.html',
  styleUrls: ['./order-form.css'],
  imports: [
    CommonModule,
    FormsModule,
    MatAutocompleteModule,
    MatButtonModule,
    MatCheckboxModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    MatNativeDateModule,
    MatRadioModule,
    MatSelectModule,
    MatSnackBarModule,
    SaldoClienteBvlComponent,
  ],
})
export class OrderFormComponent implements OnInit {
  readonly operationTypes = ['Compra', 'Venta'] as const;
  @Input() markets: MarketOption[] = [];
  @Input() codigoClienteSaldo = '';
  @Input() marketControl: 'radio' | 'select' = 'radio';
  @Input() submitting = false;
  @Input() submissionBlocked = false;
  @Input() disabled = false;
  @Input() initialValue: Partial<OrderFormValue> | null = null;
  @Input() cancelLabel = 'Volver';
  @Input() showCancelArrow = true;
  @Input() portal: 'representatives' | 'clients' = 'clients';
  readonly marketHours = inject(MarketHoursService);

  @Output() orderSubmitted = new EventEmitter<OrderFormValue>();
  @Output() cancelled = new EventEmitter<void>();
  @Output() instrumentChanged = new EventEmitter<string>();

  tipo = 'Compra';
  modoCantidad: 'cantidad' | 'monto' = 'cantidad';
  cantidad: number | null = null;
  instrumento = '';
  instrumentoConfirmado = '';
  esAMercado = false;
  tipoOrden = 'Limite';
  precio: number | null = null;
  mercado = '';
  textoMontoManual = '';
  moneda = '';
  descripcionMoneda = '';
  tipoVigencia = 'Hoy';
  fechaSeleccionada: Date | null = null;
  get minFecha(): Date {
    const state = this.marketHours.current();
    const value = state?.validForDate ?? this.peruToday();
    const date = this.dateFromIso(value);
    if (value === state?.today) date.setDate(date.getDate() + 1);
    return date;
  }

  get scheduleApplies(): boolean {
    return this.marketHours.current()?.applyToAllMarkets !== false
      || ['BVL', '01', 'LOCAL'].includes(this.mercado.toUpperCase());
  }

  get scheduleBlocked(): boolean {
    const state = this.marketHours.current();
    return !state || this.portal === 'representatives' && this.scheduleApplies && !state.isOpen;
  }

  get controlsDisabled(): boolean { return this.disabled || this.scheduleBlocked; }

  get dayValidityDate(): string {
    const state = this.marketHours.current();
    return (this.scheduleApplies ? state?.validForDate : state?.today) ?? this.peruToday();
  }

  get deferredValidity(): boolean {
    const state = this.marketHours.current();
    return !!state && this.scheduleApplies && state.validForDate !== state.today;
  }

  valores: Valor[] = [];
  valoresFiltrados: Valor[] = [];

  constructor(
    private readonly valorService: ValorService,
    private readonly snackBar: MatSnackBar,
  ) {}

  ngOnInit(): void {
    this.mercado = this.markets[0]?.code ?? '';

    if (this.initialValue) {
      this.applyInitialValue(this.initialValue);
      this.instrumentChanged.emit(this.instrumento);
    }

    this.valorService.getAll().subscribe({
      next: (data) => {
        this.valores = data;
        if (this.initialValue?.instrumento && this.instrumento === this.initialValue.instrumento) {
          this.validateInstrument();
        }
      },
      error: () => this.showError('No se pudo cargar el catálogo de instrumentos'),
    });
  }

  get porMonto(): boolean { return this.modoCantidad === 'monto'; }
  get monedaTicker(): 'PEN' | 'USD' | '' { return this.moneda === '01' ? 'PEN' : this.moneda === '02' ? 'USD' : ''; }

  get montoManual(): number | null {
    return /\d/.test(this.textoMontoManual) ? Number(this.textoMontoManual.replaceAll(',', '')) : null;
  }

  set montoManual(monto: number | null) {
    this.textoMontoManual = monto === null ? '' : this.formatearMonto(String(monto));
  }

  get montoManualValido(): boolean {
    const monto = this.montoManual;
    if (monto === null || monto <= 0) return false;
    const centavos = Math.round(monto * 100);
    return Number.isSafeInteger(centavos) && monto === centavos / 100
      && !/\.\d{2}\d*[1-9]/.test(this.textoMontoManual);
  }

  get monto(): number | null {
    if (this.porMonto) return this.montoManual;
    if (this.cantidad === null) return null;
    if (this.cantidad > 0 && this.esAMercado) return null;
    if (this.cantidad > 0 && this.precio !== null) {
      return Number((this.cantidad * this.precio).toFixed(2));
    }
    return null;
  }

  get selectedMarket(): MarketOption | undefined {
    return this.markets.find((market) => market.code === this.mercado);
  }

  marketBadge(market: MarketOption): string {
    return market.code.slice(0, 2).toUpperCase();
  }

  operationDescription(operation: string): string {
    return operation === 'Venta' ? 'Vender posiciones' : 'Adquirir valores';
  }

  validityLabel(value: string): string {
    if (value === 'Fecha') return 'Hasta una fecha';
    if (this.deferredValidity) {
      const tomorrow = this.dateFromIso(this.marketHours.current()!.today);
      tomorrow.setDate(tomorrow.getDate() + 1);
      return this.isoDate(tomorrow) === this.dayValidityDate ? 'Solo para mañana' : 'Próxima sesión';
    }
    return 'Por hoy';
  }

  validityDescription(value: string): string {
    if (value === 'Fecha') return 'Elige el último día de vigencia';
    return `Solo el ${this.formatDate(this.dayValidityDate)} · hasta el cierre`;
  }

  submit(): void {
    if (this.controlsDisabled || this.submitting || this.submissionBlocked) return;

    if (!this.mercado) {
      this.showError('Debe seleccionar un mercado');
      return;
    }

    if (!this.tipo || !this.instrumento || (!this.esAMercado && this.precio === null)) {
      this.showError('Complete todos los campos obligatorios');
      return;
    }

    if (this.tipoVigencia === 'Fecha' && !this.fechaSeleccionada) {
      this.showError('Debe seleccionar la fecha de vigencia');
      return;
    }

    if (this.tipoVigencia === 'Fecha' && this.fechaSeleccionada
      && this.isoDate(this.fechaSeleccionada) < this.dayValidityDate) {
      this.showError(`La vigencia debe ser desde el ${this.formatDate(this.dayValidityDate)}. Revisa la fecha.`);
      return;
    }

    if (!this.esAMercado && (this.precio ?? 0) <= 0) {
      this.showError('El precio límite debe ser mayor a cero');
      return;
    }

    const cantidad = this.porMonto ? 0 : this.cantidad ?? 0;
    const monto = this.monto;
    if (this.porMonto) {
      if (!this.monedaTicker) {
        this.showError('Selecciona un ticker con moneda definida para enviar por monto');
        return;
      }
      if (monto === null || !this.montoManualValido) {
        this.showError('Ingresa un monto positivo con hasta dos decimales');
        return;
      }
      if (!this.esAMercado && this.precio !== null && monto < this.precio) {
        this.showError('El monto debe ser mayor o igual al precio límite');
        return;
      }
    } else if (!Number.isInteger(cantidad) || cantidad <= 0 || cantidad > 2147483647) {
      this.showError('Ingresa una cantidad entera de títulos mayor a cero, dentro del límite admitido');
      return;
    }

    this.orderSubmitted.emit({
      tipo: this.tipo,
      cantidad,
      instrumento: this.instrumento,
      tipoOrden: this.tipoOrden,
      precio: this.esAMercado ? null : this.precio,
      monto,
      mercado: this.mercado,
      moneda: this.descripcionMoneda,
      vigencia: this.buildValidity(),
    });
  }

  reset(): void {
    this.instrumentChanged.emit('');
    this.tipo = 'Compra';
    this.modoCantidad = 'cantidad';
    this.cantidad = null;
    this.instrumento = '';
    this.instrumentoConfirmado = '';
    this.esAMercado = false;
    this.tipoOrden = 'Limite';
    this.precio = null;
    this.mercado = this.markets[0]?.code ?? '';
    this.montoManual = null;
    this.moneda = '';
    this.descripcionMoneda = '';
    this.tipoVigencia = 'Hoy';
    this.fechaSeleccionada = null;
    this.valoresFiltrados = [];
  }

  filterValues(text: string): void {
    this.instrumentoConfirmado = '';
    this.aplicarMoneda('');
    this.instrumentChanged.emit('');
    if (!text) {
      this.valoresFiltrados = [];
      return;
    }
    const filter = text.toLowerCase();
    this.valoresFiltrados = this.valores.filter((value) => value.mnemo.toLowerCase().includes(filter));
  }

  validateInstrument(): void {
    this.confirmarInstrumento(this.instrumento);
  }

  selectInstrument(mnemo: string): void {
    this.valoresFiltrados = [];
    this.confirmarInstrumento(mnemo);
  }

  private confirmarInstrumento(texto: string): void {
    const ticker = texto.trim().toUpperCase();
    const candidatos = this.valores.filter(valor => valor.mnemo.trim().toUpperCase() === ticker);
    const monedas = new Set(candidatos.map(valor => valor.comon.trim()));
    this.instrumento = candidatos[0]?.mnemo.trim() ?? '';
    this.instrumentoConfirmado = this.instrumento;
    this.aplicarMoneda(monedas.size === 1 ? candidatos[0].comon.trim() : '');
    this.instrumentChanged.emit(this.instrumento);
  }

  private aplicarMoneda(codigo: string): void {
    if (this.moneda && this.moneda !== codigo) this.montoManual = null;
    this.moneda = codigo;
    this.descripcionMoneda = codigo === '01' ? 'Soles' : codigo === '02' ? 'Dólares' : '';
  }

  editarMontoManual(input: HTMLInputElement, event: Event): void {
    const { data, inputType } = event as InputEvent;
    const pos = input.selectionStart ?? input.value.length;
    const texto = inputType === 'insertText' && data === ','
      ? `${input.value.slice(0, pos - 1)}.${input.value.slice(pos)}`
      : input.value;
    const montoSinSeparadores = texto.replaceAll(',', '');
    const datoPegado = inputType === 'insertFromPaste' || inputType === 'insertFromDrop';
    // Validate the copied text before removing separators to avoid changing its value.
    const formatoPegado = /^-?(?:\d+|\d{1,3}(?:,\d{3})+)?(?:\.\d*)?$/;
    if (!/^-?\d*(?:\.\d*)?$/.test(montoSinSeparadores) || (datoPegado && !formatoPegado.test(data ?? texto))) {
      input.value = this.textoMontoManual;
      const anterior = Math.max(0, pos - (data?.length ?? 0));
      input.setSelectionRange(anterior, anterior);
      return;
    }

    const textoFormateado = this.formatearMonto(montoSinSeparadores);
    if (input.value !== textoFormateado) {
      // Keep the caret next to the same digit when the thousands groups change.
      const caracteres = texto.slice(0, pos).replaceAll(',', '').length;
      let cursor = 0;
      for (let leidos = 0; leidos < caracteres; cursor++) {
        if (textoFormateado[cursor] !== ',') leidos++;
      }
      if (inputType === 'deleteContentForward' && textoFormateado[cursor] === ',') cursor++;
      input.value = textoFormateado;
      input.setSelectionRange(cursor, cursor);
    }
    this.textoMontoManual = textoFormateado;
  }

  private formatearMonto(texto: string): string {
    const [entero, decimales] = texto.split('.');
    const agrupado = entero.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return decimales === undefined ? agrupado : `${agrupado}.${decimales}`;
  }

  formatPrice(): void {
    if (this.precio === null) return;
    this.precio = this.precio <= 0 || Number.isNaN(this.precio) ? null : Number(this.precio.toFixed(3));
  }

  updateOrderType(): void {
    this.tipoOrden = this.esAMercado ? 'Mercado' : 'Limite';
    if (this.esAMercado) this.precio = null;
  }

  updateValidity(): void {
    if (this.tipoVigencia !== 'Fecha') this.fechaSeleccionada = null;
  }

  private buildValidity(): string {
    if (this.tipoVigencia === 'Fecha' && this.fechaSeleccionada) {
      const day = this.fechaSeleccionada.getDate().toString().padStart(2, '0');
      const month = (this.fechaSeleccionada.getMonth() + 1).toString().padStart(2, '0');
      return `Hasta el ${day}/${month}/${this.fechaSeleccionada.getFullYear()}`;
    }
    return `Solo el ${this.formatDate(this.dayValidityDate)}`;
  }

  private peruToday(): string {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }

  private dateFromIso(value: string): Date {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  private isoDate(value: Date): string {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
  }

  private formatDate(value: string): string { return value.split('-').reverse().join('/'); }

  private applyInitialValue(value: Partial<OrderFormValue>): void {
    this.tipo = value.tipo ?? this.tipo;
    this.cantidad = value.cantidad ?? this.cantidad;
    this.modoCantidad = value.cantidad === 0 && (value.monto ?? 0) > 0 ? 'monto' : 'cantidad';
    this.instrumento = value.instrumento ?? this.instrumento;
    this.esAMercado = value.tipoOrden?.toLowerCase() === 'mercado';
    this.tipoOrden = this.esAMercado ? 'Mercado' : 'Limite';
    this.precio = this.esAMercado ? null : (value.precio ?? this.precio);
    this.mercado = value.mercado ?? this.mercado;
    this.montoManual = value.monto ?? this.montoManual;
    const moneda = value.moneda?.trim().toUpperCase();
    this.aplicarMoneda(moneda === 'USD' || moneda === 'DÓLARES' ? '02' : moneda === 'PEN' || moneda === 'SOLES' ? '01' : '');
    this.tipoVigencia = 'Hoy';
  }

  private showError(message: string): void {
    this.snackBar.open(`⚠️ ${message}`, '', {
      duration: 3000,
      horizontalPosition: 'center',
      verticalPosition: 'top',
      panelClass: ['snack-error'],
    });
  }
}
