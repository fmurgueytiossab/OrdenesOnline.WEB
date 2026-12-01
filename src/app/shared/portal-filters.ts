import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-portal-filters',
  standalone: true,
  template: `
    <section class="portal-filters-panel" [attr.aria-label]="title">
      <div class="portal-filters-heading">
        <h2>{{ title }}</h2>
        @if (description) { <p>{{ description }}</p> }
      </div>
      <div class="portal-filters-layout">
        <div class="portal-filters-fields"><ng-content /></div>
        <div class="filter-actions">
          @if (searchable) {
            <button type="submit" class="search-button">
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8">
                <circle cx="8.7" cy="8.7" r="4.4" /><path d="m12 12 4.2 4.2" />
              </svg>
              Buscar
            </button>
            <span class="filter-action-divider" aria-hidden="true"></span>
          }
          <button type="button" class="clear-button" (click)="cleared.emit()">Limpiar filtros</button>
        </div>
      </div>
    </section>
  `,
  styleUrl: './portal-filters.css',
})
export class PortalFiltersComponent {
  @Input({ required: true }) title = '';
  @Input() description = '';
  @Input() searchable = false;
  @Output() cleared = new EventEmitter<void>();
}
