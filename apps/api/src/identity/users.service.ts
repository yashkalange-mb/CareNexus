import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OrganizationMembership } from '../organizations/entities/organization-membership.entity';
import type { Role } from '../authorization/roles';
import { User, UserStatus } from './entities/user.entity';

export interface MembershipView {
  id: string;
  organizationId: string;
  organizationName: string;
  role: Role;
}

/** API representation of the signed-in user. Contains no credential material. */
export interface CurrentUserView {
  id: string;
  email: string;
  fullName: string;
  status: UserStatus;
  emailVerified: boolean;
  memberships: MembershipView[];
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(OrganizationMembership) private readonly memberships: Repository<OrganizationMembership>,
  ) {}

  findByEmailWithSecret(email: string): Promise<User | null> {
    return this.users.createQueryBuilder('u').addSelect('u.passwordHash').where('u.email = :email', { email }).getOne();
  }

  findByIdWithSecret(id: string): Promise<User | null> {
    return this.users.createQueryBuilder('u').addSelect('u.passwordHash').where('u.id = :id', { id }).getOne();
  }

  findByEmail(email: string): Promise<User | null> {
    return this.users.findOne({ where: { email } });
  }

  async currentUserView(userId: string): Promise<CurrentUserView | null> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) return null;
    const memberships = await this.memberships.find({
      where: { userId, status: 'ACTIVE' },
      relations: { organization: true },
      order: { createdAt: 'ASC' },
    });
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      status: user.status,
      emailVerified: user.emailVerifiedAt !== null,
      memberships: memberships
        .filter((m) => m.organization?.status === 'ACTIVE')
        .map((m) => ({
          id: m.id,
          organizationId: m.organizationId,
          organizationName: m.organization!.name,
          role: m.role,
        })),
    };
  }
}
