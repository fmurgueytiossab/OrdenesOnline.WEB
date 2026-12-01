import { A11yModule } from '@angular/cdk/a11y';
import { DOCUMENT } from '@angular/common';
import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

let nextId = 0;

@Component({
  selector: 'app-portal-modal',
  standalone: true,
  imports: [A11yModule, MatButtonModule],
  template: `
    <div class="dialog-backdrop" (click)="close()">
      <section class="dialog" [class.compact]="compact" role="dialog" aria-modal="true" [attr.aria-labelledby]="titleId"
        cdkTrapFocus [cdkTrapFocusAutoCapture]="true" (click)="$event.stopPropagation()" (keydown.escape)="escape($event)">
        <header>
          <h2 [id]="titleId">{{ title }}</h2>
          <button mat-icon-button type="button" aria-label="Cerrar ventana" [disabled]="busy" (click)="close()">×</button>
        </header>
        <div class="dialog-content"><ng-content /></div>
        @if (confirmLabel) {
          <footer class="portal-modal-actions">
            @if (cancelLabel) {
              <button mat-stroked-button type="button" class="portal-modal-cancel" [disabled]="busy" (click)="close()">{{ cancelLabel }}</button>
            }
            <button mat-flat-button class="portal-modal-confirm" [class.danger]="danger" [class.primary]="!danger"
              [type]="formId ? 'submit' : 'button'" [attr.form]="formId || null"
              [disabled]="busy || confirmDisabled" (click)="confirm()">{{ confirmLabel }}</button>
          </footer>
        }
      </section>
    </div>
  `,
  styles: [`
    :host { position: relative; z-index: 900; }
    .dialog-backdrop {
      box-sizing: border-box; position: fixed; inset: 0; z-index: 900; display: flex;
      align-items: center; justify-content: center; padding: 20px;
      background: #10182888; backdrop-filter: blur(3px);
    }
    .dialog {
      box-sizing: border-box; width: min(var(--portal-modal-width, 960px), 100%); margin: 0;
      display: flex; flex-direction: column; max-height: calc(100dvh - 40px);
      overflow: hidden; border-radius: 16px; background: #fff; color: #182230; box-shadow: 0 24px 60px #10182844;
    }
    .dialog.compact { width: min(var(--portal-modal-width, 480px), 100%); }
    .dialog > header {
      display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-shrink: 0;
      padding: 12px 20px; border-bottom: 1px solid #e4e7ec;
    }
    .dialog h2 { margin: 0; font-size: 20px; }
    .dialog header button { font-size: 26px; }
    .dialog header button:hover:not(:disabled) { background: #f2f4f7; }
    .dialog-content { min-height: 0; padding: 16px 20px; overflow: auto; overscroll-behavior: contain; }
    .portal-modal-actions {
      display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px;
      flex-shrink: 0; padding: 12px 20px; border-top: 1px solid #e4e7ec; background: #f8fafc;
    }
    .portal-modal-actions button {
      min-height: 38px; padding-inline: 14px; border-radius: 8px;
      transition: background-color .15s ease, border-color .15s ease, color .15s ease;
    }
    .portal-modal-cancel { border: 1px solid #d0d5dd; background: #fff; color: #344054; }
    .portal-modal-cancel:hover:not(:disabled), .portal-modal-cancel:focus-visible {
      border-color: #f2b8b5; background: #fff0ef; color: #b42318;
    }
    .portal-modal-confirm { margin-inline-start: auto; }
    .portal-modal-confirm.primary:not(:disabled) { background: #2563eb; color: #fff; }
    .portal-modal-confirm.primary:hover:not(:disabled) { background: #1d4ed8; }
    .portal-modal-confirm.danger:not(:disabled) { background: #b42318; color: #fff; }
    .portal-modal-confirm.danger:hover:not(:disabled) { background: #912018; }
    .portal-modal-actions button:focus-visible { outline: 2px solid #84adff; outline-offset: 2px; }
    .portal-modal-cancel:focus-visible { outline-color: #f2b8b5; }
    @media (max-width: 600px) {
      .dialog-backdrop { padding: 10px; }
      .dialog { max-height: calc(100dvh - 20px); }
      .dialog > header, .dialog-content, .portal-modal-actions { padding-inline: 14px; }
    }
  `],
})
export class PortalModalComponent implements OnInit, OnDestroy {
  @Input() title = '';
  @Input() compact = false;
  @Input() busy = false;
  @Input() cancelLabel = 'Cancelar';
  @Input() confirmLabel = '';
  @Input() confirmDisabled = false;
  @Input() formId = '';
  @Input() danger = false;
  @Output() closed = new EventEmitter<void>();
  @Output() confirmed = new EventEmitter<void>();

  readonly titleId = `portal-modal-${++nextId}`;
  private readonly document = inject(DOCUMENT);
  private previousOverflow = '';

  ngOnInit() {
    this.previousOverflow = this.document.body.style.overflow;
    this.document.body.style.overflow = 'hidden';
  }

  ngOnDestroy() { this.document.body.style.overflow = this.previousOverflow; }
  close() { if (!this.busy) this.closed.emit(); }
  confirm() { if (!this.formId && !this.busy && !this.confirmDisabled) this.confirmed.emit(); }

  escape(event: Event) {
    event.stopPropagation();
    this.close();
  }
}
