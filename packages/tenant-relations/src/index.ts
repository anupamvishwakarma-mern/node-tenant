import type {
  TenantManager,
  TenantRelationship,
  RelationshipType,
} from '@node-tenant/tenant-core';

export type { TenantRelationship, RelationshipType };

/**
 * High-level helper for managing tenant relationships.
 * Wraps TenantManager relationship methods with additional validation.
 */
export class TenantRelationshipManager {
  constructor(private readonly manager: TenantManager) {}

  /**
   * Create a bidirectional relationship between two tenants.
   * Automatically creates both source→target and target→source entries.
   */
  async createBidirectional(
    tenantAId: string,
    tenantBId: string,
    type: RelationshipType,
    metadata?: Record<string, unknown>,
  ): Promise<[TenantRelationship, TenantRelationship]> {
    const [a, b] = await Promise.all([
      this.manager.createRelationship(tenantAId, tenantBId, type, metadata),
      this.manager.createRelationship(tenantBId, tenantAId, type, metadata),
    ]);
    return [a, b];
  }

  /**
   * Check if two tenants have a relationship of a specific type.
   */
  async hasRelationship(
    sourceTenantId: string,
    targetTenantId: string,
    type?: RelationshipType,
  ): Promise<boolean> {
    const rels = await this.manager.getRelationships(sourceTenantId);
    return rels.some(
      (r) =>
        r.targetTenantId === targetTenantId &&
        (type === undefined || r.type === type),
    );
  }

  /**
   * Get all related tenants of a given type.
   */
  async getRelatedTenantIds(
    tenantId: string,
    type?: RelationshipType,
  ): Promise<string[]> {
    const rels = await this.manager.getRelationships(tenantId);
    return rels
      .filter((r) => type === undefined || r.type === type)
      .map((r) =>
        r.sourceTenantId === tenantId ? r.targetTenantId : r.sourceTenantId,
      );
  }

  /**
   * Get all relationships for a tenant, optionally filtered by type.
   */
  async list(tenantId: string, type?: RelationshipType): Promise<TenantRelationship[]> {
    const rels = await this.manager.getRelationships(tenantId);
    if (!type) return rels;
    return rels.filter((r) => r.type === type);
  }

  async delete(relationshipId: string): Promise<void> {
    return this.manager.deleteRelationship(relationshipId);
  }
}

/**
 * Validate that two tenants are permitted to share data (have an active relationship).
 */
export async function assertRelationshipExists(
  manager: TenantManager,
  sourceTenantId: string,
  targetTenantId: string,
): Promise<void> {
  const rels = await manager.getRelationships(sourceTenantId);
  const found = rels.some(
    (r) =>
      (r.sourceTenantId === sourceTenantId && r.targetTenantId === targetTenantId) ||
      (r.sourceTenantId === targetTenantId && r.targetTenantId === sourceTenantId),
  );
  if (!found) {
    throw new Error(
      `[tenant-relations] No relationship found between "${sourceTenantId}" and "${targetTenantId}"`,
    );
  }
}
