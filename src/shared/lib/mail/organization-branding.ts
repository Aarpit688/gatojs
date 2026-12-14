import { prisma } from "@/shared/lib/prisma";

export async function loadOrganizationName(
  organizationId: string,
): Promise<string | null> {
  const organization = await prisma.organization.findFirst({
    where: { id: organizationId },
    select: { name: true },
  });
  return organization?.name ?? null;
}
