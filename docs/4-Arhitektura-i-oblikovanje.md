# 4. Arhitektura i oblikovanje

## 4.1 Strategija rješenja

U nastavku su opisane ključne arhitekturne odluke koje su najviše utjecale na naše rješenje, uz obrazloženje zašto su baš one odabrane u sklopu ovog projekta.

| Odluka | Razmatrana alternativa | Projektno specifično obrazloženje i kompromis |
| --- | --- | --- |
| Pristup bazi podataka preko Prisme | Ručno pisani SQL upiti  | Prisma omogućuje povezivanje backend dijela aplikacije s bazom preko definiranih modela. TypeScript tipovi automatski se generiraju te se time smanjuje mogućnost pogreške. Uz to Prisma olakšava ažuriranje baze podataka bez potrebe za ručnim mijenjanjem SQL koda. Loša strana: nakon svake promjene sheme članovi tima moraju ponovo generirati Prisma kod |
|Izrada frontenda pomoću Reacta| Izrada frontenda HTML-om, CSS-om i JavaScriptom |React je biblioteka koja se koristi za izradu korisničkih sučelja web-stranica i aplikacija. Njegova najveća prednost je komponentna struktura koja olakšava organizaciju koda, ponovno korištenje elemenata i održavanje aplikacije. Uz veliku zajednicu i bogat ekosustav biblioteka, React je fleksibilan, pouzdan i odličan za razvoj skalabilnih aplikacija. Loša strana: neki studenti nisu se susreli s Reactom pa to zahtijeva dodatno učenje|
|Korištenje TypeScripta|Korištenje JavaScripta|TypeScript je napredniji i bolje strukturiran od JavaScripta jer ima ono što JavaScriptu nedostaje. Kod njega možemo vidjeti greške tijekom pisanja koda te nam je tako lakše i raditi. Loša strana: neki studenti nisu se susreli s TypeScriptom pa to zahtijeva dodatno učenje|
|Rad u zasebnim granama (branchevima) i spajanje u main preko pull requesta|Svi rade na jednoj grani|Više ljudi istovremeno mijenja backend,frontend i dokumentaciju,pa zasebne grane omogućuju da svatko radi svoj dio bez miješanja s drugim osobama, a kasnije se to sve spoji u main. Loša strana: ako je dogovor loš između sudionika tima pa dvoje ljudi mijenja isti dio datoteke te tako nastaje sukob koji se onda mora ručno rješavati|
|Backend podijeljen na module po funkcionalnosti|Sav kod na jednom mjestu|Svaka cjelina ima svoju mapu, pa se backend tim može lakše raspodijeliti po zadacima. Uz to sve je preglednije i brže se nalazi određen dio koda koji se želi urediti ili napraviti. Loša strana: ponekad se neka funkcionalnost programira u više mapa, što je teže i dulje nego kad je sve na istom mjestu |


## 4.2 Gradivni blokovi i UML dijagram komponenata

U ovom dijelu je prikazano kako je sustav podijeljen na komponente, što je odgovornost svake od njih i zašto su granice među njima postavljene baš ovako. 

