import { PortalFiltersComponent } from '../../../shared/portal-filters';
import { PortalFeedbackService } from '../../../shared/portal-feedback.service';
import { PortalModalComponent } from '../../../shared/portal-modal';
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MAT_DATE_LOCALE, provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatInputModule } from '@angular/material/input';
import { calendarDate, calendarIso } from '../../../shared/representantes-ui';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { CdkScrollable } from '@angular/cdk/scrolling';
import { PortalDropdownComponent } from '../../../shared/portal-dropdown';
import { ActivatedRoute, Router } from '@angular/router';
import { EMPTY, Subject, catchError, finalize, switchMap, timer } from 'rxjs';

import {
  CLIENT_ORDER_STATUS_LABELS,
  CLIENT_ORDER_STATUS_PRIORITY,
  ClientOrder,
  ClientOrderStatus,
  EXECUTION_CHANNELS,
  ExecutionChannel,
  TrackingPeriod,
} from '../../models/client-order';
import { ClientOrderTrackingService } from '../../services/client-order-tracking.service';

type ChannelFilter = ExecutionChannel | 'ALL';
type StatusFilter = ClientOrderStatus | 'ALL';
type SideFilter = ClientOrder['side'] | 'ALL';
type PeriodMode = 'today' | 'date' | 'range';

