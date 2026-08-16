"use client";

import React from "react";
import Link from "next/link";
import {
  Layers,
  Database,
  GitBranch,
  ArrowRight,
  ShieldCheck,
  Server,
  Key,
  TrendingUp,
  Cpu,
  Terminal,
  Activity,
} from "lucide-react";
import Image from "next/image";

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col font-sans bg-white">
      {/* Header */}
      <header className="sticky top-0 z-40 w-full border-b border-gray-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
          <div className="flex items-center">
            <div className="flex h-10 w-10 items-center justify-center">
              <Image src="/mono.png" alt="Node Tenant Logo" width={40} height={40} />
            </div>
            <span className="font-bold text-lg tracking-tight text-primary">node-</span>
            <span className="font-bold text-lg tracking-tight text-secondary">tenant</span>
          </div>
          
          <nav className="flex items-center gap-6">
            <Link
              href="/docs"
              className="inline-flex items-center justify-center rounded-md bg-[#087ea4] px-4 py-2 text-sm font-semibold text-white hover:bg-[#066787] transition-all"
            >
              Documentation <ArrowRight className="ml-1.5 w-4 h-4" />
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <section className="bg-[#e6f6fc] border-b border-gray-200 py-20 px-6 text-center md:text-left">
        <div className="mx-auto max-w-7xl grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-md border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-600 mb-6">
              <ShieldCheck className="text-[#417e38] w-4 h-4" /> Enterprise-Grade Multi-Tenancy
            </div>
            <h1 className="text-4xl font-extrabold tracking-tight text-gray-900 sm:text-5xl lg:text-6xl leading-tight">
              Modular Multi-Tenant Platform for Node.js
            </h1>
            <p className="mt-4 text-lg text-gray-600 max-w-xl">
              Establish isolated database strategies, coordinate organizational lifecycles, and enable secure resource sharing across customer boundaries with zero context leakage.
            </p>
            <div className="mt-8 flex flex-wrap gap-4 justify-center md:justify-start">
              <Link
                href="/docs"
                className="inline-flex items-center justify-center rounded-md bg-[#087ea4] px-6 py-3.5 text-base font-semibold text-white hover:bg-[#066787] transition-all"
              >
                Read Documentation
              </Link>
              <Link
                href="/docs#packages-directory"
                className="inline-flex items-center justify-center rounded-md border border-gray-300 bg-white px-6 py-3.5 text-base font-semibold text-gray-700 hover:bg-gray-50 transition-all"
              >
                Explore Modules
              </Link>
            </div>
          </div>
          
          <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm min-w-0 w-full overflow-hidden">
            <h3 className="font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Terminal className="text-[#087ea4] w-5 h-5" /> 60-Second Setup (Express + Mongoose)
            </h3>
            <pre className="bg-gray-50 border border-gray-200 rounded-lg p-4 text-xs font-mono text-gray-800 overflow-x-auto">
{`import express from 'express';
import { TenantManager } from '@node-tenant/tenant-core';
import { tenantMiddleware } from '@node-tenant/tenant-express';
import mongoose from 'mongoose';
import { tenantMongoosePlugin } from '@node-tenant/tenant-mongoose';

mongoose.plugin(tenantMongoosePlugin);

const manager = new TenantManager({ storage });
const app = express();

// Resolve tenant automatically from subdomain
app.use(tenantMiddleware({ manager }));

app.get('/users', async (req, res) => {
  // Auto-filters query: WHERE tenant_id = 'acme'
  const users = await User.find(); 
  res.json(users);
});`}
            </pre>
          </div>
        </div>
      </section>

      {/* Core Benefits */}
      <section className="py-20 px-6 bg-white">
        <div className="mx-auto max-w-7xl">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-3xl font-extrabold text-gray-900 sm:text-4xl">
              Why use @node-tenant?
            </h2>
            <p className="mt-3 text-lg text-gray-600">
              Building SaaS platforms from scratch is complex. We provide a bulletproof, modular structure so you can build safe architectures without vendor lock-in.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="border border-gray-200 rounded-xl p-6 bg-gray-50 hover:bg-white hover:shadow-md transition-all">
              <div className="h-12 w-12 rounded-lg bg-[#e6f6fc] text-[#087ea4] flex items-center justify-center mb-5">
                <TrendingUp className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-gray-900 mb-2">Cost Effectiveness</h3>
              <p className="text-sm text-gray-600">
                Share a single database server across thousands of customers using tenantId or schema separation to minimize server footprints and billing.
              </p>
            </div>

            <div className="border border-gray-200 rounded-xl p-6 bg-gray-50 hover:bg-white hover:shadow-md transition-all">
              <div className="h-12 w-12 rounded-lg bg-[#eff7ee] text-[#417e38] flex items-center justify-center mb-5">
                <Cpu className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-gray-900 mb-2">Absolute Flexibility</h3>
              <p className="text-sm text-gray-600">
                Fully ORM-agnostic (Prisma, Mongoose, TypeORM, Sequelize) and framework-agnostic (Express, Next.js, Fastify, NestJS). Choose your own stack.
              </p>
            </div>

            <div className="border border-gray-200 rounded-xl p-6 bg-gray-50 hover:bg-white hover:shadow-md transition-all">
              <div className="h-12 w-12 rounded-lg bg-[#e6f6fc] text-[#087ea4] flex items-center justify-center mb-5">
                <Key className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-gray-900 mb-2">Strict Data Isolation</h3>
              <p className="text-sm text-gray-600">
                Protect sensitive corporate data. Our query interceptors ensure database actions are locked into the resolved context automatically.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Database Isolation Strategies */}
      <section className="py-20 px-6 bg-gray-50 border-t border-b border-gray-200">
        <div className="mx-auto max-w-7xl">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-3xl font-extrabold text-gray-900 sm:text-4xl">
              Flexible Database Strategies
            </h2>
            <p className="mt-3 text-lg text-gray-600">
              Configure different isolation models per tenant. Run hybrid environments where free tier accounts share tables, while enterprise accounts receive isolated databases.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Strategy 1 */}
            <div className="bg-white border border-gray-200 rounded-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <span className="font-bold text-gray-900 text-lg">tenantId Strategy</span>
                <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-[#eff7ee] text-[#417e38]">Highest Efficiency</span>
              </div>
              <p className="text-sm text-gray-600 mb-6">
                All tenants share the same database tables. Every table includes a tenant ID column. The ORM intercepts operations to inject context filters automatically.
              </p>
              <ul className="space-y-2.5 text-xs text-gray-600 border-t border-gray-100 pt-4">
                <li className="flex items-center gap-2">✓ Lowest server maintenance cost</li>
                <li className="flex items-center gap-2">✓ Ideal for early-stage SaaS</li>
                <li className="flex items-center gap-2">✗ Logical isolation only</li>
              </ul>
            </div>

            {/* Strategy 2 */}
            <div className="bg-white border border-gray-200 rounded-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <span className="font-bold text-gray-900 text-lg">schema Strategy</span>
                <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-gray-100 text-gray-700">Balanced Isolation</span>
              </div>
              <p className="text-sm text-gray-600 mb-6">
                Tenants reside in the same database server but utilize distinct database schemas (e.g. Postgres schemas). Connection paths are altered dynamically.
              </p>
              <ul className="space-y-2.5 text-xs text-gray-600 border-t border-gray-100 pt-4">
                <li className="flex items-center gap-2">✓ Clear database table separation</li>
                <li className="flex items-center gap-2">✓ Simple database schema migrations</li>
                <li className="flex items-center gap-2">✗ Moderate database connections pool</li>
              </ul>
            </div>

            {/* Strategy 3 */}
            <div className="bg-white border border-gray-200 rounded-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <span className="font-bold text-gray-900 text-lg">database Strategy</span>
                <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-[#e6f6fc] text-[#087ea4]">Highest Security</span>
              </div>
              <p className="text-sm text-gray-600 mb-6">
                Every tenant is assigned a completely isolated physical database. The application dynamically switches connections based on request routing.
              </p>
              <ul className="space-y-2.5 text-xs text-gray-600 border-t border-gray-100 pt-4">
                <li className="flex items-center gap-2">✓ Physical server-level separation</li>
                <li className="flex items-center gap-2">✓ Zero risk of tenant cross-leakage</li>
                <li className="flex items-center gap-2">✗ High infrastructure complexity</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Advanced Peer Connections 
      <section className="py-20 px-6 bg-white">
        <div className="mx-auto max-w-7xl grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
          <div>
            <h2 className="text-3xl font-extrabold text-gray-900 sm:text-4xl">
              Cross-Tenant Connections
            </h2>
            <p className="mt-4 text-lg text-gray-600">
              Unlock collaborative workflows. Setup relationships between independent tenants during onboarding, and securely share specific record entries with read or write privileges.
            </p>

            <div className="mt-6 space-y-4">
              <div className="flex gap-3">
                <div className="h-6 w-6 shrink-0 rounded-full bg-[#eff7ee] text-[#417e38] flex items-center justify-center font-bold text-xs">
                  ✓
                </div>
                <div>
                  <h4 className="font-bold text-sm text-gray-900">Bidirectional Relationships</h4>
                  <p className="text-xs text-gray-500">Connect clinics, franchises, or vendor companies with typed relations.</p>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="h-6 w-6 shrink-0 rounded-full bg-[#eff7ee] text-[#417e38] flex items-center justify-center font-bold text-xs">
                  ✓
                </div>
                <div>
                  <h4 className="font-bold text-sm text-gray-900">Granular Resource Sharing</h4>
                  <p className="text-xs text-gray-500">Share data objects securely across borders with read/write access levels.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="border border-gray-200 rounded-xl p-6 bg-gray-50 min-w-0 w-full overflow-hidden">
            <h3 className="font-bold text-gray-900 mb-3 flex items-center gap-2">
              <Activity className="text-[#417e38] w-5 h-5" /> How it connects:
            </h3>
            <pre className="bg-white border border-gray-200 rounded-lg p-4 text-xs font-mono text-gray-800 overflow-x-auto">
{`import { TenantRelationshipManager } from '@node-tenant/tenant-relations';

const relManager = new TenantRelationshipManager(manager);

// 1. Establish relationship
await relManager.createBidirectional(
  tenantUSA, tenantUK, 'partner'
);

// 2. Share a specific inventory item
await manager.shareResource({
  resourceType: 'Product',
  resourceId: 'prod_9031',
  ownerTenantId: tenantUSA,
  targetTenantId: tenantUK,
  permission: 'read'
});`}
            </pre>
          </div>
        </div>
      </section>
      */}

      {/* CTA Footer section */}
      <section className="bg-[#e6f6fc] border-t border-gray-200 py-16 px-6 text-center">
        <div className="mx-auto max-w-4xl">
          <h2 className="text-3xl font-extrabold text-gray-900 sm:text-4xl">
            Build your multi-tenant backend today
          </h2>
          <p className="mt-3 text-lg text-gray-600 max-w-xl mx-auto">
            Take advantage of our 7 modular packages to deploy stable, high-performance backends.
          </p>
          <div className="mt-8 flex justify-center gap-4">
            <Link
              href="/docs"
              className="inline-flex items-center justify-center rounded-md bg-[#087ea4] px-6 py-3.5 text-base font-semibold text-white hover:bg-[#066787] transition-all"
            >
              Get Started Now
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-gray-200 bg-white py-8">
        <div className="mx-auto max-w-7xl px-6 text-center text-sm text-gray-500">
          <p>© 2026 @node-tenant. Built under MIT License.</p>
        </div>
      </footer>
    </div>
  );
}
