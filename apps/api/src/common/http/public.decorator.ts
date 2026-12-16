import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'carenexus:isPublic';
/** Marks a route or controller as reachable without an authenticated session. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
