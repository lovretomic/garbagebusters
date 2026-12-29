import clsx from "clsx";
import c from "./FormInput.module.scss";

type BaseFormInputProps = {
  name: string;
  placeholder?: string;
  label?: string;
  required?: boolean;
};

type TextInputProps = BaseFormInputProps & {
  type: "text";
  options?: never;
};

type SelectInputProps = BaseFormInputProps & {
  type: "select";
  options: { label: string; value: string }[]; // or string[]
  defaultOption?: string;
};

type FormInputProps = TextInputProps | SelectInputProps;

const FormInput: React.FC<FormInputProps> = (props) => {
  switch (props.type) {
    case "text":
      return <FormTextInput {...props} />;
    case "select":
      return <FormSelect {...props} />;
    default:
      return null;
  }
};

const FormLabel: React.FC<{ label: string; name: string; required?: boolean }> = ({
  label,
  name,
  required,
}) => {
  return (
    <div className={c.labelWrapper}>
      <div className={clsx(c.requiredIndicator, { [c.required]: required })} />
      <label className={c.label} htmlFor={name}>
        {label}
      </label>
    </div>
  );
};

const FormTextInput: React.FC<FormInputProps> = ({ label, name, type, placeholder, required }) => {
  return (
    <div className={c.formInputWrapper}>
      {label && <FormLabel label={label} name={name} required={required} />}
      <input className={c.input} id={name} name={name} type={type} placeholder={placeholder} />
    </div>
  );
};

const FormSelect: React.FC<SelectInputProps> = ({
  label,
  name,
  required,
  options = [],
  defaultOption,
}) => {
  return (
    <div className={c.formInputWrapper}>
      {label && <FormLabel label={label} name={name} required={required} />}
      <select className={c.select} id={name} name={name}>
        <option>{defaultOption}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
};

export default FormInput;
