import mongoose, { Schema, Document } from 'mongoose';

export interface ICategory extends Document {
  name: string;
  slug: string;
  description?: string;
  image?: string;
  parent?: mongoose.Types.ObjectId | null;
  ancestors: Array<{ id: string; name: string; slug: string }>;
  order: number;
  isActive: boolean;
  seoTitle?: string;
  seoDescription?: string;
  createdAt: Date;
  updatedAt: Date;
}

const categorySchema = new Schema<ICategory>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, index: true },
    description: { type: String },
    image: { type: String },
    parent: { type: Schema.Types.ObjectId, ref: 'Category', default: null, index: true },
    ancestors: [
      {
        id: { type: String, required: true },
        name: { type: String, required: true },
        slug: { type: String, required: true },
      },
    ],
    order: { type: Number, default: 0, index: true },
    isActive: { type: Boolean, default: true, index: true },
    seoTitle: { type: String },
    seoDescription: { type: String },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret: any) => {
        ret.id = ret._id?.toString() || ret.id;
        return ret;
      },
    },
  },
);

categorySchema.index({ parent: 1, isActive: 1, order: 1 });
categorySchema.index({ parent: 1, isActive: 1, order: 1, name: 1 });
categorySchema.index({ isActive: 1, order: 1 });
categorySchema.index({ isActive: 1, order: 1, name: 1 });
categorySchema.index({ 'ancestors.id': 1 });

export const Category = mongoose.model<ICategory>('Category', categorySchema);
