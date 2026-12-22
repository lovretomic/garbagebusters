import clsx from "clsx";
import c from "./FormInput.module.scss";

type FormInputProps = {
  name: string;
  type: string;
  label?: string;
  required?: boolean;
};

const FormInput: React.FC<FormInputProps> = ({ label, name, type, required }) => {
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
      <input id={name} name={name} type={type} />
    </div>
  );
};

export default FormInput;
