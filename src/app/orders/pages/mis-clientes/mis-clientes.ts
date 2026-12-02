import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormArray, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Component, DestroyRef, ElementRef, Injector, OnInit, afterNextRender, inject, signal, viewChildren } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Subject, catchError, finalize, of, switchMap, timer } from 'rxjs';
import {
  CambioCelular, CambiosContacto, CelularContacto, ContactoCliente, FirmanteContacto, MisClientesService,
  PaginaMisClientes, PaisTelefono,
} from '../../../services/mis-clientes.service';
import { PortalDropdownComponent } from '../../../shared/portal-dropdown';
import { PortalFeedbackService } from '../../../shared/portal-feedback.service';
import { PortalModalComponent } from '../../../shared/portal-modal';
import { PortalTableComponent, TablePagination } from '../../../shared/portal-table';
import { REPRESENTANTES_UI } from '../../../shared/representantes-ui';

interface EditorCelular {
  original: CelularContacto;
  pais: string | null;
  numero: string;
  aplicarFormato: boolean;
}

interface EditorFirmante extends EditorCelular {
  firmante: FirmanteContacto;
}

interface EditorContacto extends EditorCelular {
  cliente: ContactoCliente;
  correos: FormArray<FormControl<string>>;
  abrirCorreos: boolean;
  firmantes: EditorFirmante[];
}

