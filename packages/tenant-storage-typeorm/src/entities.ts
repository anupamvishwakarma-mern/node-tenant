import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from 'typeorm';

@Entity('tenant_organizations')
export class OrganizationEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  name!: string;

  @Column({ unique: true })
  slug!: string;

  @Column({ type: 'json', nullable: true })
  metadata?: Record<string, unknown>;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  @OneToMany(() => TenantEntity, (t) => t.organization)
  tenants?: TenantEntity[];
}

@Entity('tenants')
export class TenantEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ nullable: true })
  organizationId?: string;

  @ManyToOne(() => OrganizationEntity, { nullable: true })
  @JoinColumn({ name: 'organizationId' })
  organization?: OrganizationEntity;

  @Column()
  name!: string;

  @Column({ unique: true })
  slug!: string;

  @Column({ default: 'tenantId' })
  strategy!: string;

  @Column({ default: 'active' })
  status!: string;

  @Column({ type: 'json', default: '{}' })
  config!: Record<string, unknown>;

  @Column({ type: 'json', nullable: true })
  metadata?: Record<string, unknown>;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  @OneToMany(() => TenantDomainEntity, (d) => d.tenant)
  domains?: TenantDomainEntity[];
}

@Entity('tenant_domains')
export class TenantDomainEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  tenantId!: string;

  @ManyToOne(() => TenantEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenantId' })
  tenant!: TenantEntity;

  @Column({ unique: true })
  domain!: string;

  @Column({ default: false })
  isPrimary!: boolean;

  @CreateDateColumn()
  createdAt!: Date;
}

@Entity('tenant_relationships')
export class TenantRelationshipEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  sourceTenantId!: string;

  @Column()
  targetTenantId!: string;

  @Column()
  type!: string;

  @Column({ type: 'json', nullable: true })
  metadata?: Record<string, unknown>;

  @CreateDateColumn()
  createdAt!: Date;
}

@Entity('resource_shares')
export class ResourceShareEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  resourceType!: string;

  @Column()
  resourceId!: string;

  @Column()
  ownerTenantId!: string;

  @Column()
  targetTenantId!: string;

  @Column({ default: 'read' })
  permission!: string;

  @Column({ nullable: true })
  expiresAt?: Date;

  @Column({ type: 'json', nullable: true })
  metadata?: Record<string, unknown>;

  @CreateDateColumn()
  createdAt!: Date;
}

@Entity('audit_logs')
@Index(['tenantId', 'createdAt'])
export class AuditLogEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  tenantId!: string;

  @Column()
  action!: string;

  @Column({ nullable: true })
  actorId?: string;

  @Column({ nullable: true })
  resourceType?: string;

  @Column({ nullable: true })
  resourceId?: string;

  @Column({ type: 'json', nullable: true })
  metadata?: Record<string, unknown>;

  @CreateDateColumn()
  createdAt!: Date;
}

export const TenantEntities = [
  OrganizationEntity,
  TenantEntity,
  TenantDomainEntity,
  TenantRelationshipEntity,
  ResourceShareEntity,
  AuditLogEntity,
];
