import React from 'react';
import { TextField } from '@mui/material';
import { ExtraFieldConfig } from '@/types/payzo';

interface DynamicBillerFieldsProps {
  fields: ExtraFieldConfig[];
  values: { value1?: string; value2?: string };
  onChange: (key: 'value1' | 'value2', val: string) => void;
}

export const DynamicBillerFields: React.FC<DynamicBillerFieldsProps> = ({
  fields,
  values,
  onChange,
}) => {
  if (!fields.length) return null;

  return (
    <>
      {fields.map((field) => (
        <TextField
          key={field.key}
          fullWidth
          required={field.required}
          label={field.label}
          placeholder={field.placeholder}
          helperText={field.helperText}
          value={values[field.key] ?? ''}
          onChange={(e) => onChange(field.key, e.target.value)}
        />
      ))}
    </>
  );
};
