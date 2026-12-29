# ODLUKE – Spirala 3

**Projekat:** EcoTrack  
**Predmet:** Web tehnologije, 2026/2027

## 1. Zašto nije dovoljno direktno koristiti `fs.writeFile()` i kako funkcioniše atomski upis?

Direktan upis u datoteku `data/mjerenja.json` može dovesti do gubitka postojećih podataka ako tokom upisa dođe do greške ili prekida rada servera. Datoteka može ostati nepotpuna, zbog čega naredni poziv funkcije `JSON.parse()` ne bi mogao učitati mjerenja.

Zato sam u modulu `lib/mjerenjaRepo.js` implementirao funkciju `atomskiUpisi()`. Niz mjerenja pretvaram u JSON pomoću `JSON.stringify()` i upisujem ga u privremenu datoteku u istom direktoriju, čiji je naziv jedinstven zahvaljujući `randomUUID()`.

Tek nakon uspješnog upisa pozivam `fs.rename()`, kojim privremena datoteka zamjenjuje originalnu. Ako server prestane raditi prije zamjene, postojeća datoteka ostaje nepromijenjena, iako privremena datoteka može ostati na disku. Ako se tokom operacije pojavi greška koju program može obraditi, pokušavam ukloniti privremenu datoteku i proslijediti grešku pozivaocu.

Na ovaj način izbjegavam da čitaoci dobiju djelimično upisan JSON. Ovo ne predstavlja garanciju trajnosti podataka u slučaju fizičkog kvara diska ili nestanka napajanja.

## 2. Kako može nastati race condition pri dva istovremena POST zahtjeva ako JavaScript izvršava kod na jednoj glavnoj niti?

JavaScript izvršava naš kod na jednoj glavnoj niti, ali dok jedan zahtjev čeka završetak asinhronog poziva `await fs.readFile()`, drugi zahtjev može započeti obradu.

Naprimjer, ako je najveći postojeći ID jednak 9, dva zahtjeva mogu pročitati isto stanje datoteke i nezavisno generisati ID 10. Ako oba kasnije upišu svoje kopije niza mjerenja, posljednji upis može prebrisati rezultat prethodnog zahtjeva.

Ovaj problem sam riješio pomoću reda asinhronih operacija u modulu `mjerenjaRepo.js`. Varijabla `redUpisa` čuva Promise koji predstavlja završetak prethodne operacije, a funkcija `izvrsiSerijski()` dodaje narednu operaciju na taj red.

Važno je da se unutar iste serijalizovane operacije izvrše čitanje mjerenja, određivanje novog ID-a, izmjena niza i atomski upis. Zaključavanje samo pojedinačnog poziva `writeFile()` ne bi riješilo opisani problem.

Pomoću `redUpisa = posao.catch(() => {})` omogućavam nastavak rada reda i nakon neuspješne operacije, dok se originalni Promise vraća pozivaocu kako bi on mogao obraditi grešku.

## 3. Zašto je zaključavanje globalno na nivou korisnika, a ne samo pojedinačnog mjerenja?

U modulu `lib/zakljucavanja.js` zaključavanja čuvam u memoriji servera pomoću objekta `Map`, koji povezuje ID mjerenja sa ID-em korisnika koji ga je zaključao.

Zaključavanje ima dva pravila: jedno mjerenje može imati samo jednog vlasnika zaključavanja, a jedan korisnik može istovremeno držati najviše jedno zaključavanje.

Kada korisnik uspješno zaključa drugo mjerenje, njegovo prethodno zaključavanje se automatski oslobađa. Prije oslobađanja prethodnog zaključavanja provjeravam da li je novo mjerenje dostupno, kako korisnik ne bi izgubio postojeće zaključavanje zbog neuspješnog pokušaja.

