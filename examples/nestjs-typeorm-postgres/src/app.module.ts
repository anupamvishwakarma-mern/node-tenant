import 'reflect-metadata';
import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { TenantManager } from '@node-tenant/tenant-core';
import {
  TenantModule,
  TenantMiddlewareService,
  subdomainResolver,
} from '@node-tenant/tenant-nestjs';
import { createTypeORMStorage, TenantEntities } from '@node-tenant/tenant-storage-typeorm';
import { TenantController } from './tenant.controller.js';

const dataSource = new DataSource({
  type: 'postgres',
  url: process.env['DATABASE_URL'],
  entities: TenantEntities,
  synchronize: process.env['NODE_ENV'] !== 'production',
});

const storage = createTypeORMStorage(dataSource);
const manager = new TenantManager({ storage });

@Module({
  imports: [
    TenantModule.forRoot({
      manager,
      resolver: subdomainResolver(storage),
      global: true,
    }),
  ],
  controllers: [TenantController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(TenantMiddlewareService).forRoutes('*');
  }
}
