import FormInput from "../../components/FormInput";

const NewReportPage = () => {
  return (
    <>
      <h1>Prijava odlagališta</h1>
      <span>Molimo ispunite potrebne podatke.</span>
      <FormInput label="Ime" name="name" type="text" required />
    </>
  );
};

export default NewReportPage;
