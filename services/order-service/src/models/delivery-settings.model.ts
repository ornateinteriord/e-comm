import mongoose, { Schema, Document } from 'mongoose';

export interface IDeliverySettings extends Document {
  key: string;
  autoAssignEnabled: boolean;
  maxAutoAssignRadiusKm: number;
  updatedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const deliverySettingsSchema = new Schema<IDeliverySettings>(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    autoAssignEnabled: { type: Boolean, default: false },
    maxAutoAssignRadiusKm: { type: Number, default: 25, min: 1, max: 500 },
    updatedBy: { type: String },
  },
  {
    timestamps: true,
    collection: 'delivery_settings',
  },
);

export const DeliverySettings = mongoose.model<IDeliverySettings>(
  'DeliverySettings',
  deliverySettingsSchema,
  'delivery_settings',
);

export async function getDeliverySettings(): Promise<{
  autoAssignEnabled: boolean;
  maxAutoAssignRadiusKm: number;
  updatedBy?: string;
  updatedAt?: string;
}> {
  const doc = await DeliverySettings.findOne({ key: 'global' }).lean();
  if (!doc) {
    return {
      autoAssignEnabled: false,
      maxAutoAssignRadiusKm: 25,
    };
  }
  return {
    autoAssignEnabled: Boolean(doc.autoAssignEnabled),
    maxAutoAssignRadiusKm: Number(doc.maxAutoAssignRadiusKm || 25),
    updatedBy: doc.updatedBy,
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : undefined,
  };
}

export async function updateDeliverySettings(updates: {
  autoAssignEnabled?: boolean;
  maxAutoAssignRadiusKm?: number;
  updatedBy?: string;
}) {
  const setFields: Record<string, unknown> = {};
  if (typeof updates.autoAssignEnabled === 'boolean') {
    setFields.autoAssignEnabled = updates.autoAssignEnabled;
  }
  if (
    typeof updates.maxAutoAssignRadiusKm === 'number' &&
    Number.isFinite(updates.maxAutoAssignRadiusKm) &&
    updates.maxAutoAssignRadiusKm >= 1
  ) {
    setFields.maxAutoAssignRadiusKm = Math.min(500, Math.round(updates.maxAutoAssignRadiusKm));
  }
  if (updates.updatedBy) {
    setFields.updatedBy = updates.updatedBy;
  }

  const doc = await DeliverySettings.findOneAndUpdate(
    { key: 'global' },
    { $set: setFields, $setOnInsert: { key: 'global' } },
    { new: true, upsert: true },
  ).lean();

  return {
    autoAssignEnabled: Boolean(doc?.autoAssignEnabled),
    maxAutoAssignRadiusKm: Number(doc?.maxAutoAssignRadiusKm || 25),
    updatedBy: doc?.updatedBy,
    updatedAt: doc?.updatedAt instanceof Date ? doc.updatedAt.toISOString() : undefined,
  };
}
