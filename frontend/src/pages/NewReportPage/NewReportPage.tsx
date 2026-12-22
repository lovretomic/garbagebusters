import FormInput from "../../components/FormInput";

const NewReportPage = () => {
  return (
    <>
      <h1>Prijava odlagališta</h1>
      <span>Molimo ispunite potrebne podatke.</span>
      <FormInput
        label="Ime"
        name="name"
        type="select"
        placeholder="Unesite svoje ime"
        required
        options={[
          { label: "Opcija 1", value: "option1" },
          { label: "Opcija 2", value: "option2" },
        ]}
      />
    </>
  );
};

export default NewReportPage;
