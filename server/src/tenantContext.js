import { AsyncLocalStorage } from 'node:async_hooks';
export const tenantContext = new AsyncLocalStorage();
export const currentTenant = () => tenantContext.getStore();
export const tenantId = () => currentTenant()?.bar?.id || 'legacy';
export const tenantRoom = name => `${tenantId()}:${name}`;
