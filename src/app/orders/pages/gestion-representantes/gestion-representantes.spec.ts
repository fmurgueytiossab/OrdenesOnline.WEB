import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { PortalFeedbackService } from '../../../shared/portal-feedback.service';
import { GestionRepresentantesComponent } from './gestion-representantes';

describe('Gestión de representantes', () => {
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
