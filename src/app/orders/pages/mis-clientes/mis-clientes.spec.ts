import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatSelectHarness } from '@angular/material/select/testing';
import { environment } from '../../../../environments/environment';
import { ContactoCliente, PaginaMisClientes } from '../../../services/mis-clientes.service';
import { PortalFeedbackService } from '../../../shared/portal-feedback.service';
import { MisClientesComponent } from './mis-clientes';

const url = `${environment.apiUrl}/Cliente/mis-clientes`;
const individual: ContactoCliente = {
  cosabcli: '000001', nombres: 'Ana', apellidoPaterno: 'García', apellidoMaterno: 'Ruiz', esMancomunado: false,
  descripcion: 'Texto registrado', correos: ['ana@example.test', 'copia@example.test'], celular: '987654321',
  paisCelular: null, numeroNacional: '987654321', puedeEditar: true, revision: 'r1',
};
const conjunta: ContactoCliente = {
  ...individual, cosabcli: '000002', esMancomunado: true, descripcion: 'Cuenta familiar', puedeEditar: false,
};

describe('Mis clientes', () => {
  function setup() {
    const feedback = { success: vi.fn() };
    TestBed.configureTestingModule({
      imports: [MisClientesComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: PortalFeedbackService, useValue: feedback }],
    });
    const fixture = TestBed.createComponent(MisClientesComponent);
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    return { fixture, http, element, feedback };
  }

  it('consulta páginas del servidor y muestra el nombre de la cuenta mancomunada', () => {
    const { fixture, http, element } = setup();
    const first: PaginaMisClientes = { pagina: 1, tamanoPagina: 5, total: 7, clientes: [individual, conjunta] };
    http.expectOne((r) => r.url === url && r.params.get('page') === '1' && r.params.get('pageSize') === '5').flush(first);
    fixture.detectChanges();
    const rows = element.querySelectorAll('tbody tr');
    expect(rows[0].textContent).toContain('García');
    expect(rows[0].textContent).toContain('Ruiz');
    expect(rows[1].textContent).toContain('Cuenta familiar');
    expect(rows[1].textContent).toContain('Solo consulta');
    expect(rows[1].querySelector('td:last-child button')).toBeNull();

    element.querySelector<HTMLButtonElement>('app-portal-table nav button:last-child')!.click();
    http.expectOne((r) => r.url === url && r.params.get('page') === '2').flush({
      ...first, pagina: 2, clientes: [{ ...conjunta, descripcion: 'Otra cuenta en página 2' }],
    });
    fixture.detectChanges();
    expect(element.querySelector('tbody')?.textContent).toContain('Otra cuenta en página 2');
    http.verify();
  });

  it('busca al escribir, vuelve a la primera página y descarta la consulta anterior', async () => {
    const { fixture, http, element } = setup();
    const inicial: PaginaMisClientes = { pagina: 1, tamanoPagina: 5, total: 7, clientes: [individual] };
    http.expectOne(r => r.url === url && r.params.get('q') === '').flush(inicial);
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('app-portal-table nav button:last-child')!.click();
    http.expectOne(r => r.url === url && r.params.get('page') === '2').flush({ ...inicial, pagina: 2 });
    await fixture.whenStable();
    fixture.detectChanges();

    const input = element.querySelector<HTMLInputElement>('input[name="busqueda"]')!;
    const escribir = (texto: string) => {
      input.value = texto;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    vi.useFakeTimers();
    try {
      escribir('Fer');
      vi.advanceTimersByTime(150);
      escribir('Fernando');
      fixture.detectChanges();
      expect(element.querySelector<HTMLButtonElement>('app-portal-table nav button:last-child')!.disabled).toBe(true);
      vi.advanceTimersByTime(299);
      http.expectNone(r => r.url === url);
      vi.advanceTimersByTime(1);
      const anterior = http.expectOne(r => r.url === url && r.params.get('q') === 'Fernando' && r.params.get('page') === '1');

      escribir(' Fernando ');
      expect(anterior.cancelled).toBe(false);
      escribir('Sonia');
      expect(anterior.cancelled).toBe(true);
      vi.advanceTimersByTime(300);
      http.expectOne(r => r.url === url && r.params.get('q') === 'Sonia' && r.params.get('page') === '1')
        .flush({ ...inicial, total: 1, clientes: [{ ...individual, nombres: 'Sonia' }] });
      fixture.detectChanges();
      expect(element.querySelector('tbody')?.textContent).toContain('Sonia');

      escribir('');
      vi.advanceTimersByTime(300);
      http.expectOne(r => r.url === url && r.params.get('q') === '' && r.params.get('page') === '1').flush(inicial);
      fixture.detectChanges();
      expect(element.querySelector('tbody')?.textContent).toContain('Ana');
      http.verify();
    } finally {
      vi.useRealTimers();
      fixture.destroy();
    }
  });

  it('muestra el correo único y el estado vacío directamente y distingue celulares sugeridos', async () => {
    const { fixture, http, element } = setup();
    const soloUno = { ...individual, correos: [individual.correos[0]], celular: '51198765432',
      celularSugerido: '+51998765432', numeroNacional: '998765432', paisCelular: 'PE', celularHistorico: true };
    const sinCorreo = { ...conjunta, correos: [], celular: '', puedeEditar: true };
    http.expectOne((r) => r.url === url).flush({ pagina: 1, tamanoPagina: 5, total: 2, clientes: [soloUno, sinCorreo] });
    fixture.detectChanges();
    const rows = element.querySelectorAll('tbody tr');
    expect(rows[0].querySelector('.correos')?.textContent?.trim()).toBe('ana@example.test');
    expect(rows[1].querySelector('.correos')?.textContent?.trim()).toBe('No registrado');
    expect(element.querySelector('app-portal-dropdown')).toBeNull();
    expect(rows[0].querySelector('.celular > span')?.textContent).toBe('+51 998 765 432');
    expect(rows[0].querySelector('.celular-pendiente')?.textContent).toBe('Por confirmar');
    expect(rows[1].querySelector('.celular')?.textContent?.trim()).toBe('No registrado');

    rows[0].querySelector<HTMLButtonElement>('td:last-child button')!.click();
    http.expectOne(`${url}/paises-telefono`).flush([{ pais: 'PE', prefijo: '+51' }]);
    fixture.detectChanges();
    expect(element.querySelector('.alternar-correos')).toBeNull();
    expect(element.querySelectorAll('#contacto-correos input[type="email"]')).toHaveLength(1);
    element.querySelector<HTMLButtonElement>('.editor-correos-cabecera .agregar-correo')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(element.querySelector('.alternar-correos')?.getAttribute('aria-expanded')).toBe('true');
    const inputs = element.querySelectorAll('#contacto-correos input[type="email"]');
    expect(inputs).toHaveLength(2);
    expect(document.activeElement).toBe(inputs[1]);
    expect(element.querySelector('.portal-modal-actions .normalizar')).toBeNull();
    element.querySelector<HTMLButtonElement>('.portal-modal-cancel')!.click();
    fixture.detectChanges();
    rows[1].querySelector<HTMLButtonElement>('td:last-child button')!.click();
    fixture.detectChanges();
    expect(element.querySelector('#contacto-correos .dato-ausente')?.textContent).toBe('No registrado');
    element.querySelector<HTMLButtonElement>('.editor-correos-cabecera .agregar-correo')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const first = element.querySelector('#contacto-correos input[type="email"]');
    expect(first).not.toBeNull();
    expect(document.activeElement).toBe(first);
    http.verify();
  });

  it('muestra los correos en una lista de solo lectura y permite editarlos desde el contacto', async () => {
    const { fixture, http, element } = setup();
    http.expectOne((r) => r.url === url).flush({ pagina: 1, tamanoPagina: 5, total: 1, clientes: [individual] });
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('app-portal-dropdown button')!.click();
    fixture.detectChanges();
    const panel = document.querySelector('.portal-dropdown-panel')!;
    expect([...panel.querySelectorAll('li')].map(li => li.textContent)).toEqual(individual.correos);
    expect(panel.querySelector('ul')?.classList.contains('portal-dropdown-list')).toBe(true);
    expect(panel.querySelector('button')).toBeNull();
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('tbody td:last-child button')!.click();
    http.expectOne(`${url}/paises-telefono`).flush([]);
    fixture.detectChanges();
    const alternar = element.querySelector<HTMLButtonElement>('.alternar-correos')!;
    const lista = element.querySelector<HTMLElement>('#contacto-correos')!;
    expect(alternar.getAttribute('aria-expanded')).toBe('false');
    expect(lista.hidden).toBe(true);
    element.querySelector<HTMLButtonElement>('.editor-correos-cabecera .agregar-correo')!.click();
    fixture.detectChanges();
    expect(lista.hidden).toBe(false);

    const editor = fixture.componentInstance.editor()!;
    expect(lista.querySelectorAll('input[type="email"]')).toHaveLength(3);
    editor.correos.at(2).setValue('texto incorrecto');
    alternar.click();
    fixture.detectChanges();
    expect(lista.hidden).toBe(true);
    element.querySelector('app-portal-modal form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(lista.hidden).toBe(false);
    http.expectNone({ method: 'POST', url: `${url}/000001/contacto` });
    editor.correos.at(0).setValue('editado@example.test');
    editor.correos.at(2).setValue('nuevo@example.test');
    await fixture.whenStable();
    fixture.detectChanges();
    const guardar = element.querySelector<HTMLButtonElement>('.portal-modal-confirm')!;
    expect(guardar.form?.id).toBe('contacto-form');
    guardar.click();
    const request = http.expectOne({ method: 'POST', url: `${url}/000001/contacto` });
    const correos = ['editado@example.test', 'copia@example.test', 'nuevo@example.test'];
    expect(request.request.body).toEqual({ revision: 'r1', correos });
    request.flush({ ...individual, correos });
    http.verify();
  });

  it('precarga el país y el número histórico y solo guarda la sugerencia tras confirmarla', async () => {
    const { fixture, http, element } = setup();
    const historico = { ...individual, celular: '51198765432', paisCelular: 'PE', numeroNacional: '998765432',
      celularSugerido: '+51998765432', celularHistorico: true };
    http.expectOne((r) => r.url === url).flush({ pagina: 1, tamanoPagina: 5, total: 1, clientes: [historico] });
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('tbody td:last-child button')!.click();
    http.expectOne(`${url}/paises-telefono`).flush([{ pais: 'PE', prefijo: '+51' }]);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector<HTMLInputElement>('input[name="numero"]')?.value).toBe('998765432');
    expect(element.querySelector('mat-select[name="pais"]')?.textContent).toContain('Perú (+51)');
    expect(element.querySelector('.normalizar')?.textContent).toContain('51198765432');
    const form = element.querySelector('app-portal-modal form')!;
    form.dispatchEvent(new Event('submit'));
    http.expectNone({ method: 'POST', url: `${url}/000001/contacto` });
    element.querySelector<HTMLButtonElement>('.normalizar button')!.click();
    form.dispatchEvent(new Event('submit'));
    const request = http.expectOne({ method: 'POST', url: `${url}/000001/contacto` });
    expect(request.request.body).toEqual({ revision: 'r1', celular: { pais: 'PE', numero: '998765432' } });
    request.flush({ ...historico, celular: '+51998765432', celularHistorico: false });
    http.verify();
  });

  it.each([2, 3])('edita el celular por nombre en una cuenta con %i firmantes', async (cantidad) => {
    const { fixture, http, element } = setup();
    const firmantes = [
      { item: 1, tipoApo: '01', nombreCompleto: 'Ana García Ruiz', celular: '+51987654321', paisCelular: 'PE', numeroNacional: '987654321' },
      { item: 2, tipoApo: '01', nombreCompleto: 'Luis Vega Soto', celular: '', paisCelular: null, numeroNacional: '' },
      { item: 2, tipoApo: '02', nombreCompleto: 'Eva Salas Díaz', celular: '', paisCelular: null, numeroNacional: '' },
    ].slice(0, cantidad);
    const cliente = { ...conjunta, puedeEditar: true, firmantes };
    http.expectOne((r) => r.url === url).flush({ pagina: 1, tamanoPagina: 5, total: 1, clientes: [cliente] });
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('tbody td:last-child button')!.click();
    http.expectOne(url + '/paises-telefono').flush([{ pais: 'PE', prefijo: '+51' }]);
    fixture.detectChanges();
    await fixture.whenStable();

    const campos = [...element.querySelectorAll('.firmantes fieldset')];
    expect(campos.map((campo) => campo.querySelector('legend')?.textContent?.trim())).toEqual(firmantes.map((f) => f.nombreCompleto));
    expect(element.querySelector<HTMLDetailsElement>('details.celular-principal')?.open).toBe(false);
    expect(campos[0].querySelector<HTMLInputElement>('input[type="tel"]')?.value).toBe('987654321');

    const loader = TestbedHarnessEnvironment.loader(fixture);
    const indice = cantidad - 1;
    const pais = await loader.getHarness(MatSelectHarness.with({ selector: '[name="pais-firmante-' + indice + '"]' }));
    await pais.clickOptions({ text: 'Perú (+51)' });
    const input = campos[indice].querySelector<HTMLInputElement>('input[type="tel"]')!;
    input.value = '987654325';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.portal-modal-confirm')!.click();

    const request = http.expectOne({ method: 'POST', url: url + '/000002/contacto' });
    const { item, tipoApo } = firmantes[indice];
    expect(request.request.body).toEqual({
      revision: 'r1', celularesFirmantes: [{ item, tipoApo, celular: { pais: 'PE', numero: '987654325' } }],
    });
    request.flush({ ...cliente, revision: 'r2' });
    http.verify();
  });

  it('actualiza solo el celular seleccionado y utiliza la respuesta del servidor', async () => {
    const { fixture, http, element, feedback } = setup();
    http.expectOne((r) => r.url === url).flush({ pagina: 1, tamanoPagina: 5, total: 1, clientes: [individual] });
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('tbody td:last-child button')!.click();
    http.expectOne(`${url}/paises-telefono`).flush([{ pais: 'PE', prefijo: '+51' }, { pais: 'PL', prefijo: '+48' }]);
    fixture.detectChanges();
    await fixture.whenStable();

    const edit = fixture.componentInstance.editor()!;
    expect(edit.correos.getRawValue()).toEqual(individual.correos);
    edit.pais = 'PE';
    fixture.detectChanges();
    element.querySelector('app-portal-modal form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne({ method: 'POST', url: `${url}/000001/contacto` });
    expect(request.request.body).toEqual({ revision: 'r1', celular: { pais: 'PE', numero: '987654321' } });
    request.flush({ ...individual, paisCelular: 'PE', celular: '+51987654321', revision: 'r2' });
    fixture.detectChanges();
    expect(element.querySelector('tbody')?.textContent).toContain('+51 987 654 321');
    expect(element.querySelector('[role="dialog"]')).toBeNull();
    expect(feedback.success).toHaveBeenCalledWith('Datos de contacto actualizados.');
    http.verify();
  });
});
