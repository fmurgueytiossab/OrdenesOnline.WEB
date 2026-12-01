import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { PortalFeedbackService } from '../../../shared/portal-feedback.service';
import { GestionRepresentantesComponent } from './gestion-representantes';

describe('Gestión de representantes', () => {
  it('edita varios códigos de gestor y permite quitar una asignación histórica', async () => {
    TestBed.configureTestingModule({
      imports: [GestionRepresentantesComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: PortalFeedbackService, useValue: { success: vi.fn() } }],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(GestionRepresentantesComponent);
    const el = fixture.nativeElement as HTMLElement;
    const url = `${environment.apiUrl}/Representantes/administracion`;
    const row = {
      representanteId: 2, nombre: 'Ana', correoCorporativo: 'ana@example.test', dni: '01234567',
      codigoTrabajador: null, activo: true, esAdmin: false, codigosGestor: ['000100'],
    };
    fixture.detectChanges();
    http.expectOne({ method: 'GET', url }).flush({ revision: 'r1', administradorId: 1, representantes: [row] });
    fixture.detectChanges();
    expect(el.querySelector('thead')?.textContent).toContain('Códigos de gestor');
    expect(el.querySelector('tbody .manager-code')?.textContent).toBe('000100');
    expect(el.querySelector('tbody app-portal-dropdown')).toBeNull();

    el.querySelector<HTMLButtonElement>('[aria-label="Editar a Ana"]')!.click();
    http.expectOne({ method: 'GET', url: `${environment.apiUrl}/Representantes/configuracion/gestores` }).flush([
      { codigo: '000102', nombre: 'Segundo gestor' }, { codigo: '000101', nombre: 'Primer gestor' },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const select = el.querySelector<HTMLElement>('.manager-field mat-select')!;
    expect(select.textContent).toContain('000100');
    select.click();
    fixture.detectChanges();
    const options = Array.from(document.querySelectorAll<HTMLElement>('.mat-mdc-select-panel mat-option'));
    for (const code of ['000100', '000101', '000102']) {
      options.find(option => option.textContent?.includes(code))!.click();
    }
    fixture.detectChanges();
    expect(select.querySelector('mat-select-trigger')?.textContent?.trim()).toBe('2 códigos seleccionados');
    expect(options.find(option => option.textContent?.includes('000101'))?.querySelector('.manager-name')?.textContent)
      .toBe('Primer gestor');
    const form = el.querySelector<HTMLFormElement>('#representante-form')!;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const save = http.expectOne({ method: 'POST', url: `${url}/2` });
    expect(save.request.body).toEqual(expect.objectContaining({ revision: 'r1', codigosGestor: ['000101', '000102'] }));
    save.flush({ revision: 'r2', administradorId: 1, representantes: [{ ...row, codigosGestor: ['000101', '000102'] }] });
    fixture.detectChanges();
    const dropdown = el.querySelector<HTMLButtonElement>('tbody app-portal-dropdown button')!;
    expect(dropdown.textContent?.trim()).toBe('2 códigos');
    expect(dropdown.getAttribute('aria-expanded')).toBe('false');
    dropdown.click();
    fixture.detectChanges();
    const panel = document.getElementById(dropdown.getAttribute('aria-controls') ?? '');
    expect(Array.from(panel?.querySelectorAll('li') ?? [], item => item.textContent?.trim())).toEqual(['000101', '000102']);
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    http.verify();
  });

  it('confirma el cambio de estado y permite reactivar con la revisión que devolvió la baja', () => {
    const feedback = { success: vi.fn() };
    TestBed.configureTestingModule({
      imports: [GestionRepresentantesComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: PortalFeedbackService, useValue: feedback }],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(GestionRepresentantesComponent);
    const el = fixture.nativeElement as HTMLElement;
    const url = `${environment.apiUrl}/Representantes/administracion`;
    const row = {
      representanteId: 2, nombre: 'Ana', correoCorporativo: 'ana@example.test', dni: '01234567',
      codigoTrabajador: null, activo: true, esAdmin: false,
    };
    const active = { revision: 'r1', administradorId: 1, representantes: [row] };
    fixture.detectChanges();
    http.expectOne({ method: 'GET', url }).flush(active);
    fixture.detectChanges();

    el.querySelector<HTMLButtonElement>('[aria-label="Dar de baja a Ana"]')!.click();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('app-portal-modal .danger')!.click();
    const baja = http.expectOne({ method: 'POST', url: `${url}/2/baja` });
    expect(baja.request.body).toEqual({ revision: 'r1' });
    baja.flush({ ...active, revision: 'r2', representantes: [{ ...row, activo: false }] });
    fixture.detectChanges();
    expect(el.querySelector('tbody .badge')?.textContent).toContain('Inactivo');

    el.querySelector<HTMLButtonElement>('[aria-label="Reactivar a Ana"]')!.click();
    fixture.detectChanges();
    expect(el.querySelector('[role="dialog"]')?.textContent).toContain('podrá volver a iniciar sesión');
    http.expectNone(`${url}/2/reactivar`);
    el.querySelector<HTMLButtonElement>('app-portal-modal .primary')!.click();
    const reactivation = http.expectOne({ method: 'POST', url: `${url}/2/reactivar` });
    expect(reactivation.request.body).toEqual({ revision: 'r2' });
    reactivation.flush({ ...active, revision: 'r3' });
    fixture.detectChanges();
    expect(el.querySelector('tbody .badge')?.textContent).toBe('Activo');
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    expect(feedback.success).toHaveBeenCalledWith('Representante reactivado.');
    http.verify();
  });
});
