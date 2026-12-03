import type { CatalogItem, ClinicStorefront, MockClinicProfile } from '../types';

export function isItemEnabledForClinic(clinic: ClinicStorefront, code: string): boolean {
  const override = clinic.pricingOverrides[code];
  return override ? override.enabled !== false : true;
}

export function getClinicSellingPrice(clinic: ClinicStorefront, item: CatalogItem): number {
  const override = clinic.pricingOverrides[item.code];
  if (override && typeof override.clinicPrice === 'number' && override.clinicPrice > 0) {
    return override.clinicPrice;
  }
  return item.price;
}

export function hasCustomClinicPrice(clinic: ClinicStorefront, item: CatalogItem): boolean {
  const override = clinic.pricingOverrides[item.code];
  return Boolean(
    override &&
      typeof override.clinicPrice === 'number' &&
      override.clinicPrice > 0 &&
      override.clinicPrice !== item.price
  );
}

export function toMockClinicProfile(clinic: ClinicStorefront): MockClinicProfile {
  return {
    clinicId: clinic.clinicId,
    clinicName: clinic.name,
    clinicType: clinic.clinicType,
    staffName: clinic.staffName,
    staffRole: clinic.staffRole,
    lineUserId: clinic.lineUserId,
    contactPhone: clinic.contactPhone,
    deliveryAddress: clinic.deliveryAddress,
  };
}
