import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { Section } from './permissions';
import { SessionService } from './session.service';

/** Route guard for simulated RBAC. Redirects to the role's home instead of rendering forbidden screens. */
export function canAccess(section: Section): CanMatchFn {
  return () => {
    const session = inject(SessionService);
    return session.can(section) || inject(Router).parseUrl(session.homeUrl());
  };
}
