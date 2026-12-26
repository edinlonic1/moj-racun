import { Routes } from '@angular/router';
import { ComingSoonComponent } from '../../shared/ui/coming-soon';

export const routes: Routes = [{ path: '**', component: ComingSoonComponent, data: { titleKey: 'nav.integrations' } }];
