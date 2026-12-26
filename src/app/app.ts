import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ConfirmDialogComponent, ToasterComponent } from './layout/overlays';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToasterComponent, ConfirmDialogComponent],
  template: `<router-outlet /><app-toaster /><app-confirm-dialog />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {}