@Component({
  selector: 'app-mis-clientes',
  imports: [...REPRESENTANTES_UI, NgTemplateOutlet, ReactiveFormsModule, PortalDropdownComponent, PortalModalComponent, PortalTableComponent],
  templateUrl: './mis-clientes.html',
  styleUrl: './mis-clientes.css',
})
export class MisClientesComponent implements OnInit {
  private readonly api = inject(MisClientesService);
  private readonly feedback = inject(PortalFeedbackService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly correoInputs = viewChildren<ElementRef<HTMLInputElement>>('correoInput');
  private readonly solicitudes = new Subject<'buscar' | 'cargar'>();
  private filtroAplicado = '';

  readonly paginacion = new TablePagination();
  readonly resultado = signal<PaginaMisClientes>({ pagina: 1, tamanoPagina: 5, total: 0, clientes: [] });
  readonly cargando = signal(false);
  readonly error = signal('');
  readonly editor = signal<EditorContacto | null>(null);
  readonly guardando = signal(false);
  readonly errorEditor = signal('');
  readonly paises = signal<(PaisTelefono & { nombre: string })[]>([]);
  readonly cargandoPaises = signal(false);
  readonly errorPaises = signal(false);
  busqueda = '';

  ngOnInit() {
    this.solicitudes.pipe(
      switchMap((origen) => {
        this.cargando.set(true);
        this.error.set('');
        const inicio = origen === 'buscar' ? timer(300) : of(0);
        return inicio.pipe(
          switchMap(() => this.api.listar(this.paginacion.page, this.paginacion.size, this.filtroAplicado)),
          catchError((err: HttpErrorResponse) => {
            this.error.set(this.mensaje(err, 'No se pudo cargar la cartera.'));
            return EMPTY;
          }),
          finalize(() => this.cargando.set(false)),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((pagina) => {
      this.paginacion.page = pagina.pagina;
      this.resultado.set(pagina);
    });
    this.cargar();
  }

  cargar() {
    this.solicitudes.next('cargar');
  }

  buscar(busqueda: string) {
    this.busqueda = busqueda;
    const filtro = busqueda.trim();
    if (filtro === this.filtroAplicado) return;

    this.filtroAplicado = filtro;
    this.paginacion.reset();
    this.solicitudes.next('buscar');
  }

  editar(cliente: ContactoCliente) {
    if (!cliente.puedeEditar) return;
    this.errorEditor.set('');
    this.editor.set({
      ...this.editorCelular(cliente), cliente,
      correos: new FormArray(cliente.correos.map((correo) => this.controlCorreo(correo))),
      abrirCorreos: false,
      firmantes: (cliente.firmantes ?? []).map((firmante) => ({ ...this.editorCelular(firmante), firmante })),
    });
    this.cargarPaises();
  }

  private editorCelular(original: CelularContacto): EditorCelular {
    return { original, pais: original.paisCelular, numero: original.numeroNacional, aplicarFormato: false };
  }

  agregarCorreo(edit: EditorContacto) {
    edit.correos.push(this.controlCorreo(''));
    edit.abrirCorreos = true;
    afterNextRender({ write: () => this.correoInputs().at(-1)?.nativeElement.focus() }, { injector: this.injector });
  }

  private controlCorreo(existente: string) {
    const formato = Validators.compose([Validators.required, Validators.email, Validators.pattern(/^[^@\s]+@[^@\s]+\.[^@\s.]+$/)]);
    return new FormControl(existente, { nonNullable: true, validators: (control) =>
      existente && control.value.trim() === existente ? null : formato!(control) });
  }

  nombreCliente(cliente: ContactoCliente) {
    return cliente.esMancomunado ? cliente.descripcion :
      [cliente.nombres, cliente.apellidoPaterno, cliente.apellidoMaterno].filter(Boolean).join(' ');
  }

  celularVisible(cliente: CelularContacto): string {
    const internacional = cliente.celularSugerido ?? cliente.celular;
    const nacional = cliente.numeroNacional;
    if (!internacional.startsWith('+') || !nacional || !internacional.endsWith(nacional)) return cliente.celular;

    const prefijo = internacional.slice(0, -nacional.length);
    const numero = cliente.paisCelular === 'PE' && /^[0-9]{9}$/.test(nacional)
      ? `${nacional.slice(0, 3)} ${nacional.slice(3, 6)} ${nacional.slice(6)}` : nacional;
    return `${prefijo} ${numero}`;
  }

  cargarPaises() {
    if (this.paises().length || this.cargandoPaises()) return;
    this.cargandoPaises.set(true);
    this.errorPaises.set(false);
    this.api.paisesTelefono().pipe(takeUntilDestroyed(this.destroyRef),
      finalize(() => this.cargandoPaises.set(false))).subscribe({
      next: (paises) => {
        const nombres = new Intl.DisplayNames('es', { type: 'region' });
        this.paises.set(paises.map((p) => ({ ...p, nombre: nombres.of(p.pais) ?? p.pais }))
          .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')));
      },
      error: () => this.errorPaises.set(true),
    });
  }

  ofreceNormalizar(edit: EditorCelular) {
    return !!edit.original.celularSugerido && edit.original.celularSugerido !== edit.original.celular;
  }

  aplicarFormatoSugerido(edit: EditorCelular) {
    edit.pais = edit.original.paisCelular;
    edit.numero = edit.original.numeroNacional;
    edit.aplicarFormato = true;
  }

  cerrar() {
    if (this.guardando()) return;
    this.editor.set(null);
    this.errorEditor.set('');
  }

  hayCambios(edit: EditorContacto) {
    const cambios = this.cambios(edit);
    return cambios.correos !== undefined || cambios.celular !== undefined || cambios.celularesFirmantes !== undefined;
  }

  guardar(edit: EditorContacto) {
    if (this.guardando() || !this.hayCambios(edit)) return;
    this.errorEditor.set('');
    const cambios = this.cambios(edit);
    if (cambios.correos !== undefined && edit.correos.invalid) {
      edit.abrirCorreos = true;
      edit.correos.markAllAsTouched();
      this.errorEditor.set('Revise los correos electrónicos antes de guardar.');
      return;
    }
    const celulares = [cambios.celular, ...(cambios.celularesFirmantes ?? []).map((cambio) => cambio.celular)];
    if (celulares.some((celular) => celular?.numero && !celular.pais)) {
      this.errorEditor.set('Seleccione el país o territorio del celular.');
      return;
    }

    this.guardando.set(true);
    this.api.actualizar(edit.cliente.cosabcli, cambios).pipe(takeUntilDestroyed(this.destroyRef),
      finalize(() => this.guardando.set(false))).subscribe({
      next: (actualizado) => {
        this.resultado.update((pagina) => ({ ...pagina,
          clientes: pagina.clientes.map((cliente) => cliente.cosabcli === actualizado.cosabcli ? actualizado : cliente) }));
        this.editor.set(null);
        this.feedback.success('Datos de contacto actualizados.');
      },
      error: (err: HttpErrorResponse) => this.errorEditor.set(this.mensaje(err, 'No se pudieron guardar los datos de contacto.')),
    });
  }

  private cambios(edit: EditorContacto): CambiosContacto {
    const cambios: CambiosContacto = { revision: edit.cliente.revision };
    const correos = edit.correos.getRawValue().map((correo) => correo.trim());
    if (correos.length !== edit.cliente.correos.length || correos.some((correo, index) => correo !== edit.cliente.correos[index])) {
      cambios.correos = correos;
    }
    const celular = this.cambioCelular(edit);
    if (celular) cambios.celular = celular;
    const celularesFirmantes = edit.firmantes.flatMap((editor) => {
      const celularFirmante = this.cambioCelular(editor);
      const { item, tipoApo } = editor.firmante;
      return celularFirmante ? [{ item, tipoApo, celular: celularFirmante }] : [];
    });
    if (celularesFirmantes.length) cambios.celularesFirmantes = celularesFirmantes;
    return cambios;
  }

  private cambioCelular(edit: EditorCelular): CambioCelular | undefined {
    const numero = edit.numero.trim();
    const { original } = edit;
    const cambio = !numero ? !!original.celular :
      edit.aplicarFormato || numero !== original.numeroNacional || edit.pais !== original.paisCelular;
    return cambio ? { pais: edit.pais, numero } : undefined;
  }

  private mensaje(err: HttpErrorResponse, fallback: string) {
    const validacion = err.error?.errors as Record<string, string[]> | undefined;
    return (validacion && Object.values(validacion).flat()[0]) || err.error?.title || fallback;
  }
}