| Dio | Odgovornost | Razlog za ovu granicu |
| --- | --- | --- |
|Web Klijent (fronted)|Prikazuje interaktivnu kartu, omogućuje unos novih prijava te pregled akcija|Odvajanje korisničkog sučelja od obrade podataka i pohrane|
|Prisma Client|Služi kao prevoditelj (ORM sloj) između programskog koda u TypeScriptu i baze podataka|Omogućuje da moduli ne moraju pisati SQL upite za bazu, već da rade s podacima na isti način preko jednog zajedničkog mjesta|
|Modul za autentifikaciju (src/auth)|Provjerava identitet korisnika prilikom prijave i upravlja korisničkim ulogama|Provjera lozinki i prava pristupa su smještena na jednom mjestu, odvojena od ostatka sustava|
|Modul za prijave odlagališta (src/reports)|Obrađivanje zaprimljenih prijava otpada, provjera valjanosti te promjena statusa lokacije|Sve prijave i pravila njihove obrade nalaze se na jednom mjestu|
|Modul za akcije (src/actions)|Omogućuje udrugama kreiranje akcija čišćenja. Pomaže u određivanju datuma i lokacija akcija te dodavanju određenog broja volontera u akciju|Omogućuje bolju organizaciju akcija čišćenja koje mogu obuhvatiti više prijava te sprječavanje mogućih preklapanja|
|Model za volontere (src/volunteers)|Omogućuje prijavu građana na akcije čišćenja ako akcija nije popunjena i ako građanin već nije prijavljen na drugu akciju u isto vrijeme|Lakša organizacija oko raspodjele građana na akcije čišćenja|
|Modul za službene naloge (src/orders)|Omogućuje komunalnim redarima generiranje naloga komunalnim tvrtkama za teški i opasni otpad|Odvaja službene postupke od volonterskih akcija|

## 4.3 Podaci i detaljno oblikovanje

### 4.3.1 ER dijagram i model podataka

Ispod je prikazan ER dijagram baze podataka sustava EcoSentry. Iz dijagrama su vidljivi svi entiteti i njihove poveznice u sustavu sa drugim entitetima, čime se dobiva vizualni prikaz povezanosti cijelog sustava. Pristup bazi podataka implementiran je pomoću Prisme. Shema se može pronaći [ovdje](../backend/prisma/schema.prisma).

![ER dijagram podataka sustava CrisisMap](./assets/diagrams/4-2-ecosentry-data-ERD.svg)

**Slika 4.2. ER dijagram podataka sustava EcoSentry**

**PlantUML izvor:** [izvor](./puml/4-2-ecosentry-data-ERD.puml)

### 4.3.2 Reprezentativni UML dijagram razreda

U dijagramu ispod su prikazani glavni razredi sustava, njihovi atributi i veze među njima. Dijagram služi kao pregled strukture koda i raspodjele zadataka između razreda. Backend dio projekta može se pronaći [ovdje](../backend).

![Dijagram razreda za obradu prijava kriznih događaja](./assets/diagrams/4-3-ecosentry-domain-CD.svg)

**Slika 4.3. Dijagram razreda za obradu prijava divljih odlagališta otpada**

**PlantUML izvor:** [izvor](./puml/4-3-ecosentry-domain-CD.puml)

## 4.4 Ponašanje tijekom izvođenja

**Cilj:** Objasniti jednu važnu interakciju među dijelovima koji se izvode i životni ciklus jednog smislenog objekta. Odaberite primjere koji otkrivaju odluke ili neuspješne putove umjesto izrade dijagrama za svaku CRUD radnju.

### 4.4.1 Reprezentativni UML sekvencijski dijagram

U dijagramu ispod prikazan je život prijave. Sve kreće prijavom lokacije korisnika,a nakon toga redar pregledava prijavu te odlučuje tko će obraditi zadanu prijavu. Građanin se može prijaviti na akcije čišćenja koje nisu popunjene. Nakon što je lokacija očišćena, ažuriraju se fotografije, pribadače i status prijave te građanin koji je prijavio dobiva potvrdu da je lokacija očišćena.


![Sekvencijski dijagram podnošenja prijave kriznog događaja](./assets/diagrams/4-4-ecosentry-report-lifecycle-SD.svg)

**Slika 4.4. Sekvencijski dijagram prijave i obrade prijave zbrinajvanja okoliša**

**PlantUML izvor:** [izvor](./puml/4-4-ecosentry-report-lifecycle-SD.puml)



### 4.4.2 Reprezentativni UML dijagram stanja

