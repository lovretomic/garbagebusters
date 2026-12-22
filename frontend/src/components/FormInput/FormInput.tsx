import clsx from "clsx";
import c from "./FormInput.module.scss";

type FormInputProps = {
  name: string;
  type: string;
  placeholder?: string;
  label?: string;
  required?: boolean;
};

const FormInput: React.FC<FormInputProps> = ({ label, name, type, placeholder, required }) => {
  return (
    <div className={c.formInputWrapper}>
      {label && (
        <div className={c.labelWrapper}>
          <div className={clsx(c.requiredIndicator, { [c.required]: required })} />
          <label className={c.label} htmlFor={name}>
            {label}
          </label>
        </div>
      )}
      <input className={c.input} id={name} name={name} type={type} placeholder={placeholder} />
    </div>
  );
};

export default FormInput;
