import FormInput from "../../components/FormInput";

const NewReportPage = () => {
  return (
    <>
      <h1>Prijava odlagališta</h1>
      <span>Molimo ispunite potrebne podatke.</span>
      <FormInput
        type="text"
        name="title"
        label="Naziv odlagališta"
        placeholder="Unesite naziv"
        required
      />
      <FormInput type="text" name="description" label="Opis" placeholder="Unesite kratki opis" />
      <FormInput
        type="select"
        name="category"
        label="Kategorija"
        defaultOption="Odaberite kategoriju"
        options={[
          { label: "Građevinski otpad", value: "construction" },
          { label: "Elektronički otpad", value: "electronic" },
          { label: "Komunalni otpad", value: "municipal" },
          { label: "Medicinski otpad", value: "medical" },
          { label: "Opasni otpad", value: "hazardous" },
        ]}
        required
      />
    </>
  );
};

export default NewReportPage;
