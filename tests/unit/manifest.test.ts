// deploy/k8s/app.yaml: what makes it safe now that the app signs people in itself through auth.regno.ai (ADR 0004).
// No Traefik gate is left, the sign-in settings come only from Secrets, and the pods are locked down.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAllDocuments } from 'yaml';

type Doc = { kind: string; metadata: { name: string; namespace?: string; annotations?: Record<string, string> }; spec: any };
const text = readFileSync('deploy/k8s/app.yaml', 'utf8');
const docs = parseAllDocuments(text).map((d) => {
  expect(d.errors).toEqual([]);
  return d.toJS() as Doc;
});
const of = (kind: string) => docs.filter((d) => d.kind === kind);
const named = (kind: string, name: string) => of(kind).find((d) => d.metadata.name === name)!;
const middlewares = (ingress: Doc) => (ingress.metadata.annotations?.['traefik.ingress.kubernetes.io/router.middlewares'] ?? '').split(',').filter(Boolean);

describe('deploy/k8s/app.yaml', () => {
  it('puts everything in the regno-apps namespace', () => {
    expect(of('Namespace').map((n) => n.metadata.name)).toEqual(['regno-apps']);
    for (const d of docs.filter((d) => d.kind !== 'Namespace')) expect(d.metadata.namespace, `${d.kind}/${d.metadata.name}`).toBe('regno-apps');
  });

  it('has one ingress, for apps.regno.ai, sending everything to the app', () => {
    const ingresses = of('Ingress');
    expect(ingresses.map((i) => i.metadata.name)).toEqual(['regno-apps']);
    expect(ingresses[0].spec.rules.map((r: any) => r.host)).toEqual(['apps.regno.ai']);
    expect(ingresses[0].spec.rules[0].http.paths.map((p: any) => [p.path, p.pathType, p.backend.service.name])).toEqual([['/', 'Prefix', 'regno-apps']]);
  });

  it('keeps no trace of the Mothership gate: no gate middlewares, no exchange route, no Mothership settings', () => {
    expect(of('Middleware').map((m) => m.metadata.name).sort()).toEqual(['holding-page', 'security-headers']);
    expect(text).not.toMatch(/forwardAuth|X-Regno-App|_regno\/gate|MOTHERSHIP_URL|APP_SLUG/);
  });

  it('puts the security headers first and the holding page second', () => {
    expect(middlewares(named('Ingress', 'regno-apps'))).toEqual(['regno-apps-security-headers@kubernetescrd', 'regno-apps-holding-page@kubernetescrd']);
    const headers = named('Middleware', 'security-headers').spec.headers.customResponseHeaders;
    expect(headers).toMatchObject({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY' });
    expect(named('Middleware', 'holding-page').spec.errors.status).toEqual(['502-504']);
  });

  it('takes the sign-in settings only from Secrets, never as values in the file', () => {
    const app = named('Deployment', 'regno-apps').spec.template.spec.containers[0];
    const env = Object.fromEntries(app.env.map((e: any) => [e.name, e]));
    expect(env.ORIGIN.value).toBe('https://apps.regno.ai');
    expect(env.COOKIE_INSECURE).toBeUndefined();
    for (const [name, secret, key] of [
      ['OIDC_ISSUER', 'regno-apps-oidc', 'issuer'], ['OIDC_CLIENT_ID', 'regno-apps-oidc', 'client-id'],
      ['OIDC_CLIENT_SECRET', 'regno-apps-oidc', 'client-secret'], ['SESSION_SECRET', 'regno-apps-session', 'session-secret']
    ]) {
      expect(env[name]?.value, name).toBeUndefined();
      expect(env[name]?.valueFrom?.secretKeyRef, name).toMatchObject({ name: secret, key });
    }
  });

  it('runs the app and the holding page as an unprivileged user with a read-only filesystem and no capabilities', () => {
    for (const deployment of of('Deployment')) {
      expect(deployment.spec.template.spec.securityContext.runAsNonRoot).toBe(true);
      expect(deployment.spec.template.spec.automountServiceAccountToken).toBe(false);
      for (const c of [...(deployment.spec.template.spec.initContainers ?? []), ...deployment.spec.template.spec.containers]) {
        expect(c.securityContext, c.name).toMatchObject({ allowPrivilegeEscalation: false, readOnlyRootFilesystem: true, capabilities: { drop: ['ALL'] } });
        expect(c.resources?.limits, c.name).toBeTruthy();
      }
    }
  });

  it('probes /healthz, which needs no sign-in', () => {
    const app = named('Deployment', 'regno-apps').spec.template.spec.containers[0];
    expect(app.readinessProbe.httpGet.path).toBe('/healthz');
    expect(app.livenessProbe.httpGet.path).toBe('/healthz');
  });
});
