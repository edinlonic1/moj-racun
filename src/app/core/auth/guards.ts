import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { Feature, Section } from './permissions';
import { SessionService } from './session.service';

/** Route guard for simulated RBAC. Redirects to the role's home instead of rendering forbidden screens. */
export function canAccess(section: Section): CanMatchFn {
  return () => {
    const session = inject(SessionService);
    if (session.can(section)) return true;
    // Allowed for the role but not in the office's plan: explain and offer an upgrade instead of a silent redirect.
    if (session.roleCan(section) && !session.isClient()) return inject(Router).parseUrl(`/upgrade/${section}`);
    return inject(Router).parseUrl(session.homeUrl());
  };
}

/** Plan gate for a feature inside a section (e.g. workflow automation); portal routes fall back to the portal home. */
export function canUseFeature(feature: Feature): CanMatchFn {
  return () => {
    const session = inject(SessionService);
    if (session.hasFeature(feature)) return true;
    return inject(Router).parseUrl(session.isClient() ? '/portal' : `/upgrade/${feature}`);
  };
}
