import { Injectable } from '@nestjs/common';
import type { WithId } from '@medplum/core';
import type { CarePlan, ExtractResource, Goal, Reference, Resource, Task } from '@medplum/fhirtypes';
import { IDENTIFIER_SYSTEM, identifier, identifierQuery, ifMatch } from '../fhir-identifiers';
import { MedplumGateway } from '../medplum.gateway';

export interface WriteContext {
  organizationId: string;
}

type ClinicalType = 'CarePlan' | 'Goal' | 'Task';
type Clinical<K extends ClinicalType> = WithId<ExtractResource<K>>;

const SYSTEM: Record<ClinicalType, string> = {
  CarePlan: IDENTIFIER_SYSTEM.carePlan,
  Goal: IDENTIFIER_SYSTEM.goal,
  Task: IDENTIFIER_SYSTEM.task,
};

/**
 * FHIR CarePlan / Goal / Task operations. Creation is conditional on the CareNexus identifier; updates are
 * read-modify-write with If-Match on the expected version so concurrent edits are detected, never overwritten.
 */
@Injectable()
export class FhirCarePlanService {
  constructor(private readonly gateway: MedplumGateway) {}

  create<T extends CarePlan | Goal | Task>(resource: T, localId: string, ctx: WriteContext): Promise<WithId<T>> {
    const system = SYSTEM[resource.resourceType];
    const body: T = { ...resource, identifier: [identifier(system, localId)] };
    return this.gateway.execute(
      {
        operation: `${resource.resourceType}.create`,
        resourceType: resource.resourceType,
        organizationId: ctx.organizationId,
      },
      (c) => c.createResourceIfNoneExist<T>(body, identifierQuery(system, localId)),
    );
  }

  read<K extends ClinicalType>(resourceType: K, id: string, ctx: WriteContext): Promise<Clinical<K>> {
    return this.gateway.execute(
      { operation: `${resourceType}.read`, resourceType, resourceId: id, organizationId: ctx.organizationId },
      (c) => c.readResource(resourceType, id),
    );
  }

  /** Applies `mutate` to the current resource and saves it only if it is still at `expectedVersion`. */
  async update<K extends ClinicalType>(
    resourceType: K,
    id: string,
    expectedVersion: string,
    mutate: (current: Clinical<K>) => Clinical<K>,
    ctx: WriteContext,
  ): Promise<Clinical<K>> {
    const current = await this.read(resourceType, id, ctx);
    const next = mutate(structuredClone(current));
    return this.gateway.execute(
      { operation: `${resourceType}.update`, resourceType, resourceId: id, organizationId: ctx.organizationId },
      (c) => c.updateResource<Clinical<K>>(next, ifMatch(expectedVersion)),
    );
  }
}

export const reference = <T extends Resource>(type: T['resourceType'], id: string, display?: string): Reference<T> => ({
  reference: `${type}/${id}`,
  ...(display ? { display } : {}),
});
