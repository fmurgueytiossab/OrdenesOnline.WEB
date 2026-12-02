import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component } from '@angular/core';
import { RepresentanteService } from '../services/RepresentanteService';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { CommonModule } from '@angular/common';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { normalizePortal, PORTAL_ROUTES, PortalType } from '../shared/portal-routes';

const invalidCredentialsMessage = '⚠️ Correo o contraseña inválidos';

@Component({
  selector: 'app-login',
  standalone: true,
  templateUrl: './login.html',
  styleUrls: ['./login.css'],
  imports: [
    FormsModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    CommonModule,
     MatSnackBarModule,
  ]
})
export class LoginComponent {

  correo = '';
  password = '';
  error = '';
  isBlocked = false;
  portal: PortalType = 'representantes';
  pageTitle = 'Órdenes de representantes';

  constructor(
    private representanteService: RepresentanteService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef,
    private snackBar: MatSnackBar
  ) {}

  ngOnInit() {
  this.portal = normalizePortal(this.route.snapshot.data['portal']);
  this.pageTitle = this.portal === 'clientes' ? 'Órdenes de clientes' : 'Órdenes de representantes';
    
  const correoGuardado = localStorage.getItem('correo');
  if (correoGuardado) {
    this.correo = correoGuardado;
  }
}

login() {

  if (this.isBlocked) {
    return;
  }

  this.isBlocked = true;

  this.representanteService
    .login(this.correo, this.password)
    .subscribe({
      next: (response) => {
        if (response.isValid) {
          localStorage.setItem('token', response.token);
          localStorage.setItem('correo', this.correo);
          this.router.navigateByUrl(PORTAL_ROUTES[this.portal].orders);
        } else {
          this.showError(invalidCredentialsMessage);
        }
        this.unblockAfterDelay();
      },
      error: (response: HttpErrorResponse) => {
        const invalidCredentials = response.status === 400 || response.status === 401;
        this.showError(invalidCredentials
          ? invalidCredentialsMessage
          : '❌ Error al conectar con el servidor');
        this.unblockAfterDelay();
      }
    });
}

private unblockAfterDelay() {
  setTimeout(() => {
    this.isBlocked = false;
    this.cdr.detectChanges(); // ← aquí
  }, 3000);
}

private showError(message: string) {
  this.snackBar.open(message, '', {
    duration: 3000,
    horizontalPosition: 'center',
    verticalPosition: 'top',
    panelClass: ['snack-error']
  });
}

goToForgotPassword() {
  this.router.navigateByUrl(PORTAL_ROUTES[this.portal].forgotPassword);
}

}