U sljedećem dijagramu prikazan je životni ciklus (stanja) prijave divljeg odlagališta. Redar može odbaciti prijavu, doraditi je ili je poslati na službenu sanaciju, a u suprotnom je eko-udruga može preuzeti i pokrenuti akciju čišćenja. Prijava u stanju Akcija u tijeku zadržava status žute pribadače sve dok redar ne potvrdi da je lokacija uspješno očišćena. Ako redar odbaci prijavu, njezin životni ciklus odmah završava, a u suprotnom čeka da lokacija bude očišćena.

![Dijagram stanja prijave divljeg odlagališta](./assets/diagrams/4-5-ecosentry-report-SM.png)

**Slika 4.5. Dijagram stanja prijave divljeg odlagališta**

**PlantUML izvor:** [izvor](./puml/4-5-ecosentry-report-SM.puml)


## 4.5 Zapisi arhitekturnih odluka

U tablici ispod prikazane su ključne arhitekturne odluke donesene tijekom razvoja sustava EcoSentry. Iz tablice vidljive su razmatrane alternative, obrazloženja te statusi svake od tih odluka.

|**ID**|**Datum**|**Odluka**|**Razmatrana alternativa**|**Obrazloženje i kompromis**|**Status**|
|---|---|---|---|---|---|
|ADR-01|14.10.2026.|Korištenje jedinstvenog backend API-ja temeljenog na Node.js i Expressu|Razdvajanje backend funkcionalnosti u zasebne mikroservise|Jednostavnije održavanje, razvoj i integracija svih modula unutar jednog sustava. Nedostatak je što kvar backend poslužitelja može utjecati na sve funkcionalnosti.|Prihvaćeno|
|ADR-02|28.10.2026.|Korištenje PostgreSQL baze podataka uz Prisma ORM|Korištenje MongoDB baze podataka ili izravnih SQL upita|Relacijska baza omogućuje dosljedno povezivanje korisnika, prijava, akcija i volontera, dok Prisma pojednostavljuje pristup podacima. Kompromis je dodatna ovisnost o ORM alatu.|Prihvaćeno|
|ADR-03|18.10.2026.|Implementacija prijave putem Google OAuth 2.0 protokola|Vlastita implementacija registracije i autentifikacije pomoću lozinki|Omogućuje jednostavniju i sigurniju prijavu bez potrebe za pohranjivanjem korisničkih lozinki. Nedostatak je ovisnost o dostupnosti Googleovog servisa.|Prihvaćeno|
|ADR-04|14.11.2026.|Pohrana fotografija putem Cloudinary servisa|Pohrana fotografija izravno u bazu podataka ili na poslužitelj|Cloudinary omogućuje vanjsku pohranu i jednostavnije upravljanje fotografijama prije i nakon ekoloških akcija. Nedostatak je ovisnost o vanjskom servisu.|Prihvaćeno|
|ADR-05|18.10.2026.|Korištenje OpenWeatherMap API-ja za dohvat vremenskih podataka|Vlastita implementacija vremenske prognoze ili izostavljanje vremenskih informacija|Omogućuje prikaz vremenskih uvjeta relevantnih za planirane ekološke akcije bez razvoja vlastitog sustava za meteorološke podatke. Nedostatak je ovisnost o dostupnosti vanjskog API-ja.|Prihvaćeno|
|ADR-06|18.10.2026.|Integracija Google Calendara za evidentiranje ekoloških akcija|Razvoj vlastitog kalendarskog sustava unutar aplikacije|Omogućuje korisnicima povezivanje planiranih akcija s Google kalendarom. Kompromis je potreba za dodatnom OAuth autorizacijom i upravljanjem pristupom kalendaru.|Prihvaćeno|
|ADR-07|10.11.2026.|Implementacija autorizacije na temelju korisničkih uloga|Jednaka razina pristupa svim prijavljenim korisnicima|Različite uloge, poput građana, volontera, čuvara i administratora, imaju različite ovlasti. Time se povećava sigurnost sustava, ali je potrebno dodatno provjeravati ovlasti pri pristupu pojedinim funkcionalnostima.|Prihvaćeno|
|ADR-08|10.11.2026.|Korištenje sesijske autentifikacije uz pohranu sesija u PostgreSQL bazi|Korištenje JWT tokena za autentifikaciju|Sesije omogućuju centralizirano upravljanje prijavama korisnika i jednostavnije poništavanje sesije prilikom odjave. Nedostatak je potreba za održavanjem sesijske pohrane na poslužitelju.|Prihvaćeno|






