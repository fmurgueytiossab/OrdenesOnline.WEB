import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';
import { ChangePasswordComponent } from './ChangePassword';

describe('ChangePasswordComponent validation', () => {
  const createComponent = (token: string | null = null) => {
    const service = { updatePassword: vi.fn() };
    const snackBar = { open: vi.fn() };
    const emailService = { validatePasswordToken: vi.fn() };
    const route = { snapshot: { data: {}, queryParamMap: { get: () => token } } };
    const component = new ChangePasswordComponent(
      service as never,
      route as never,
      {} as never,
      { detectChanges: vi.fn(), markForCheck: vi.fn() } as never,
      snackBar as never,
      emailService as never,
    );

    component.token = 'token';
    return { component, service, snackBar, emailService };
  };

  it('verifies an opaque email token with the API before revealing the form', () => {
    const token = 'local-recovery-token';
    const verification = new Subject<{ email: string }>();
    const { component, emailService } = createComponent(token);
    emailService.validatePasswordToken.mockReturnValue(verification);

    component.ngOnInit();

    expect(component.loading).toBe(true);
    expect(component.correo).toBe('');
    expect(emailService.validatePasswordToken).toHaveBeenCalledExactlyOnceWith(token);

    verification.next({ email: 'representante@example.test' });
    verification.complete();

    expect(component.loading).toBe(false);
    expect(component.tokenInvalido).toBe(false);
    expect(component.fromEmail).toBe(true);
    expect(component.correo).toBe('representante@example.test');
  });

  it('shows an invalid link when the validation endpoint rejects the token', () => {
    const { component, emailService } = createComponent('rejected-token');
    emailService.validatePasswordToken.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 400 })),
    );

    component.ngOnInit();

    expect(component.loading).toBe(false);
    expect(component.tokenInvalido).toBe(true);
    expect(component.errorValidacion).toBe('');
  });

  it('allows retrying a temporary failure with the same recovery token', () => {
    const token = 'retryable-token';
    const { component, emailService } = createComponent(token);
    emailService.validatePasswordToken
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 503 })))
      .mockReturnValueOnce(of({ email: 'representante@example.test' }));

    component.ngOnInit();

    expect(component.loading).toBe(false);
    expect(component.tokenInvalido).toBe(false);
    expect(component.errorValidacion).toBeTruthy();

    component.validarEnlace();

    expect(emailService.validatePasswordToken.mock.calls).toEqual([[token], [token]]);
    expect(component.errorValidacion).toBe('');
    expect(component.correo).toBe('representante@example.test');
  });

  it('rejects passwords shorter than eight characters', () => {
    const { component, service, snackBar } = createComponent();
    component.password = 'abc123';
    component.confirmPassword = 'abc123';

    component.cambiarPassword();

    expect(service.updatePassword).not.toHaveBeenCalled();
    expect(snackBar.open).toHaveBeenCalledWith(
      'La contraseña debe tener al menos 8 caracteres',
      'Cerrar',
      expect.objectContaining({ panelClass: ['snack-error'] }),
    );
  });

  it('requires a combination of letters and numbers', () => {
    const { component, service, snackBar } = createComponent();
    component.password = 'sololetras';
    component.confirmPassword = 'sololetras';

    component.cambiarPassword();

    expect(service.updatePassword).not.toHaveBeenCalled();
    expect(snackBar.open).toHaveBeenCalledWith(
      'La contraseña debe combinar letras y números',
      'Cerrar',
      expect.objectContaining({ panelClass: ['snack-error'] }),
    );
  });

  it('requires at least one special character', () => {
    const { component, service, snackBar } = createComponent();
    component.password = 'clave1234';
    component.confirmPassword = 'clave1234';

    component.cambiarPassword();

    expect(service.updatePassword).not.toHaveBeenCalled();
    expect(snackBar.open).toHaveBeenCalledWith(
      'La contraseña debe incluir al menos un carácter especial',
      'Cerrar',
      expect.objectContaining({ panelClass: ['snack-error'] }),
    );
  });
});
