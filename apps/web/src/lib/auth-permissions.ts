import { z } from 'zod';
import {
  organizationPermissionKeys,
  type OrganizationPermissionKey,
} from '@onesys/contracts/keys/organization-permissions';

export const permissionKeys = organizationPermissionKeys;
export type PermissionKey = OrganizationPermissionKey;

const organizationRoleSchema = z.enum(['SUPERADMIN', 'ADMIN', 'MEMBER']);
const permissionKeySchema = z.enum(permissionKeys);
const permissionListSchema = z.array(permissionKeySchema);

export const authUserSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    organizationId: z.string().min(1),
    organizationRole: organizationRoleSchema,
    permissions: z.unknown().optional(),
  })
  .transform((user) => {
    const parsedPermissions = permissionListSchema.safeParse(user.permissions);

    return {
      ...user,
      permissions: parsedPermissions.success ? parsedPermissions.data : [],
    };
  });

export type AuthUser = z.infer<typeof authUserSchema>;
