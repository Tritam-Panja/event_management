import {
  serviceAreaCheckResponseSchema,
  type ServiceAreaCheckResponse,
} from '@celebration/shared';
import { prisma } from '../../lib/db.js';

export async function checkPublicServiceArea(pincode: string): Promise<ServiceAreaCheckResponse> {
  const area = await prisma.serviceArea.findFirst({
    where: { pincode, isActive: true },
    select: {
      pincode: true,
      areaName: true,
      travelChargePaise: true,
    },
  });

  if (!area) {
    return serviceAreaCheckResponseSchema.parse({
      serviceable: false,
      pincode,
      areaName: null,
      travelChargePaise: null,
    });
  }

  return serviceAreaCheckResponseSchema.parse({
    serviceable: true,
    pincode: area.pincode,
    areaName: area.areaName,
    travelChargePaise: area.travelChargePaise,
  });
}