## 4.6 Koncepti koji prožimaju sustav

U ovome dijelu prikazani su važni mehanizmi koji se primjenjuju u različitim cijelinama naše aplikacije, uz objašnjenje kako se koriste i gdje se mogu pronaći.


| Aspekt | Mehanizam i mjesto primjene | Referenca na kod ili konfiguraciju |
| --- | --- | --- |
|Jedinstven pristup bazi podataka|Svi backend moduli pristupaju bazi isključivo preko zajedničkog Prisma Clienta bez ručnog pisanja SQL koda. Modeli i veze definirani su centralno u schema.prisma, a TypeScript tipovi generiraju se automatski nakon svake izmjene sheme.|Link na [Prisma shemu](../backend/prisma/schema.prisma).|
| Autorizacija po ulogama i odobrenje eko-udruga | Prijava u sustav vrši se putem Googleovog OAuth 2.0 servisa u ../backend/auth modulu, autorizaciju uloga provodi se višerazinski prilikom prijave, pokušaja otvaranja prijava, organiziranja radnih akcija i pregleda prijava. Prilikom otvaranja prijave potrbno je biti prijavljen u sustav s minimalnom razinom ovlasti, odnosno kao građanin. Organizirati radnu akciju može samo potvrđena eko-udruga, čija se valjanost dodatno provjerava u ../backend/auth/association.middleware.ts. Pregledavati, odobravati i odbijati pojedinu prijavu ili radnu akciju može samo korisnik s najvišim ovlastima koji je ovdje slučaju komunalni redar (u daljnjem tekstu redar). | Autentifikacija se vrši [ovdje](../backend/src/auth). Provjera ovlasti za prijavu [ovdje](../backend/src/reports/reports.service.ts). Za organizaciju akcija [ovdje](../backend/src/actions/actions.service.ts) i potvrdu eko-udruge [ovdje](../backend/src/associations/associations.service.ts). |
|Validacija prijava i poslovnih ograničenja|Valjanost podataka iz prijave provjerava se u reports modulu u ../backend/reports/reports.controller.ts Provjeru akcija, njihove popunjenosti vrši se u actions modulu, a kako bi se osigurala svaka prijava volontera i onemogućila interferencija korisnika koriste se transakcije za upravljanje bazom. Istim mehanizmom osigurava se i da se isti korisnik ne može prijaviti na akciju na koju je već prijavljen|Validacija podataka o prijavi vrši se [ovdje](../backend/src/reports/reports.controller.ts). Provjera kapaciteta akcije [ovdje](../backend/src/actions/actions.service.ts), a prijava na akciju [ovdje](../backend/src/volunteers/volunteers.service.ts).|
|Upravljanje stanjima prijave|Svakom prijavom može upravljati sustav i administrator. Prilikom stvaranja prijave dodjeljuje joj se status "Prijavljeno", redar joj nakon pregleda može dati status "Odbačeno", "Službena sanacija" ukoliko čišćenje dodjeljuje nekoj tvrtci koja nije aktor ili ostaviti status prijavljeno koji čeka eko-udrugu da se preuzme i tada dobije status "Akcija u tijeku". Nakon što se izvrši akcija i prilože fotografije o završetku sanacije i iste odobri redar status se postavlja na "Očišćeno".|Otvaranje i odbijanje prijava vrši se u [ovom modulu](../backend/src/reports/reports.service.ts), a prilaganje i provjera fotografija [ovdje](../backend/src/after-photos/after-photos.service.ts). Zatvaranje akcije i potvrda fotografija vrši se u [closure-requrst modulu](../backend/src/closure-requests).|
|Vanjski API-ji|Kako bi aplikacija funkcionirala u potpunosti potrebna je integracija vanjskih servisa. Koristi se Google Maps API za prikaz lokacija i karte, Google Calendar API za siinkronizaciju s kalendarom i OpenWeatherMap API za vremensku prognozu, a dodatno za funkcioniranje servera vanjski servisi Cloudinary za pohranu fotografija i NeonDB za pohranu podataka udaljenu bazu podataka.|[OpenWeatherMap](../backend/src/weather) [Google Calendar](../backend/src/calendar) [Google Maps](../frontend/src/pages/CitizenMapPage/CitizenMapPage.tsx)


