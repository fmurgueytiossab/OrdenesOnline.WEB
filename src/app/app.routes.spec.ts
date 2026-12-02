import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { RepresentantesAdminComponent } from './orders/pages/representantes-admin/representantes-admin';
import { RepresentantesConfiguracionService } from './services/representantes-configuracion.service';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { routes } from './app.routes';
import { ChangePasswordComponent } from './ChangePassword/ChangePassword';
import { LoginComponent } from './login/login';
import { authInterceptor } from './Auth/auth.interceptor';

describe('Portal entry routes', () => {
  beforeEach(() => {
    localStorage.removeItem('token');
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(),
        {provide: MatSnackBar, useValue: {open: vi.fn()}},
      ],
    });
    TestBed.overrideComponent(LoginComponent, {set: {template: '', imports: []}});
  });
  for (const url of ['/Clientes', '/clientes', '/CLIENTES', '/cLiEnTeS', '/Clientes?source=direct', '/clientes?source=direct', '/Representantes']) {
    it('preserves the intended login portal for ' + url, async () => {
      const harness = await RouterTestingHarness.create();
      const login = await harness.navigateByUrl(url, LoginComponent);
      expect(TestBed.inject(Router).url).toBe(url);
      expect(login.portal).toBe(url === '/Representantes' ? 'representantes' : 'clientes');
    });
  }
  for (const url of ['/Clientes/ausencias', '/Clientes/ausencias/registro', '/Representantes/ausencias', '/Representantes/ausencias/registro', '/Clientes/grupos', '/Representantes/grupos', '/Clientes/reglas-responsables', '/Representantes/reglas-responsables', '/Clientes/gestion-representantes', '/Representantes/gestion-representantes']) {
    it('protects the absence modules from anonymous visits to ' + url, async () => {
      const harness = await RouterTestingHarness.create(); await harness.navigateByUrl(url, LoginComponent);
      expect(TestBed.inject(Router).url).toBe(url.startsWith('/Clientes') ? '/Clientes' : '/Representantes');
    });
  }
  it.each([
    ['/Clientes?source=direct', 401, '⚠️ Correo o contraseña inválidos'],
    ['/Representantes?source=direct', 401, '⚠️ Correo o contraseña inválidos'],
    ['/Clientes?source=direct', 400, '⚠️ Correo o contraseña inválidos'],
    ['/Clientes?source=direct', 503, '❌ Error al conectar con el servidor'],
  ] as const)('shows the login error for %s with status %d', async (url, status, message) => {
    const http = TestBed.inject(HttpTestingController);
    const snackBar = TestBed.inject(MatSnackBar);
    const harness = await RouterTestingHarness.create();
    const login = await harness.navigateByUrl(url, LoginComponent);
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl');
    localStorage.setItem('token', 'previous-token');
    vi.useFakeTimers();

    try {
      login.correo = 'representante@example.test';
      login.password = 'incorrecta';
      login.login();
      const request = http.expectOne(req => req.url.endsWith('/Representante/login'));
      expect(request.request.method).toBe('POST');
      expect(request.request.headers.has('Authorization')).toBe(false);
      request.flush(null, { status, statusText: 'Login rejected' });

      expect(snackBar.open).toHaveBeenCalledWith(message, '', expect.any(Object));
      expect(navigate).not.toHaveBeenCalled();
      expect(localStorage.getItem('token')).toBe('previous-token');
      vi.advanceTimersByTime(3000);
      expect(login.isBlocked).toBe(false);
      http.verify();
    } finally {
      localStorage.removeItem('token');
      vi.useRealTimers();
    }
  });

  it('opens the emailed recovery URL and submits the same token to the API', async () => {
    const token = 'local-recovery-token';
    const password = 'Example123!';
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();
    const screen = await harness.navigateByUrl('/change-password?token=' + token, ChangePasswordComponent);

    const validation = http.expectOne(request => request.url.endsWith('/Email/validate'));
    expect(validation.request.method).toBe('GET');
    expect(validation.request.params.get('token')).toBe(token);
    expect(harness.routeNativeElement?.querySelector('form')).toBeNull();
    validation.flush({ email: 'representante@example.test' });
    harness.detectChanges();

    expect(harness.routeNativeElement?.querySelector('form')).not.toBeNull();
    expect(harness.routeNativeElement?.textContent).toContain('representante@example.test');

    vi.useFakeTimers();
    try {
      screen.password = password;
      screen.confirmPassword = password;
      screen.cambiarPassword();

      const update = http.expectOne(request => request.url.endsWith('/Representante/update-password'));
      expect(update.request.method).toBe('POST');
      expect(update.request.body).toEqual({ token, password });
      update.flush({ isValid: true });
      expect(screen.cambioExitoso).toBe(true);
      http.verify();
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });

  it('keeps an anonymous client order visit in the client portal', async () => {
    const harness = await RouterTestingHarness.create();
    const login = await harness.navigateByUrl('/Clientes/ordenes', LoginComponent);
    expect(TestBed.inject(Router).url).toBe('/Clientes');
    expect(login.portal).toBe('clientes');
  });
  it('protects Mis clientes and exposes it only in the client portal', async () => {
    const representatives = routes.find(r => r.path === 'Representantes' && r.children);
    expect(representatives?.children?.some(r => r.path === 'mis-clientes')).toBe(false);
    const harness = await RouterTestingHarness.create();
    const login = await harness.navigateByUrl('/Clientes/mis-clientes', LoginComponent);
    expect(TestBed.inject(Router).url).toBe('/Clientes');
    expect(login.portal).toBe('clientes');
  });
  it('replaces both register pages with redirects to the absence summary', () => {
    const parents = routes.filter(r => r.children);
    for (const parent of parents) {
      const legacy = parent.children?.find(r => r.path === 'ausencias/registro');
      expect(legacy?.component).toBeUndefined(); expect(legacy?.redirectTo).toBe(`/${parent.path}/administracion?tab=ausencias`);
    }
  });

  for (const portal of ['Clientes', 'Representantes']) {
    it('opens the absence tab from the legacy register URL for an authenticated admin in ' + portal, async () => {
      const config = {revision: 'r1', usuarios: [], gestores: [], grupos: [], miembros: [], reglas: [], opciones: [], motivos: [], ausencias: [], perfiles: []};
      TestBed.overrideProvider(RepresentantesConfiguracionService, {useValue: {sesion: () => of({enabled: true, esAdmin: true}), configuracion: () => of(config), auditoria: () => of([])}});
      TestBed.overrideComponent(RepresentantesAdminComponent, {set: {template: '', imports: []}});
      localStorage.setItem('token', 'demo.' + btoa(JSON.stringify({exp: 4102444800})) + '.demo');
      const harness = await RouterTestingHarness.create(); await harness.navigateByUrl(`/${portal}/ausencias/registro`);
      expect(TestBed.inject(Router).url).toBe(`/${portal}/administracion?tab=ausencias`);
      // The routed summary receives the redirected query parameter.
      const route = TestBed.inject(Router).routerState.snapshot.root.firstChild?.firstChild;
      expect(route?.queryParamMap.get('tab')).toBe('ausencias');
      localStorage.removeItem('token');
    });
  }

});
