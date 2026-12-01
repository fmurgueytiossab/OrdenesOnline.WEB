import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import { EMPTY, Observable, defer, expand, map, reduce, tap } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  CLIENT_ORDER_STATUS_LABELS,
  CancelOrderResponse,
  ClientOrder,
  ClientOrderStatus,
  MarkOrderEnteredResponse,
  TrackingItemResponse,
  TrackingPageResponse,
  TrackingPeriod,
} from '../models/client-order';

const TRACKING_PAGE_SIZE = 100;

@Injectable({ providedIn: 'root' })
export class ClientOrderTrackingService {
  private readonly apiUrl = environment.apiUrl;
  private periodKey = '';
  private readonly orderState = signal<ClientOrder[]>([]);
  private readonly lastUpdatedState = signal<string | null>(null);

  readonly orders = this.orderState.asReadonly();
  readonly lastUpdatedAt = this.lastUpdatedState.asReadonly();

  constructor(private readonly http: HttpClient) {}

  loadOrders(period?: TrackingPeriod): Observable<ClientOrder[]> {
    return defer(() => {
      const key = period ? [period.desde, period.hasta].join('/') : '';
      if (key !== this.periodKey) {
        this.periodKey = key;
        this.orderState.set([]);
        this.lastUpdatedState.set(null);
      }
      return this.getTrackingPage(1, period).pipe(
        expand((response) => {
          const loadedCount = response.page * response.pageSize;
          return loadedCount < response.totalCount
            ? this.getTrackingPage(response.page + 1, period)
            : EMPTY;
        }),
        map((response) => ({
          orders: response.items.map((item) => this.mapOrder(item)),
          lastUpdatedAt: response.lastUpdatedAt,
        })),
        reduce(
          (result, page) => ({
            orders: [...result.orders, ...page.orders],
            lastUpdatedAt: page.lastUpdatedAt,
          }),
          { orders: [] as ClientOrder[], lastUpdatedAt: null as string | null },
        ),
        tap((result) => {
          this.orderState.set(result.orders);
          this.lastUpdatedState.set(result.lastUpdatedAt);
        }),
        map((result) => result.orders),
      );
    });
  }

  getById(id: string): ClientOrder | undefined {
    return this.orderState().find(
      (order) => order.id.toString() === id || order.operationNumber === id,
    );
  }

  markEntered(id: number): Observable<MarkOrderEnteredResponse> {
    return this.http.post<MarkOrderEnteredResponse>(
      `${this.apiUrl}/PropuestaCliente/${id}/ingresado`, {},
    ).pipe(tap(() => {
      this.orderState.update(orders => orders.map(order => order.id === id
        ? { ...order, status: 'INGRESADO', canMarkEntered: false }
        : order));
    }));
  }

  cancelOrder(id: number): Observable<CancelOrderResponse> {
    return this.http.post<CancelOrderResponse>(
      `${this.apiUrl}/PropuestaCliente/${id}/cancelar`, {},
    ).pipe(tap(() => {
      this.orderState.update(orders => orders.map(order => order.id === id
        ? { ...order, status: 'CANCELADO', canMarkEntered: false,
          cancelledQuantity: order.proposedQuantity, pendingQuantity: 0 }
        : order));
    }));
  }

  private getTrackingPage(page: number, period?: TrackingPeriod): Observable<TrackingPageResponse> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('pageSize', TRACKING_PAGE_SIZE.toString());
    if (period) params = params.set('desde', period.desde);
    if (period?.hasta) params = params.set('hasta', period.hasta);

    return this.http.get<TrackingPageResponse>(
      `${this.apiUrl}/PropuestaCliente/seguimiento`,
      { params },
    );
  }

  private mapOrder(item: TrackingItemResponse): ClientOrder {
    const normalizedSide = item.tipo.trim().toUpperCase();
    const normalizedChannel = item.mercado.trim().toUpperCase();
    const apiStatus = item.estado?.trim().toUpperCase() ?? '';
    const status = apiStatus === 'ACEPTADO' ? 'PENDIENTE' : apiStatus;

    return {
      id: item.codigoOrden,
      clientCode: item.cosabcli.trim(),
      proposalDate: item.fechaPropuesta,
      proposalTime: item.horaPropuesta,
      operationNumber: item.numeroOperacion.trim(),
      channel: normalizedChannel,
      instrument: item.instrumento.trim(),
      side: normalizedSide === 'V' || normalizedSide === 'VENTA' ? 'Venta' : 'Compra',
      proposedQuantity: item.cantidadPropuesta,
      proposedAmount: item.monto,
      currency: item.moneda,
      executedQuantity: item.cantidadEjecutada,
      cancelledQuantity: item.cantidadAnulada,
      pendingQuantity: item.cantidadPendiente,
      price: item.precio,
      status: Object.hasOwn(CLIENT_ORDER_STATUS_LABELS, status)
        ? status as ClientOrderStatus : 'DESCONOCIDO',
      canMarkEntered: status === 'FIRMADO' && item.puedeMarcarIngresado === true,
      canCancel: item.puedeCancelar === true,
      creatorId: item.creadoPorRepresentanteId,
      creatorName: item.nombreCreador,
      ownerId: item.titularRepresentanteId,
      operationResponsibleId: item.responsableOperacionRepresentanteId,
      enteredById: item.ingresadoPorRepresentanteId,
      enteredByName: item.nombreIngresadoPor,
      enteredAt: item.fechaIngresoUtc,
      canceledByName: item.nombreCanceladoPor,
      orderResponsible: item.responsableOrdenRepresentanteId ? item.nombreResponsableOrden : null,
      operationResponsible: item.nombreResponsableOperacion,
      referenceMode: item.modalidadReferencia,
      renta: item.tipoRenta,
    };
  }
}
