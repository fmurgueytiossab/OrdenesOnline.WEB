import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';
import { ValorService } from '../../../services/ValorService';
import { MarketHoursService, MarketHoursSnapshot } from '../../services/market-hours.service';
import { OrderFormComponent } from './order-form';

describe('OrderFormComponent market hours', () => {
  let fixture: ComponentFixture<OrderFormComponent>;
  const current = signal<MarketHoursSnapshot | null>(null);
  const snackBar = { open: vi.fn() };
  const state: MarketHoursSnapshot = {
    serverNow: '2026-09-07T15:00:00-05:00', today: '2026-09-07',
    opensAt: '2026-09-07T06:00:00-05:00', closesAt: '2026-09-07T15:00:00-05:00',
    isOpen: false, nextOpenAt: '2026-09-08T06:00:00-05:00',
    validForDate: '2026-09-08', nextTransitionAt: '2026-09-08T06:00:00-05:00', applyToAllMarkets: true,
  };

  beforeEach(async () => {
    current.set(state);
    snackBar.open.mockClear();
    await TestBed.configureTestingModule({
      imports: [OrderFormComponent],
      providers: [
        { provide: MarketHoursService, useValue: { current, failed: signal(false), refresh: vi.fn() } },
        { provide: ValorService, useValue: { getAll: () => of([]) } },
      ],
    }).overrideProvider(MatSnackBar, { useValue: snackBar }).compileComponents();
    fixture = TestBed.createComponent(OrderFormComponent);
    fixture.componentRef.setInput('markets', [{ code: 'BVL', name: 'BVL' }]);
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  function fill() {
    const form = fixture.componentInstance;
    form.instrumento = 'ABC'; form.cantidad = 10; form.precio = 5;
    return form;
  }

  it('lets clients submit an explicit next-session validity after closing', () => {
    const form = fill();
    const emit = vi.spyOn(form.orderSubmitted, 'emit');
    expect(form.controlsDisabled).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Solo para mañana');
    expect(fixture.nativeElement.textContent).toContain('08/09/2026');
    form.submit();
    expect(emit).toHaveBeenCalledWith(expect.objectContaining({ vigencia: 'Solo el 08/09/2026' }));
  });

  it('blocks representatives at closing and preserves the draft until reopening', () => {
    const form = fill();
    fixture.componentRef.setInput('portal', 'representatives');
    current.set({ ...state, isOpen: true, validForDate: state.today });
    fixture.detectChanges();
    expect(form.controlsDisabled).toBe(false);
    current.set(state);
    fixture.detectChanges();
    const emit = vi.spyOn(form.orderSubmitted, 'emit');
    form.submit();
    expect(emit).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.schedule-blocker').textContent).toContain('08/09/2026, 06:00');
    expect(fixture.nativeElement.querySelector('.order-form').hasAttribute('inert')).toBe(true);
    current.set({ ...state, isOpen: true, today: '2026-09-08', validForDate: '2026-09-08' });
    fixture.detectChanges();
    expect(form.controlsDisabled).toBe(false);
    expect(form.instrumento).toBe('ABC');
  });

  it('renders Mercado as a dropdown for representatives', () => {
    fixture.componentRef.setInput('portal', 'representatives');
    fixture.componentRef.setInput('marketControl', 'select');
    fixture.detectChanges();

    const marketControl = fixture.nativeElement.querySelector('.channel-control');
    expect(marketControl.textContent).toContain('Mercado');
    expect(marketControl.querySelector('mat-select')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.market-options')).toBeNull();
  });

  it('names the next session instead of tomorrow when the next day is not a trading day', () => {
    current.set({ ...state, today: '2026-09-11', validForDate: '2026-09-14' });
    fixture.detectChanges();
    expect(fixture.componentInstance.validityLabel('Hoy')).toBe('Próxima sesión');
    expect(fixture.nativeElement.textContent).toContain('14/09/2026');
  });

  it('envía el presupuesto de compra a mercado en la moneda del ticker y conserva la orden por títulos', async () => {
    const form = fixture.componentInstance;
    const emit = vi.spyOn(form.orderSubmitted, 'emit');
    const page = fixture.nativeElement as HTMLElement;
    form.valores = [
      { cosabval: 1, mnemo: 'ABC', comon: '02', estado: '0' },
      { cosabval: 2, mnemo: 'LOCAL', comon: '01', estado: '0' },
    ];
    form.instrumento = 'abc';
    form.validateInstrument();
    page.querySelectorAll<HTMLInputElement>('.quantity-mode input')[1].click();
    form.esAMercado = true;
    form.updateOrderType();
    await fixture.whenStable();
    fixture.detectChanges();

    const monto = page.querySelector<HTMLInputElement>('input[name="montoManual"]')!;
    expect(monto.disabled).toBe(false);
    expect(monto.value).toBe('');
    const etiqueta = monto.closest('mat-form-field')?.querySelector('.mdc-floating-label--float-above');
    expect(etiqueta?.textContent?.trim()).toBe('Monto máximo');
    expect(monto.closest('mat-form-field')?.textContent).toContain('USD');
    expect(page.querySelector('input[name="cantidad"]')).toBeNull();
    for (const [typed, formatted] of [
      ['15.', '15.'], ['15.65', '15.65'], ['1762.645', '1,762.645'],
    ]) {
      monto.value = typed;
      monto.dispatchEvent(new InputEvent('input', { bubbles: true }));
      expect(monto.value).toBe(formatted);
    }
    fixture.detectChanges();
    expect(page.querySelector('.amount-error')?.textContent).toContain('hasta dos decimales');
    form.submit();
    expect(emit).not.toHaveBeenCalled();

    monto.value = '4000,25';
    monto.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste', data: monto.value }));
    expect(monto.value).toBe('1,762.645');

    monto.value = '4000.25';
    monto.setSelectionRange(2, 2);
    monto.dispatchEvent(new InputEvent('input', { bubbles: true }));
    fixture.detectChanges();
    expect(monto.value).toBe('4,000.25');
    expect(monto.selectionStart).toBe(3);
    expect(page.querySelector('.amount-currency')?.textContent?.trim()).toBe('USD');
    expect(page.querySelector('.order-summary')?.textContent).toContain('Monto máximo');
    page.querySelector<HTMLButtonElement>('.submit-button')!.click();
    expect(emit).toHaveBeenLastCalledWith(expect.objectContaining({
      cantidad: 0, monto: 4000.25, moneda: 'Dólares', instrumento: 'ABC', tipoOrden: 'Mercado', precio: null,
    }));

    form.selectInstrument('LOCAL');
    fixture.detectChanges();
    expect(form.montoManual).toBeNull();
    expect(monto.value).toBe('');
    expect(page.querySelector('.amount-currency')?.textContent?.trim()).toBe('PEN');
    form.montoManual = 0.001;
    form.submit();
    expect(emit).toHaveBeenCalledTimes(1);
    form.montoManual = 4000;
    form.submit();
    expect(emit).toHaveBeenLastCalledWith(expect.objectContaining({ monto: 4000, moneda: 'Soles' }));

    page.querySelectorAll<HTMLInputElement>('.quantity-mode input')[0].click();
    form.cantidad = 5000;
    form.submit();
    expect(emit).toHaveBeenLastCalledWith(expect.objectContaining({ cantidad: 5000, monto: null, precio: null }));
  });

  it('rejects an expired custom date and waits when the server schedule is unavailable', () => {
    const form = fill();
    const emit = vi.spyOn(form.orderSubmitted, 'emit');
    form.tipoVigencia = 'Fecha'; form.fechaSeleccionada = new Date(2026, 8, 7);
    form.submit();
    expect(emit).not.toHaveBeenCalled();
    expect(snackBar.open).toHaveBeenCalled();
    current.set(null);
    expect(form.controlsDisabled).toBe(true);
  });
});