@Component({
  selector: 'app-order-tracking',
  standalone: true,
  imports: [
    CommonModule,
    CdkScrollable,
    PortalDropdownComponent,
    FormsModule,
    MatFormFieldModule,
    MatDatepickerModule,
    MatInputModule,
    MatSelectModule,
    PortalModalComponent,
    PortalFiltersComponent,
  ],
  providers: [{ provide: MAT_DATE_LOCALE, useValue: 'es-PE' }, provideNativeDateAdapter()],
  templateUrl: './order-tracking.html',
  styleUrl: './order-tracking.css',
})
export class OrderTrackingComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly feedback = inject(PortalFeedbackService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly refreshIntervalMs = 30_000;
  private readonly refreshRequests = new Subject<TrackingPeriod | undefined>();
  private appliedPeriod?: TrackingPeriod;

  readonly channels = EXECUTION_CHANNELS;
  readonly statusLabels = CLIENT_ORDER_STATUS_LABELS;
  readonly statuses = Object.entries(CLIENT_ORDER_STATUS_LABELS).filter(([status]) => status !== 'DESCONOCIDO');
  readonly pageSize = 10;
  readonly minimumDate = new Date(1753, 0, 1);
  readonly maximumDate = new Date(9999, 11, 30);

  periodMode: PeriodMode = 'today';
  dateFrom: Date | null = null;
  dateTo: Date | null = null;
  periodError = '';

  selectedChannel: ChannelFilter = 'ALL';
  selectedStatus: StatusFilter = 'ALL';
  selectedSide: SideFilter = 'ALL';
  orderNumber = '';
  instrument = '';
  currentPage = 1;

  loading = false;
  loadError = '';
  updatingOrderId: number | null = null;
  lastUpdatedAt: Date | null = null;
  selectedOrder: ClientOrder | null = null;
  orderToCancel: ClientOrder | null = null;

  constructor(
    readonly trackingService: ClientOrderTrackingService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
  ) {
    this.restoreFiltersFromUrl();
    this.refreshRequests.pipe(
      switchMap(period => {
        this.loading = true;
        this.loadError = '';
        return this.trackingService.loadOrders(period).pipe(
          catchError(error => {
            this.loadError = (error.status === 400 && error.error?.detail) || 'No se pudieron cargar las órdenes.';
            return EMPTY;
          }),
          finalize(() => {
            this.loading = false;
            this.cdr.markForCheck();
          }),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => this.onOrdersLoaded());
  }

  ngOnInit(): void {
    this.refreshOrders();
    timer(this.refreshIntervalMs, this.refreshIntervalMs)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.refreshOrders());
  }

  get resultsTitle(): string {
    if (!this.appliedPeriod) return 'Tus órdenes de hoy';
    const { desde, hasta } = this.appliedPeriod;
    const inicio = desde.split('-').reverse().join('/');
    if (!hasta || desde === hasta) return 'Tus órdenes del ' + inicio;
    return 'Tus órdenes del ' + inicio + ' al ' + hasta.split('-').reverse().join('/');
  }

  get filteredOrders(): ClientOrder[] {
    const orderNumber = this.orderNumber.trim().toLowerCase();
    const instrument = this.instrument.trim().toLowerCase();

    return this.trackingService.orders().filter((order) => {
      if (this.selectedChannel !== 'ALL' && order.channel !== this.selectedChannel) return false;
      if (this.selectedStatus !== 'ALL' && order.status !== this.selectedStatus) return false;
      if (this.selectedSide !== 'ALL' && order.side !== this.selectedSide) return false;
      if (
        orderNumber
        && !order.id.toString().includes(orderNumber)
        && !order.operationNumber.toLowerCase().includes(orderNumber)
      ) return false;
      if (instrument && !order.instrument.toLowerCase().includes(instrument)) return false;
      return true;
    }).sort((left, right) =>
      CLIENT_ORDER_STATUS_PRIORITY[left.status] - CLIENT_ORDER_STATUS_PRIORITY[right.status]
      || this.proposalTimestamp(right).localeCompare(this.proposalTimestamp(left))
      || right.id - left.id);
  }

  get visibleOrders(): ClientOrder[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.filteredOrders.slice(start, start + this.pageSize);
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.filteredOrders.length / this.pageSize));
  }

  get resultStart(): number {
    return this.filteredOrders.length === 0 ? 0 : (this.currentPage - 1) * this.pageSize + 1;
  }

  get resultEnd(): number {
    return Math.min(this.currentPage * this.pageSize, this.filteredOrders.length);
  }

  channelCount(channel: ChannelFilter): number {
    if (channel === 'ALL') return this.trackingService.orders().length;
    return this.trackingService.orders().filter((order) => order.channel === channel).length;
  }

  refreshOrders(replacePending = false): void {
    if (this.updatingOrderId !== null || (this.loading && !replacePending)) return;
    this.refreshRequests.next(this.appliedPeriod);
  }

  private onOrdersLoaded(): void {
    const updatedAt = this.trackingService.lastUpdatedAt();
    this.lastUpdatedAt = updatedAt ? new Date(updatedAt) : new Date();
    if (this.currentPage > this.totalPages) this.currentPage = this.totalPages;
    const selectedId = this.selectedOrder?.id;
    if (selectedId !== undefined) {
      this.selectedOrder = this.trackingService.orders().find(order => order.id === selectedId) ?? null;
    }
  }

  selectChannel(channel: ChannelFilter): void {
    this.selectedChannel = channel;
    this.currentPage = 1;
    this.updateUrl();
  }

  statusDetail(order: ClientOrder): string | null {
    if (order.status === 'INGRESADO' && order.enteredByName) return `Ingresado por ${order.enteredByName}`;
    if (order.status === 'CANCELADO' && order.canceledByName) return `Cancelado por ${order.canceledByName}`;
    if (order.status === 'FIRMADO' && !order.canMarkEntered) {
      return order.operationResponsible ? `Esperando ingreso por ${order.operationResponsible}` : 'Sin ejecutor asignado';
    }
    return null;
  }

  markEntered(order: ClientOrder): void {
    if (order.status !== 'FIRMADO' || !order.canMarkEntered || this.loading || this.updatingOrderId !== null) return;
    this.updatingOrderId = order.id;
    this.trackingService.markEntered(order.id)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
        this.updatingOrderId = null;
        this.cdr.markForCheck();
      }))
      .subscribe({
        next: () => {
          this.feedback.success(`La orden #${order.id} fue marcada como ingresada.`);
          if (this.selectedOrder?.id === order.id) {
            this.selectedOrder = { ...this.selectedOrder, status: 'INGRESADO', canMarkEntered: false };
          }
          if (this.currentPage > this.totalPages) this.currentPage = this.totalPages;
          this.updatingOrderId = null;
          this.refreshOrders();
        },
        error: (error) => {
          this.feedback.error(error.error?.detail || error.error?.title || 'No se pudo marcar la orden como ingresada. Inténtalo nuevamente.');
          if (error.status === 409) this.refreshAfterConflict();
        },
      });
  }

  requestCancellation(order: ClientOrder): void {
    if (!order.canCancel || order.status === 'CANCELADO' || this.updatingOrderId !== null) return;
    this.orderToCancel = order;
  }

  confirmCancellation(): void {
    const order = this.orderToCancel;
    if (!order?.canCancel || this.loading || this.updatingOrderId !== null) return;

    this.updatingOrderId = order.id;
    this.trackingService.cancelOrder(order.id)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
        this.updatingOrderId = null;
        this.cdr.markForCheck();
      }))
      .subscribe({
        next: () => {
          this.orderToCancel = null;
          this.feedback.success(`La orden #${order.id} fue cancelada.`);
          if (this.selectedOrder?.id === order.id)
            this.selectedOrder = this.trackingService.getById(order.id.toString()) ?? null;
          this.updatingOrderId = null;
          this.refreshOrders();
        },
        error: (error) => {
          this.orderToCancel = null;
          this.feedback.error(error.error?.title || 'No se pudo confirmar la cancelación de la orden.');
          this.refreshAfterConflict();
        },
      });
  }

  private refreshAfterConflict(): void {
    // El servidor puede haber cambiado desde la última consulta.
    this.updatingOrderId = null;
    this.refreshOrders();
  }

  applyFilters(): void {
    if (this.updatingOrderId !== null) return;
    const period = this.readPeriod();
    if (this.periodError) return;

    this.currentPage = 1;
    this.applyPeriod(period);
    this.updateUrl();
  }

  clearFilters(): void {
    if (this.updatingOrderId !== null) return;
    this.periodMode = 'today';
    this.dateFrom = null;
    this.dateTo = null;
    this.periodError = '';
    this.selectedChannel = 'ALL';
    this.selectedStatus = 'ALL';
    this.selectedSide = 'ALL';
    this.orderNumber = '';
    this.instrument = '';
    this.currentPage = 1;
    this.applyPeriod(undefined);
    this.updateUrl();
  }

  previousPage(): void {
    if (this.currentPage === 1) return;
    this.currentPage -= 1;
    this.updateUrl();
  }

  nextPage(): void {
    if (this.currentPage >= this.totalPages) return;
    this.currentPage += 1;
    this.updateUrl();
  }

  openDetail(order: ClientOrder): void {
    this.selectedOrder = order;
  }

  closeDialog(): void {
    this.selectedOrder = null;
  }

  statusLabel(status: ClientOrderStatus): string {
    return this.statusLabels[status];
  }

  formatChannel(channel: string): string {
    return this.channels.find((item) => item.code === channel)?.name ?? channel;
  }

  formatPrice(price: number | null): string {
    if (price === null) return '—';
    return new Intl.NumberFormat('es-PE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 3,
    }).format(price);
  }

  proposalTimestamp(order: ClientOrder): string {
    return `${order.proposalDate}T${order.proposalTime ?? '00:00:00'}`;
  }

  private readPeriod(): TrackingPeriod | undefined {
    this.periodError = '';
    if (this.periodMode === 'today') return undefined;

    const desde = calendarIso(this.dateFrom);
    const hasta = this.periodMode === 'range' ? calendarIso(this.dateTo) : '';
    if (!desde || (this.periodMode === 'range' && !hasta)) {
      this.periodError = this.periodMode === 'range' ? 'Selecciona las fechas Desde y Hasta.' : 'Selecciona una fecha.';
      return undefined;
    }
    if (hasta && hasta < desde) {
      this.periodError = 'La fecha Hasta debe ser igual o posterior a Desde.';
      return undefined;
    }
    return hasta ? { desde, hasta } : { desde };
  }

  private applyPeriod(period: TrackingPeriod | undefined): void {
    if (this.appliedPeriod?.desde === period?.desde && this.appliedPeriod?.hasta === period?.hasta) return;

    this.appliedPeriod = period;
    this.selectedOrder = null;
    this.orderToCancel = null;
    this.lastUpdatedAt = null;
    this.refreshOrders(true);
  }

  private restorePeriod(desde: string | null, hasta: string | null): void {
    const inicio = desde || hasta;
    if (!inicio) return;
    const start = this.parseDate(inicio);
    const end = desde && hasta ? this.parseDate(hasta) : null;
    if (!start || (desde && hasta && (!end || end < start))) return;

    this.dateFrom = start;
    this.dateTo = end;
    this.periodMode = end ? 'range' : 'date';
    this.appliedPeriod = end ? { desde: calendarIso(start), hasta: calendarIso(end) } : { desde: calendarIso(start) };
  }

  private parseDate(value: string): Date | null {
    const fecha = calendarDate(value);
    return fecha && fecha >= this.minimumDate && fecha <= this.maximumDate && calendarIso(fecha) === value ? fecha : null;
  }

  private restoreFiltersFromUrl(): void {
    const query = this.route.snapshot.queryParamMap;
    const channel = query.get('channel');
    const status = query.get('status');
    const side = query.get('side');
    const page = Number(query.get('page'));
    this.restorePeriod(query.get('desde'), query.get('hasta'));

    if (channel === 'ALL' || this.channels.some((item) => item.code === channel)) {
      this.selectedChannel = channel as ChannelFilter;
    }
    if (status === 'ALL' || this.statuses.some(([value]) => value === status)) {
      this.selectedStatus = status as StatusFilter;
    }
    if (side === 'ALL' || side === 'Compra' || side === 'Venta') {
      this.selectedSide = side;
    }

    this.orderNumber = query.get('order') ?? '';
    this.instrument = query.get('instrument') ?? '';
    this.currentPage = Number.isInteger(page) && page > 0 ? page : 1;
  }

  private updateUrl(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        channel: this.selectedChannel === 'ALL' ? null : this.selectedChannel,
        status: this.selectedStatus === 'ALL' ? null : this.selectedStatus,
        side: this.selectedSide === 'ALL' ? null : this.selectedSide,
        order: this.orderNumber.trim() || null,
        instrument: this.instrument.trim() || null,
        page: this.currentPage > 1 ? this.currentPage : null,
        desde: this.appliedPeriod?.desde ?? null,
        hasta: this.appliedPeriod?.hasta ?? null,
      },
      replaceUrl: true,
    });
  }

}
