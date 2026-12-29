Radimo preko atomskog upisa:
1. Kreiramo privremenu datoteku
2. U nju prepisemo citav sadrzaj vec postojecih mjerenja
3. Sacekamo da se upis uspjesno zavrsi
4. Privremenom datotekom zamijenimo originalnu pomocu rename()

Koristimo pravilo zakljucavanja kako ne bi doslo da konflikta prilikom izmijena ili brisanja mjerenja
PESSIMISTIC LOCKING zakljucavanje podataka za korisnika prije njihove stvarne izmjene

1. Svaki korisnik ima jednistven cjelobrojni id userId
2. Jedan korisnik moze imati najvije jedno zakljucano mjerenje
3. Jedno mjerenje ne mogu istovremeno zakljucati dva razlicita korisnika (prvi korisnik ga zakljuca drugi dobije status 409 Conflict emarge)
4. Zakljucavanjem novog mjerenja automatski se oslobađa prethodno mjerenje istog korisnika
5. Samo vlasnik zakljucavanja moze otkljucati mjerenje
6. Stanaj zakljucavanja se cuvaju u RAM-u
7. U narednoj fazi PUT i DELETE zahtijevat ce zakljucavanje i automatski ce otkljucavati mjerenje nakon uspjesne operacije

IDENTIFIKATOR MJERENJA SE PROSLJEDJUJE KROZ URL req.params.id = mjerenje.id dok se kroz tijelo HTTP zahtjeva req.body prosljedjuje userId 

JAVASCRIPT MAP za pamcenje zakljucavanja
kljuc je ID mjerenja
vrijendost je ID korisnika

Metoda	Namjena
set(1, 2)	Postavlja korisnika 2 kao vlasnika mjerenja 1
get(1)	Vraća vlasnika mjerenja 1
has(1)	Provjerava postoji li zaključavanje mjerenja 1
delete(1)	Uklanja zaključavanje mjerenja 1
size	Vraća ukupan broj zaključavanja

PUT I DELETE mogu se izvrsiti samo ako je mjerenej prethodno zakljucao korisnik koji salje zahtjev
Ako mjerenj nije zakljucano ili ga je zakljucao drugi korisnik, vracamo status 409 CONFLICt
Prilikom azuriranja podaci moraju proci serversku validaciju
Nakon uspjesnog azuiranja ili brisanja mjerenje se automatksi otkljucava
sve izmjene morjau koristiti atomski upis

Redoslijed izvršavanja unutar zajedničkog reda
1. Čitanje JSON datoteke
2. Provjera postojanja i vlasništva zaključavanja
3. Validacija i izmjena niza
4. Atomski upis na disk
5. Automatsko otključavanje
6. Prelazak na sljedeću operaciju iz reda


Moramo samo provjeriti:
1. Postoji li mjerenje.
2. Je li ga zaključao odgovarajući korisnik.
3. Je li brisanje uspješno pohranjeno na disk.
4. Je li pripadajuće zaključavanje uklonjeno iz RAM-a.

Ovim provjeravamo je li objekat greške kreiran pomoću naše klase ApiGreska.
Vrsta greške	Primjer	Rezultat
ApiGreska	Korisnik nije vlasnik zaključavanja	409
ApiGreska	Nevalidna količina	400
ApiGreska	Mjerenje ne postoji	404
Greška JSON parsera	Pogrešna JSON sintaksa	400
Neočekivana greška	Nije moguće upisati datoteku	500
Na ovaj način server neće pogrešno vratiti status 500 kada korisnik pošalje nevalidno mjerenje.

ZASTITA OD XSS kroistimo operator = koji escapuje unos u pug tako da se zlonamjerni html cita kao tekst a ne kao hatml dokument !=(ne escapuje)

XSS zaštita u Pugu
Ovo je veoma važno za odbranu Spirale 3 i pitanje broj 4 iz ODLUKE-S3.md.

Uporedimo:
p= korisnickiUnos


i:
p!= korisnickiUnos


Sintaksa	Ponašanje
=	HTML escaping uključen
!=	Ispis bez HTML escapinga
Ako korisnik unese:
<img src=x onerror="alert(1)">


Pug će korištenjem operatora = specijalne HTML karaktere pravilno escapovati, tako da se sadržaj prikaže kao tekst umjesto da se interpretira kao HTML element.

Zato u našim predlošcima koristimo:
td= naziviEnergenata[mjerenje.energent]


i druge oblike sigurnog ispisa, a ne operator != za korisničke podatke.

Namjerno smo zadržali podjelu odgovornosti iz Spirale 2.
- Pug generiše početnu tabelu.
- Evidencija.js učitava mjerenja iz tabele i izvršava proračune.
- app.js ažurira sadržaj kartica koristeći textContent.

Zašto imamo zajedničku metodu posaljiZahtjev()?
Svih šest javnih metoda koristi gotovo identičnu logiku:
1. Formiranje HTTP zahtjeva.
2. Dodavanje tijela ako postoji.
3. Slanje zahtjeva.
4. Čitanje odgovora.
5. Pozivanje callback funkcije.

FORMA/DUGME -> app.js <-> PoziviAjax <-> REST API + JSON -> Evidencija.js -> UI

Zašto sessionStorage, a ne localStorage?

Svojstvo	                                    sessionStorage	    localStorage
Podaci      ostaju nakon osvježavanja	             Da	                Da
Podaci      ostaju nakon zatvaranja kartice	        Uobičajeno ne	    Da
Različiti identiteti u nezavisno otvorenim tabovima	    Da	        Ne automatski
Pogodno za simulaciju više korisnika	                Da	        Manje pogodno

Ovim možemo simulirati dva korisnika koji pokušavaju brisati isto mjerenje.