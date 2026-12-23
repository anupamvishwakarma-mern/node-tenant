// org-admin.js — organization admins switch between their company's websites
import express from 'express';
import cookieParser from 'cookie-parser';
import { OrgAccessDeniedError } from '@node-tenant/tenant-core';

const COOKIE = 'tenant_switch';

// `authenticate` is YOUR login middleware. It must set req.user = { id }.
export function orgAdminRoutes(tenant, authenticate) {
  const admin = express.Router();
  admin.use(cookieParser(), authenticate);

  // 1. Which websites may I manage?
  admin.get('/my-tenants', async (req, res) => {
    res.json(await tenant.listMyTenants(req.user.id));
  });

  // 2. Switch to ONE website. The signed token goes in an httpOnly cookie.
  admin.post('/switch/:tenantId', async (req, res, next) => {
    try {
      const result = await tenant.switchTenant(req.user.id, req.params.tenantId, {
        currentToken: req.cookies[COOKIE],
        ip: req.ip,
      });
      res.cookie(COOKIE, result.token, { httpOnly: true, secure: true, sameSite: 'lax', expires: result.expiresAt });
      res.json({ tenant: result.tenant.slug });
    } catch (err) {
      if (!(err instanceof OrgAccessDeniedError)) return next(err);
      res.status(err.status).json({ error: 'Tenant access denied' });
    }
  });

  // 3. Every request below is checked again and runs inside ONE tenant.
  admin.use(
    tenant.orgAdminMiddleware({
      getUserId: (req) => req.user?.id,
      getSwitchToken: (req) => req.cookies[COOKIE],
    }),
  );
  admin.get('/orders', async (req, res) => {
    res.json(await tenant.db('orders').find());
  });

  return admin;
}
