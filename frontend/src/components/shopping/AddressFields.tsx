import { Field, SelectField } from "../ui";

export interface AddressValues {
  full_name: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
}

export const EMPTY_ADDRESS: AddressValues = { full_name: "", phone: "", line1: "", line2: "", city: "", state: "" };

/** The delivery-address fields shared by checkout and the address book. */
export function AddressFields({ values, errors, states, onChange, idPrefix }: {
  values: AddressValues;
  errors: Record<string, string>;
  states: string[];
  onChange: (key: keyof AddressValues, value: string) => void;
  idPrefix: string;
}) {
  return (
    <div className="form-grid form-grid--2">
      <Field
        id={`${idPrefix}-full_name`}
        label="Full name"
        name="full_name"
        autoComplete="name"
        value={values.full_name}
        error={errors.full_name}
        onChange={(event) => onChange("full_name", event.target.value)}
        required
        maxLength={80}
      />
      <Field
        id={`${idPrefix}-phone`}
        label="Phone number"
        name="phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="0803 000 0000"
        value={values.phone}
        error={errors.phone}
        hint="For the rider on delivery day."
        onChange={(event) => onChange("phone", event.target.value)}
        required
        maxLength={20}
      />
      <Field
        id={`${idPrefix}-line1`}
        className="span-2"
        label="Street address"
        name="line1"
        autoComplete="address-line1"
        value={values.line1}
        error={errors.line1}
        onChange={(event) => onChange("line1", event.target.value)}
        required
        maxLength={160}
      />
      <Field
        id={`${idPrefix}-line2`}
        className="span-2"
        label="Apartment, landmark"
        name="line2"
        autoComplete="address-line2"
        optional
        value={values.line2}
        error={errors.line2}
        onChange={(event) => onChange("line2", event.target.value)}
        maxLength={160}
      />
      <Field
        id={`${idPrefix}-city`}
        label="City / town"
        name="city"
        autoComplete="address-level2"
        value={values.city}
        error={errors.city}
        onChange={(event) => onChange("city", event.target.value)}
        required
        maxLength={80}
      />
      <SelectField
        id={`${idPrefix}-state`}
        label="State"
        name="state"
        autoComplete="address-level1"
        value={values.state}
        error={errors.state}
        onChange={(event) => onChange("state", event.target.value)}
        required
      >
        <option value="">Choose a state</option>
        {states.map((state) => (
          <option key={state} value={state}>
            {state}
          </option>
        ))}
      </SelectField>
    </div>
  );
}
