import mongoose, { Schema, Document } from 'mongoose';

export type MobilityBrand = 'odotaxi' | 'vaygo';

export interface IMobilityBooking extends Document {
  brand: MobilityBrand;
  bookingId: string;
  status: string;
  payload: Record<string, unknown>;
  createdAtIso: string;
  createdAt: Date;
  updatedAt: Date;
}

const mobilityBookingSchema = new Schema<IMobilityBooking>(
  {
    brand: { type: String, enum: ['odotaxi', 'vaygo'], required: true, index: true },
    bookingId: { type: String, required: true, unique: true, index: true },
    status: { type: String, required: true, index: true },
    payload: { type: Schema.Types.Mixed, required: true },
    createdAtIso: { type: String, required: true },
  },
  {
    timestamps: true,
    collection: 'mobility_bookings',
    toJSON: {
      virtuals: false,
      transform: (doc) => {
        const d = doc as unknown as IMobilityBooking;
        return {
          ...(d.payload || {}),
          id: d.bookingId,
          status: d.status,
          createdAt: d.createdAtIso,
        };
      },
    },
  },
);

mobilityBookingSchema.index({ brand: 1, createdAt: -1 });

export const MobilityBooking =
  (mongoose.models.MobilityBooking as mongoose.Model<IMobilityBooking>) ||
  mongoose.model<IMobilityBooking>('MobilityBooking', mobilityBookingSchema, 'mobility_bookings');

export interface IVaygoPackersQuote extends Document {
  quoteId: string;
  estimatedMin: number;
  estimatedMax: number;
  assignedCrewSize: number;
  recommendedTruck: string;
  message: string;
  input: Record<string, unknown>;
  createdAtIso: string;
  createdAt: Date;
  updatedAt: Date;
}

const vaygoPackersQuoteSchema = new Schema<IVaygoPackersQuote>(
  {
    quoteId: { type: String, required: true, unique: true, index: true },
    estimatedMin: { type: Number, required: true },
    estimatedMax: { type: Number, required: true },
    assignedCrewSize: { type: Number, required: true },
    recommendedTruck: { type: String, required: true },
    message: { type: String, required: true },
    input: { type: Schema.Types.Mixed, required: true },
    createdAtIso: { type: String, required: true },
  },
  {
    timestamps: true,
    collection: 'vaygo_packers_quotes',
  },
);

export const VaygoPackersQuote =
  (mongoose.models.VaygoPackersQuote as mongoose.Model<IVaygoPackersQuote>) ||
  mongoose.model<IVaygoPackersQuote>(
    'VaygoPackersQuote',
    vaygoPackersQuoteSchema,
    'vaygo_packers_quotes',
  );