## 4.7 Arhitekturni rizici i tehnički dug





**Primjer — EcoSentry, tehnički rizici:**

| Rizik ili kompromis | Posljedica | Trenutačni pristup |
| --- | --- | --- |
|Ovisnost o vanjskim servisima(Google Maps API, Google Calendar API i OpenWeatherMap API)|Nedostupnost vanjskih servisa može onemogućiti prikaz karte, sinkronizaciju događaja ili dohvaćanje vremenske prognoze|Korisniku se prikazuje poruka o pogrešci te se sustav pri tome ne reši ako jedan ili više servisa ne rade|
|Generiranje prisma koda nakon promjena|Ako se nakon promjena ne generira ponovo Prisma Client, dolazi do neusklađenosti typeScript koda i sheme baze|Timski dogovor da se nakon svake izmjene ponovo generira Prisma Client|
|Upravljanje korisničkim računima i inicijalnim lozinkama|Pogreška pri kreiranju računa od strane administratora, nepravilna promjena inicijalne lozinke ili pogrešno dodijeljena prava mogu blokirati pristup korisnicima ili omogućiti neovlašten pristup tuđim funkcionalnostima|Sva logika prijave, promjene lozinke obrađena je u modulu ../backend/src/auth|
|Istovremena prijava više volontera na zadnje slobodno mjesto akcije|Ako se dvoje građana u istom trenu prijavljuje na istu akciju, oba zahtjeva mogu proći te se maksimalni broj prekoračiti|Provjera popunjenosti vrši se u ../backend/src/volunteers gdje se popunjenost provjerava u bazi podataka kako nebi došlo do prekoračenja maksimalnog broja prijavljenih|


**Primjer — EcoSentry, domenski rizik:** 

| Rizik ili kompromis | Posljedica | Trenutačni pristup |
| --- | --- | --- |
|Nedovoljan odaziv volontera na akcije čišćenja|Akcija čišćenja neće imati dovoljan broj volontera za uspješnu sanaciju odlagališta|Sustav prikazuje broj prijavljenih volontera što omogućuje da se u akciju kreće kada je skupljen dovoljan broj volontera za nju|
|Nepovoljni vremenski uvjeti tijekom akcije čišćenja|Loši vremenski uvjeti mogu onemogućiti provedbu akcije|Sustav dohvaća vremensku prognozu putem OpenWeatherMap API-ja, što pomaže u biranju datuma akcija čišćenja na dane kada je vrijeme prihvatljivo|
|Građani mogu slati netočne ili lažne prijave|Neke prijave s krivim ili lažnim podacima mogu rezultirati nepotrebnim angažiranjem komunalnih službi ili volontera na mjestima gdje čišćenje nije potrebno|Svaka prijava prolazi provjeru komunalnog redara, koji može odbaciti prijavu ako određeni sadržaj prijave nije valjan|
|Lažno predstavljanje eko-udruga|Neovlaštena osoba bi se mogla predstavljati kao organizacija i prikupljati podatke volontera ili se prijavljivati za akcije čišćenja koje neće odraditi|Komunalni redar (admin) ručno provjerava i odobrava profile eko-udruga te nakon što je siguran, daje im pravo pistupa i organiziranja akcija|






