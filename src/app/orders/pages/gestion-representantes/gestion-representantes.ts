import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, finalize } from 'rxjs';
import {
  AdministracionRepresentantes,
  AdministracionRepresentantesService,
  DatosRepresentante,
  RepresentanteAdministrado,
} from '../../../services/administracion-representantes.service';
import { RepresentantesConfiguracionService } from '../../../services/representantes-configuracion.service';
import { PortalDropdownComponent } from '../../../shared/portal-dropdown';
import { PortalFeedbackService } from '../../../shared/portal-feedback.service';
import { PortalModalComponent } from '../../../shared/portal-modal';
import { PortalTableComponent, TablePagination } from '../../../shared/portal-table';
import { REPRESENTANTES_UI } from '../../../shared/representantes-ui';

@Component({
  selector: 'app-gestion-representantes',
  imports: [...REPRESENTANTES_UI, PortalDropdownComponent, PortalModalComponent, PortalTableComponent],
  templateUrl: './gestion-representantes.html',
  styleUrl: './gestion-representantes.css',
})
export class GestionRepresentantesComponent implements OnInit {
  private readonly service = inject(AdministracionRepresentantesService);
  private readonly configuracion = inject(RepresentantesConfiguracionService);
  private readonly feedback = inject(PortalFeedbackService);
  private readonly destroyRef = inject(DestroyRef);

  readonly data = signal<AdministracionRepresentantes | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly search = signal('');
  readonly status = signal<'todos' | 'activos' | 'inactivos'>('todos');
  readonly pagination = new TablePagination();
  readonly editor = signal<{ id: number | null; datos: DatosRepresentante & { codigosGestor: string[] } } | null>(null);
  readonly catalogoGestores = signal<{ codigo: string; nombre: string }[] | null>(null);
  readonly cargandoGestores = signal(false);
  readonly errorGestores = signal(false);

  readonly opcionesGestor = computed(() => {
    const opciones = new Map((this.catalogoGestores() ?? []).map(g => [g.codigo.toUpperCase(), g]));
    const asignados = this.data()?.representantes.find(row => row.representanteId === this.editor()?.id)?.codigosGestor ?? [];
    for (const codigo of asignados) {
      const key = codigo.toUpperCase();
      opciones.set(key, { codigo, nombre: opciones.get(key)?.nombre ?? '' });
    }
    return [...opciones.values()].sort((a, b) => a.codigo.localeCompare(b.codigo));
  });
  readonly cambioEstado = signal<RepresentanteAdministrado | null>(null);

  readonly filtered = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    const status = this.status();
    return (this.data()?.representantes ?? []).filter((row) =>
      (status === 'todos' || row.activo === (status === 'activos')) &&
      [row.nombre, row.correoCorporativo, row.dni, row.codigoTrabajador, ...(row.codigosGestor ?? [])].some(
        (value) => value?.toLocaleLowerCase().includes(query),
      ),
    );
  });

  ngOnInit() {
    this.cargar();
  }

  cargar() {
    this.catalogoGestores.set(null);
    this.run(this.service.listar(), 'No se pudo cargar la lista de representantes.');
  }

  editar(row?: RepresentanteAdministrado) {
    this.error.set('');
    this.editor.set({
      id: row?.representanteId ?? null,
      datos: {
        nombre: row?.nombre ?? '',
        correoCorporativo: row?.correoCorporativo ?? '',
        dni: row?.dni ?? '',
        codigoTrabajador: row?.codigoTrabajador ?? '',
        codigosGestor: [...(row?.codigosGestor ?? [])],
      },
    });
    this.cargarGestores();
  }

  cargarGestores() {
    if (this.catalogoGestores() || this.cargandoGestores()) return;
    this.cargandoGestores.set(true);
    this.errorGestores.set(false);
    this.configuracion.catalogo().pipe(takeUntilDestroyed(this.destroyRef),
      finalize(() => this.cargandoGestores.set(false))).subscribe({
      next: catalogo => this.catalogoGestores.set(catalogo),
      error: () => this.errorGestores.set(true),
    });
  }

  confirmarCambioEstado(row: RepresentanteAdministrado) {
    this.error.set('');
    this.cambioEstado.set(row);
  }

  cerrar() {
    this.editor.set(null);
    this.cambioEstado.set(null);
    this.error.set('');
  }

  guardar() {
    const editor = this.editor();
    const data = this.data();
    if (!editor || !data) return;

    const datos = {
      nombre: editor.datos.nombre.trim(),
      correoCorporativo: editor.datos.correoCorporativo.trim(),
      dni: editor.datos.dni.trim(),
      codigoTrabajador: editor.datos.codigoTrabajador?.trim() || null,
      ...(this.catalogoGestores() ? { codigosGestor: editor.datos.codigosGestor } : {}),
    };
    const message = editor.id === null
      ? 'Representante creado. Puede configurar su contraseña desde «¿Olvidó su contraseña?».'
      : 'Datos del representante actualizados.';
    this.run(this.service.guardar(editor.id, data.revision, datos), 'No se pudo guardar el representante.', message);
  }

  guardarEstado() {
    const row = this.cambioEstado();
    const data = this.data();
    if (!row || !data) return;

    this.run(
      this.service.cambiarEstado(row.representanteId, data.revision, !row.activo),
      row.activo ? 'No se pudo dar de baja al representante.' : 'No se pudo reactivar al representante.',
      row.activo ? 'Representante dado de baja.' : 'Representante reactivado.',
    );
  }

  private run(request: Observable<AdministracionRepresentantes>, fallback: string, success?: string) {
    if (this.busy()) return;
    this.error.set('');
    this.busy.set(true);
    request.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: (data) => {
        this.data.set(data);
        if (success) {
          this.cerrar();
          this.feedback.success(success);
        }
      },
      error: (response: HttpErrorResponse) => {
        const validation = response.error?.errors as Record<string, string[]> | undefined;
        this.error.set((validation && Object.values(validation).flat()[0]) || response.error?.title || fallback);
      },
    });
  }
}