Ovim pristupom sprečavam da jedan korisnik nepotrebno blokira veći broj mjerenja. PUT i DELETE zahtjevi mogu se uspješno izvršiti samo ako korisnik ima odgovarajuće zaključavanje, koje se oslobađa nakon uspješne izmjene ili brisanja. Konflikt se prijavljuje statusom 409, dok pokušaj eksplicitnog otključavanja od strane korisnika koji nije vlasnik vraća status 403.

Zaključavanja nestaju nakon restarta servera, dok mjerenja ostaju u JSON datoteci. `userId` služi zaključavanju, a ne potpunoj autentifikaciji korisnika.

## 4. Kako template engine sprečava XSS napade? Navesti konkretan primjer iz koda.

Za serversko generisanje HTML stranica odabrao sam Pug, jer smo ga koristili na predavanjima i laboratorijskim vježbama. Pug omogućava zajednički predložak `layout.pug` i odvojene prikaze `index.pug` i `izvjestaj.pug`, čime izbjegavam ponavljanje navigacije i osnovne strukture stranice.

U Pug-u operator `=` prilikom ispisa vrijednosti podrazumijevano vrši HTML escaping, odnosno pretvara posebne znakove u odgovarajuće HTML entitete. Primjer iz prikaza mjerenja:

```pug
td(data-column="energent")= naziviEnergenata[mjerenje.energent]
```

Ilustrativni unos `<b>Tekst</b>` na ovaj bi način ostao običan tekst, umjesto da postane HTML element.

Zbog toga za ispis podataka ne koristim Pug operator `!=`, koji dozvoljava neescapeovan HTML. Dodatno, na klijentskoj strani za dinamičko prikazivanje poruka, vrijednosti i sadržaja kartica koristim `textContent`, a na serveru validiram i normalizujem ulazne podatke.

Ovi postupci smanjuju rizik od XSS-a prilikom prikaza podataka. Sam template engine ne zamjenjuje validaciju niti automatski štiti sve moguće kontekste u kojima se podaci mogu koristiti.

## 5. Kako je riješena sinhronizacija identifikatora između modula Evidencija.js i backenda?

U Spirali 2 identifikatori mjerenja nastajali su na klijentskoj strani, dok je u Spirali 3 server postao glavni izvor podataka i odgovoran je za dodjelu identifikatora prema pravilu `maxId + 1`.

Prilikom prvog učitavanja stranice server preko Pug predloška generiše redove tabele. Svaki red dobija atribut `data-id` sa identifikatorom mjerenja koji se nalazi u JSON datoteci:

```pug
tr(data-id=mjerenje.id)
```

Modul `Evidencija.js` u funkciji `ucitajPocetnaMjerenja()` čita postojeće redove i zadržava njihove validne identifikatore. Time se početno lokalno stanje usklađuje sa serverskim podacima.

Kod novog unosa `app.js` najprije poziva metodu `PoziviAjax.dodajMjerenje()`, koja serveru šalje POST zahtjev. Tek nakon uspješnog HTTP odgovora, lokalnoj metodi `evidencija.dodajMjerenje()` prosljeđujem podatke mjerenja i ID koji je dodijelio server. Na ovaj način novi red u tabeli dobija isti identifikator kao zapis u datoteci.

Pri brisanju se iz atributa `data-id` određuje identifikator mjerenja. Prvo se traži zaključavanje, zatim se šalje DELETE zahtjev, a lokalni red se uklanja tek nakon uspješnog odgovora servera. Nakon uspješnog dodavanja ili brisanja ažuriraju se kartice, prikazuju odgovarajuće poruke i pokreću prethodno implementirani CustomEvent događaji.

Javni interfejs modula `Evidencija.js` sačuvao sam uz mogućnost prosljeđivanja serverskog ID-a radi kompatibilnosti sa Spiralom 2. Tako su komunikacija sa serverom, upravljanje UI-em i lokalna evidencija ostali odvojeni.

Ova sinhronizacija se izvršava nakon uspješnih zahtjeva i prilikom učitavanja stranice. Promjene drugih korisnika ne prikazuju se automatski u već otvorenim stranicama bez ponovnog dohvatanja podataka.
