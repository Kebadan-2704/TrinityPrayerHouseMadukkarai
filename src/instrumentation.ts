import type { Instrumentation } from 'next';
import { registerOTel } from '@vercel/otel';
import { logStructured } from '@/lib/server/logger';

export function register() {
  registerOTel({
    serviceName: process.env.VERCEL_PROJECT_NAME || 'trinity-prayer-house-madukkarai',
  });
}

export const onRequestError: Instrumentation.onRequestError = (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const digest =
    typeof err === 'object' && err !== null && 'digest' in err
      ? String((err as { digest?: unknown }).digest ?? '')
      : undefined;

  logStructured('error', {
    event: 'next_request_error',
    route: context.routePath || request.path,
    code: digest || (err instanceof Error ? err.name : 'REQUEST_ERROR'),
    meta: {
      method: request.method,
      routerKind: context.routerKind,
      routeType: context.routeType,
      renderSource: context.renderSource,
    },
  });
};
